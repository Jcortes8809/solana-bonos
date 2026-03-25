"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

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
}

const emptyForm = {
  name: "",
  description: "",
  nominalValue: 1000,
  couponRateBps: 400,
  redemptionRateBps: 700,
  maturityDate: "2029-04-21",
};

export default function BonosPage() {
  const router = useRouter();
  const [bonos, setBonos] = useState<Bono[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [publicKey, setPublicKey] = useState<string | null>(null);

  const load = () =>
    fetch("/api/bonos")
      .then((r) => r.json())
      .then((d) => { if (d.success) setBonos(d.bonos); })
      .finally(() => setLoading(false));

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (!d.success) router.push("/login");
        else setPublicKey(d.publicKey);
      });
    load();
  }, [router]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/bonos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (data.success) {
      setShowCreate(false);
      setForm(emptyForm);
      setSuccess("Bono creado correctamente");
      load();
    } else {
      setError(data.error ?? "Error al crear bono");
    }
  };

  if (loading) return <p className="mt-16 text-center text-slate-400">Cargando…</p>;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Bonos</h1>
        {publicKey && (
          <button
            onClick={() => { setShowCreate(true); setError(""); setSuccess(""); }}
            className="rounded-lg bg-solana-purple px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            + Crear Bono
          </button>
        )}
      </div>

      {success && (
        <p className="mb-4 rounded-md bg-green-500/10 px-4 py-2 text-sm text-green-400">{success}</p>
      )}

      {bonos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-solana-border p-12 text-center">
          <p className="text-slate-400">No hay bonos registrados aún.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {bonos.map((b) => (
            <div
              key={b._id}
              className="cursor-pointer rounded-xl border border-solana-border bg-solana-card p-5 transition-colors hover:border-solana-purple/50"
              onClick={() => router.push(`/bonos/${b._id}`)}
            >
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-semibold text-white">{b.name}</h2>
                  {b.description && (
                    <p className="mt-0.5 text-sm text-slate-400">{b.description}</p>
                  )}
                </div>
                <span className="rounded-full bg-solana-green/10 px-2 py-0.5 text-xs text-solana-green">
                  {b.totalSupply} emitidos
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-400">
                <span>Nominal: <strong className="text-white">{b.nominalValue.toLocaleString()} €</strong></span>
                <span>Cupón: <strong className="text-white">{b.couponRateBps / 100}%</strong></span>
                <span>Prima: <strong className="text-white">{b.redemptionRateBps / 100}%</strong></span>
                <span>Vto.: <strong className="text-white">{new Date(b.maturityDate).toLocaleDateString("es-ES")}</strong></span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Emisor: {b.issuerUsername} · {b.issuerPublicKey.slice(0, 8)}…
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Modal crear bono */}
      {showCreate && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-solana-border bg-solana-card p-6 shadow-xl">
            <h2 className="mb-4 text-lg font-bold text-white">Nuevo Bono</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                type="text"
                placeholder="Nombre del bono"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-4 py-2.5 text-white placeholder-slate-500 focus:border-solana-purple focus:outline-none"
              />
              <input
                type="text"
                placeholder="Descripción (opcional)"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-4 py-2.5 text-white placeholder-slate-500 focus:border-solana-purple focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Nominal (€)</label>
                  <input
                    type="number"
                    value={form.nominalValue}
                    onChange={(e) => setForm({ ...form, nominalValue: Number(e.target.value) })}
                    required
                    className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 text-white focus:border-solana-purple focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Cupón (puntos básicos, 400 = 4%)</label>
                  <input
                    type="number"
                    value={form.couponRateBps}
                    onChange={(e) => setForm({ ...form, couponRateBps: Number(e.target.value) })}
                    required
                    className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 text-white focus:border-solana-purple focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Prima de reembolso (bps)</label>
                  <input
                    type="number"
                    value={form.redemptionRateBps}
                    onChange={(e) => setForm({ ...form, redemptionRateBps: Number(e.target.value) })}
                    className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 text-white focus:border-solana-purple focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Fecha de vencimiento</label>
                  <input
                    type="date"
                    value={form.maturityDate}
                    onChange={(e) => setForm({ ...form, maturityDate: e.target.value })}
                    required
                    className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-2 text-white focus:border-solana-purple focus:outline-none"
                  />
                </div>
              </div>
              {error && <p className="text-sm text-red-400">{error}</p>}
              <div className="flex gap-2 pt-1">
                <button type="submit" className="flex-1 rounded-lg bg-solana-purple py-2.5 font-medium text-white hover:opacity-90">
                  Crear
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreate(false); setError(""); }}
                  className="rounded-lg border border-solana-border px-4 py-2.5 text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
