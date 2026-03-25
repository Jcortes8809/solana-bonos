"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

interface Bono {
  _id: string;
  name: string;
  description: string;
  nominalValue: number;
  couponRateBps: number;
  redemptionRateBps: number;
  maturityDate: string;
  totalSupply: number;
  issuerPublicKey: string;
  issuerUsername: string;
  couponPayments: { index: number; paidAt: string }[];
}

interface Bondista {
  username: string;
  publicKey: string;
  net: number;
}

interface OnChainBalance {
  bonds: number;
  eurocc: number;
  sol: number;
}

const COUPON_LABELS = [
  "Cupón 1 · 21 abr 2026",
  "Cupón 2 · 21 abr 2027",
  "Cupón 3 · 21 abr 2028",
  "Cupón 4 · 21 abr 2029",
];

export default function BonoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [bono, setBono] = useState<Bono | null>(null);
  const [bondistas, setBondistas] = useState<Bondista[]>([]);
  const [myPublicKey, setMyPublicKey] = useState<string | null>(null);
  const [onChain, setOnChain] = useState<OnChainBalance | null>(null);
  const [claimedCoupons, setClaimedCoupons] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyQty, setBuyQty] = useState(1);
  const [transferDest, setTransferDest] = useState("");
  const [transferQty, setTransferQty] = useState(1);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState<"ok" | "err">("ok");

  const flash = (text: string, type: "ok" | "err" = "ok") => {
    setMsg(text);
    setMsgType(type);
    setTimeout(() => setMsg(""), 8000);
  };

  const refreshBalance = () =>
    fetch(`/api/bonos/${id}/balance`)
      .then((r) => r.json())
      .then((d) => { if (d.success) setOnChain(d); });

  useEffect(() => {
    (async () => {
      try {
        const [me, bonoData, bondistasData, balanceData] = await Promise.all([
          fetch("/api/auth/me").then((r) => r.json()),
          fetch(`/api/bonos`).then((r) => r.json()),
          fetch(`/api/bonos/${id}/bondistas`).then((r) => r.json()),
          fetch(`/api/bonos/${id}/balance`).then((r) => r.json()),
        ]);

        if (!me.success) { router.push("/login"); return; }
        setMyPublicKey(me.publicKey ?? null);

        const found = bonoData.bonos?.find((b: Bono) => b._id === id);
        if (found) setBono(found);
        if (bondistasData.success) setBondistas(bondistasData.bondistas);
        if (balanceData.success) setOnChain(balanceData);

        if (me.publicKey) {
          const results = await Promise.all(
            [0, 1, 2, 3].map((i) =>
              fetch(`/api/bonos/${id}/coupon-claimed?index=${i}`)
                .then((r) => r.json())
                .catch(() => ({ claimed: false }))
            )
          );
          setClaimedCoupons(results.flatMap((r, i) => r.claimed ? [i] : []));
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [id, router]);

  const handleBuy = async () => {
    const res = await fetch(`/api/bonos/${id}/buy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: buyQty }),
    });
    const data = await res.json();
    if (data.success) {
      flash(`✓ Compra realizada · tx: ${data.signature?.slice(0, 16)}…`);
      setBono((b) => b ? { ...b, totalSupply: b.totalSupply + buyQty } : b);
      await refreshBalance();
    } else {
      flash(data.error, "err");
    }
  };

  const handleTransfer = async () => {
    const res = await fetch(`/api/bonos/${id}/transfer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipientPublicKey: transferDest, quantity: transferQty }),
    });
    const data = await res.json();
    if (data.success) {
      flash("✓ Transferencia realizada");
      setTransferDest("");
      await refreshBalance();
    } else {
      flash(data.error, "err");
    }
  };

  const handleClaimCoupon = async (index: number) => {
    const res = await fetch(`/api/bonos/${id}/claim-coupon`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ couponIndex: index }),
    });
    const data = await res.json();
    if (data.success) {
      flash(`✓ Cupón ${index + 1} reclamado correctamente`);
      setClaimedCoupons((prev) => [...prev, index]);
      await refreshBalance();
    } else {
      flash(data.error, "err");
    }
  };

  const handlePayCoupon = async (index: number) => {
    const res = await fetch(`/api/bonos/${id}/pay-coupon`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ couponIndex: index }),
    });
    const data = await res.json();
    if (data.success) {
      flash(`✓ Cupón ${index + 1} autorizado — los bondistas ya pueden reclamarlo`);
      setBono((b) =>
        b ? { ...b, couponPayments: [...b.couponPayments, { index, paidAt: new Date().toISOString() }] } : b
      );
    } else {
      flash(data.error, "err");
    }
  };

  const handleRedeemBond = async () => {
    const res = await fetch(`/api/bonos/${id}/pay-nominal`, { method: "POST" });
    const data = await res.json();
    if (data.success) {
      flash("✓ Reembolso completado · fondos acreditados en tu wallet");
      await refreshBalance();
    } else {
      flash(data.error, "err");
    }
  };

  if (loading) return <p className="mt-16 text-center text-slate-400">Cargando…</p>;
  if (!bono) return <p className="mt-16 text-center text-slate-400">Bono no encontrado</p>;

  const isIssuer = myPublicKey === bono.issuerPublicKey;
  const isLoggedIn = !!myPublicKey;
  // isBondista se basa en saldo ON-CHAIN real, no en registros históricos de MongoDB
  const onChainBonds = onChain?.bonds ?? 0;
  const isBondista = onChainBonds > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <button onClick={() => router.back()} className="mb-2 text-sm text-slate-400 hover:text-white">
          ← Volver
        </button>
        <h1 className="text-2xl font-bold text-white">{bono.name}</h1>
        {bono.description && <p className="mt-1 text-slate-400">{bono.description}</p>}
      </div>

      {/* Mensaje flash */}
      {msg && (
        <div className={`rounded-lg px-4 py-3 text-sm ${msgType === "ok" ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
          {msg}
        </div>
      )}

      {/* Mi saldo on-chain — siempre visible si hay sesión */}
      {isLoggedIn && onChain && (
        <div className="rounded-xl border border-solana-border bg-solana-card p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Mi saldo actual (on-chain)</p>
          <div className="flex gap-6">
            <div>
              <p className="text-2xl font-bold text-white">{onChainBonds}</p>
              <p className="text-xs text-slate-400">Bonos BonoDeuda</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{onChain.eurocc.toLocaleString()}</p>
              <p className="text-xs text-slate-400">EUROCC</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{onChain.sol.toFixed(3)}</p>
              <p className="text-xs text-slate-400">SOL</p>
            </div>
          </div>
          {onChainBonds === 0 && (
            <p className="mt-2 text-xs text-amber-400">
              ⚠ No tienes bonos en esta wallet. Usa el formulario de compra para adquirirlos.
            </p>
          )}
        </div>
      )}

      {/* Datos del bono */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: "Nominal", value: `${bono.nominalValue.toLocaleString()} €` },
          { label: "Cupón", value: `${bono.couponRateBps / 100}%` },
          { label: "Prima", value: `${bono.redemptionRateBps / 100}%` },
          { label: "Emitidos", value: String(bono.totalSupply) },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-solana-border bg-solana-card p-4">
            <p className="text-xs text-slate-400">{item.label}</p>
            <p className="mt-1 text-xl font-bold text-white">{item.value}</p>
          </div>
        ))}
      </div>

      {/* Comprar bono */}
      {isLoggedIn && (
        <div className="rounded-xl border border-solana-border bg-solana-card p-5">
          <h2 className="mb-1 font-semibold text-white">Comprar Bonos</h2>
          <p className="mb-3 text-sm text-slate-400">
            Precio: {bono.nominalValue.toLocaleString()} EUROCC / bono
            {onChain && (
              <span className="ml-2 text-slate-500">
                (tienes {onChain.eurocc.toLocaleString()} EUROCC disponibles)
              </span>
            )}
          </p>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={1}
              value={buyQty}
              onChange={(e) => setBuyQty(Number(e.target.value))}
              className="w-24 rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 text-white focus:border-solana-purple focus:outline-none"
            />
            <span className="text-sm text-slate-400">
              = {(buyQty * bono.nominalValue).toLocaleString()} EUROCC
            </span>
            <button
              onClick={handleBuy}
              disabled={!onChain || onChain.eurocc < bono.nominalValue}
              className="rounded-lg bg-solana-purple px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-40"
            >
              Comprar
            </button>
          </div>
          {onChain && onChain.eurocc < bono.nominalValue && (
            <p className="mt-2 text-xs text-amber-400">
              ⚠ Necesitas al menos {bono.nominalValue.toLocaleString()} EUROCC. Ve al faucet o compra con Stripe.
            </p>
          )}
        </div>
      )}

      {/* Transferir — solo si tiene bonos */}
      {isBondista && (
        <div className="rounded-xl border border-solana-border bg-solana-card p-5">
          <h2 className="mb-3 font-semibold text-white">Transferir Bonos</h2>
          <div className="space-y-2">
            <input
              type="text"
              placeholder="Public key del destinatario"
              value={transferDest}
              onChange={(e) => setTransferDest(e.target.value)}
              className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 font-mono text-sm text-white placeholder-slate-500 focus:border-solana-purple focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={onChainBonds}
                value={transferQty}
                onChange={(e) => setTransferQty(Number(e.target.value))}
                className="w-24 rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 text-white focus:border-solana-purple focus:outline-none"
              />
              <span className="text-xs text-slate-400">de {onChainBonds} disponibles</span>
              <button
                onClick={handleTransfer}
                disabled={!transferDest || transferQty < 1 || transferQty > onChainBonds}
                className="rounded-lg bg-solana-green/10 px-4 py-2 text-sm font-medium text-solana-green hover:bg-solana-green/20 disabled:opacity-50"
              >
                Transferir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cupones */}
      <div className="rounded-xl border border-solana-border bg-solana-card p-5">
        <h2 className="mb-3 font-semibold text-white">Cupones Anuales</h2>
        <div className="space-y-2">
          {COUPON_LABELS.map((label, i) => {
            const paid = bono.couponPayments.find((p) => p.index === i);
            return (
              <div key={i} className="flex items-center justify-between rounded-lg border border-solana-border p-3">
                <div>
                  <p className="text-sm text-white">{label}</p>
                  {paid && (
                    <p className="text-xs text-slate-400">
                      Autorizado el {new Date(paid.paidAt).toLocaleDateString("es-ES")}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isIssuer && !paid && (
                    <button
                      onClick={() => handlePayCoupon(i)}
                      className="rounded-md bg-solana-purple/20 px-3 py-1 text-xs text-solana-purple hover:bg-solana-purple/30"
                    >
                      Autorizar pago
                    </button>
                  )}
                  {paid && isBondista && claimedCoupons.includes(i) && (
                    <span className="rounded-md bg-slate-700 px-3 py-1 text-xs text-slate-400">
                      ✓ Ya reclamado
                    </span>
                  )}
                  {paid && isBondista && !claimedCoupons.includes(i) && (
                    <button
                      onClick={() => handleClaimCoupon(i)}
                      className="rounded-md bg-solana-green/10 px-3 py-1 text-xs text-solana-green hover:bg-solana-green/20"
                    >
                      Reclamar ({onChainBonds} bonos)
                    </button>
                  )}
                  {paid && !isBondista && isLoggedIn && (
                    <span className="text-xs text-slate-500">Autorizado · sin bonos para reclamar</span>
                  )}
                  {!paid && <span className="text-xs text-slate-500">Pendiente</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reembolso al vencimiento — solo si tiene bonos */}
      {isBondista && (
        <div className="rounded-xl border border-solana-border bg-solana-card p-5">
          <h2 className="mb-1 font-semibold text-white">Reembolso al Vencimiento</h2>
          <p className="mb-3 text-sm text-slate-400">
            Tienes <strong className="text-white">{onChainBonds} bonos</strong> · recibirás{" "}
            {((bono.nominalValue + (bono.nominalValue * bono.redemptionRateBps) / 10000) * onChainBonds).toLocaleString()} EUROCC
          </p>
          <button
            onClick={handleRedeemBond}
            className="rounded-lg border border-solana-border px-4 py-2 text-sm text-slate-300 hover:border-red-500 hover:text-red-400"
          >
            Reembolsar {onChainBonds} bonos
          </button>
        </div>
      )}

      {/* Bondistas (historial MongoDB) */}
      <div className="rounded-xl border border-solana-border bg-solana-card p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-white">Bondistas registrados ({bondistas.length})</h2>
            <p className="text-xs text-slate-500">Historial de compras · saldo real verificado on-chain</p>
          </div>
          {isIssuer && (
            <button
              onClick={async () => {
                const res = await fetch(`/api/bonos/${id}/bondistas`, { method: "POST" });
                const data = await res.json();
                if (data.success) {
                  flash(data.mensaje);
                  // Refrescar lista
                  fetch(`/api/bonos/${id}/bondistas`).then((r) => r.json()).then((d) => {
                    if (d.success) setBondistas(d.bondistas);
                  });
                } else {
                  flash(data.error ?? "Error al sincronizar", "err");
                }
              }}
              className="rounded-md border border-slate-600 px-3 py-1 text-xs text-slate-400 hover:border-solana-purple hover:text-solana-purple"
            >
              Sincronizar con blockchain
            </button>
          )}
        </div>
        {bondistas.length === 0 ? (
          <p className="text-sm text-slate-400">Sin bondistas registrados</p>
        ) : (
          <div className="space-y-2">
            {bondistas.map((b) => (
              <div key={b.publicKey} className="flex items-center justify-between rounded-lg border border-solana-border p-3">
                <div>
                  <p className="text-sm font-medium text-white">{b.username}</p>
                  <p className="font-mono text-xs text-slate-400">{b.publicKey.slice(0, 16)}…</p>
                </div>
                <span className="text-sm font-bold text-solana-green">{b.net} bonos (historial)</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
