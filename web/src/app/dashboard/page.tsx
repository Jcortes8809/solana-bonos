"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

interface Balance {
  bonds: number;
  eurocc: number;
  sol: number;
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [balance, setBalance] = useState<Balance | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [stripeAmount, setStripeAmount] = useState(100);

  const stripeStatus = searchParams.get("stripe");

  const loadBalance = () =>
    fetch("/api/balance")
      .then((r) => r.json())
      .then((b) => { if (b.success) setBalance(b); });

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then(async (d) => {
        if (!d.success) { router.push("/login"); return; }
        if (!d.publicKey) { router.push("/wallets"); return; }
        setPublicKey(d.publicKey);
        await loadBalance();
      })
      .catch(() => router.push("/login"))
      .finally(() => setLoading(false));
  }, [router]);

  // Recargar balance si venimos de un pago Stripe exitoso (el webhook puede tardar unos segundos)
  useEffect(() => {
    if (stripeStatus !== "success") return;
    const interval = setInterval(() => loadBalance(), 3000);
    const timeout = setTimeout(() => clearInterval(interval), 30000);
    return () => { clearInterval(interval); clearTimeout(timeout); };
  }, [stripeStatus]);

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(""), 6000);
  };

  const faucet = async (type: "sol" | "eurocc") => {
    flash("Procesando…");
    const res = await fetch(`/api/faucet/${type}`, { method: "POST" });
    const data = await res.json();
    flash(data.success ? `✓ ${data.amount} recibidos` : `Error: ${data.error}`);
    if (data.success) loadBalance();
  };

  const handleStripe = async () => {
    const res = await fetch("/api/stripe/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amountEur: stripeAmount }),
    });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
    else flash(data.error ?? "Error Stripe");
  };

  if (loading) return <p className="mt-16 text-center text-slate-400">Cargando…</p>;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold text-white">Panel</h1>

      {stripeStatus === "success" && (
        <div className="rounded-lg bg-green-500/10 px-4 py-3 text-green-400">
          ✓ Pago completado. Tu EUROCC se acreditará en breve.
        </div>
      )}
      {stripeStatus === "cancel" && (
        <div className="rounded-lg bg-yellow-500/10 px-4 py-3 text-yellow-400">
          Pago cancelado.
        </div>
      )}

      {publicKey && (
        <div className="rounded-xl border border-solana-border bg-solana-card p-4">
          <p className="text-xs text-slate-400">Wallet activa</p>
          <p className="mt-1 break-all font-mono text-sm text-slate-200">{publicKey}</p>
        </div>
      )}

      {/* Balances */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Bonos BonoDeuda", value: balance?.bonds ?? 0, unit: "BND" },
          { label: "EuroCoin", value: balance?.eurocc ?? 0, unit: "EUROCC" },
          { label: "SOL", value: (balance?.sol ?? 0).toFixed(4), unit: "SOL" },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-solana-border bg-solana-card p-5">
            <p className="text-xs text-slate-400">{item.label}</p>
            <p className="mt-1 text-2xl font-bold text-white">{item.value.toLocaleString()}</p>
            <p className="text-xs text-slate-500">{item.unit}</p>
          </div>
        ))}
      </div>

      {/* Faucet */}
      <div className="rounded-xl border border-solana-border bg-solana-card p-6">
        <h2 className="mb-1 text-lg font-semibold text-white">Faucet</h2>
        <p className="mb-4 text-sm text-slate-400">Solo disponible en localnet/devnet</p>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => faucet("sol")}
            className="rounded-lg border border-solana-border px-4 py-2 text-sm text-slate-300 transition-colors hover:border-solana-green hover:text-solana-green"
          >
            + 2 SOL
          </button>
          <button
            onClick={() => faucet("eurocc")}
            className="rounded-lg border border-solana-border px-4 py-2 text-sm text-slate-300 transition-colors hover:border-solana-purple hover:text-solana-purple"
          >
            + 5 000 EUROCC
          </button>
        </div>
        {msg && <p className="mt-3 text-sm text-solana-green">{msg}</p>}
      </div>

      {/* Stripe */}
      <div className="rounded-xl border border-solana-border bg-solana-card p-6">
        <h2 className="mb-1 text-lg font-semibold text-white">Comprar EUROCC con Stripe</h2>
        <p className="mb-4 text-sm text-slate-400">1 EUR = 1 EUROCC · Pago con tarjeta</p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="number"
            min={1}
            value={stripeAmount}
            onChange={(e) => setStripeAmount(Number(e.target.value))}
            className="w-28 rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 text-white focus:border-solana-purple focus:outline-none"
          />
          <span className="text-sm text-slate-400">EUR</span>
          <button
            onClick={handleStripe}
            className="rounded-lg bg-[#635BFF] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Pagar con Stripe
          </button>
        </div>
      </div>

      {/* Quick links */}
      <div className="flex gap-3">
        <a href="/bonos" className="rounded-lg border border-solana-border px-4 py-2 text-sm text-slate-300 hover:text-white">
          Ver Bonos →
        </a>
        <a href="/portfolio" className="rounded-lg border border-solana-border px-4 py-2 text-sm text-slate-300 hover:text-white">
          Mi Cartera →
        </a>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense>
      <DashboardContent />
    </Suspense>
  );
}
