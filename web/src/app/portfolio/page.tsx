"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Balance {
  bonds: number;
  eurocc: number;
  sol: number;
}

interface Compra {
  _id: string;
  bonoId: string;
  quantity: number;
  pricePerBond: number;
  txSignature: string;
  type: string;
  createdAt: string;
}

interface BonoInfo {
  _id: string;
  name: string;
  nominalValue: number;
  couponRateBps: number;
}

export default function PortfolioPage() {
  const router = useRouter();
  const [balance, setBalance] = useState<Balance | null>(null);
  const [compras, setCompras] = useState<Compra[]>([]);
  const [bonos, setBonos] = useState<Record<string, BonoInfo>>({});
  const [loading, setLoading] = useState(true);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then(async (d) => {
        if (!d.success) { router.push("/login"); return; }
        if (!d.publicKey) { router.push("/wallets"); return; }
        setPublicKey(d.publicKey);

        const [balData, bonosData, comprasData] = await Promise.all([
          fetch("/api/balance").then((r) => r.json()),
          fetch("/api/bonos").then((r) => r.json()),
          fetch("/api/portfolio/compras").then((r) => r.json()),
        ]);

        if (balData.success) setBalance(balData);
        if (bonosData.success) {
          const map: Record<string, BonoInfo> = {};
          bonosData.bonos.forEach((b: BonoInfo) => { map[b._id] = b; });
          setBonos(map);
        }
        if (comprasData.success) setCompras(comprasData.compras);
      })
      .catch(() => router.push("/login"))
      .finally(() => setLoading(false));
  }, [router]);

  if (loading) return <p className="mt-16 text-center text-slate-400">Cargando…</p>;

  const totalNominal = (balance?.bonds ?? 0) * 1000;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold text-white">Mi Cartera</h1>

      {publicKey && (
        <p className="font-mono text-xs text-slate-500">{publicKey}</p>
      )}

      {/* Balances */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-solana-border bg-solana-card p-5">
          <p className="text-xs text-slate-400">Bonos BonoDeuda</p>
          <p className="mt-1 text-2xl font-bold text-solana-green">{balance?.bonds ?? 0}</p>
          <p className="text-xs text-slate-500">
            {totalNominal.toLocaleString()} € valor nominal
          </p>
        </div>
        <div className="rounded-xl border border-solana-border bg-solana-card p-5">
          <p className="text-xs text-slate-400">EuroCoin</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {(balance?.eurocc ?? 0).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500">EUROCC</p>
        </div>
        <div className="rounded-xl border border-solana-border bg-solana-card p-5">
          <p className="text-xs text-slate-400">SOL</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {(balance?.sol ?? 0).toFixed(4)}
          </p>
          <p className="text-xs text-slate-500">SOL</p>
        </div>
      </div>

      {/* Historial de transacciones */}
      <div className="rounded-xl border border-solana-border bg-solana-card">
        <div className="border-b border-solana-border px-6 py-4">
          <h2 className="font-semibold text-white">Historial de Transacciones</h2>
        </div>
        {compras.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-400">
            Sin transacciones registradas. <a href="/bonos" className="text-solana-purple hover:underline">Ver bonos disponibles</a>
          </div>
        ) : (
          <div className="divide-y divide-solana-border">
            {compras.map((c) => {
              const bono = bonos[c.bonoId];
              const typeLabel = c.type === "buy" ? "Compra" : c.type === "transfer_out" ? "Transferencia enviada" : "Transferencia recibida";
              const typeColor = c.type === "buy" ? "text-solana-green" : c.type === "transfer_out" ? "text-red-400" : "text-blue-400";
              return (
                <div key={c._id} className="flex items-center justify-between px-6 py-4">
                  <div>
                    <p className="text-sm font-medium text-white">
                      {bono?.name ?? "Bono"}
                    </p>
                    <p className={`text-xs ${typeColor}`}>{typeLabel}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(c.createdAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-white">{c.quantity} bonos</p>
                    <p className="text-xs text-slate-400">
                      {(c.quantity * c.pricePerBond).toLocaleString()} EUROCC
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Acciones rápidas */}
      <div className="flex gap-3">
        <a href="/bonos" className="rounded-lg border border-solana-border px-4 py-2 text-sm text-slate-300 hover:text-white">
          Comprar bonos →
        </a>
        <a href="/dashboard" className="rounded-lg border border-solana-border px-4 py-2 text-sm text-slate-300 hover:text-white">
          Faucet →
        </a>
      </div>
    </div>
  );
}
