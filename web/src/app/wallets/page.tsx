"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Wallet {
  _id: string;
  name: string;
  publicKey: string;
  createdAt: string;
}

export default function WalletsPage() {
  const router = useRouter();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ name: "", password: "", confirm: "" });
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = () =>
    fetch("/api/wallets")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setWallets(d.wallets);
        else router.push("/login");
      })
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (createForm.password !== createForm.confirm) {
      setError("Las contraseñas no coinciden");
      return;
    }
    const res = await fetch("/api/wallets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: createForm.name, password: createForm.password }),
    });
    const data = await res.json();
    if (data.success) {
      setShowCreate(false);
      setCreateForm({ name: "", password: "", confirm: "" });
      setSuccess("Wallet creada con éxito");
      load();
    } else {
      setError(data.error ?? "Error al crear wallet");
    }
  };

  const handleUnlock = async (walletId: string) => {
    setError("");
    const res = await fetch(`/api/wallets/${walletId}/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: unlockPassword }),
    });
    const data = await res.json();
    if (data.success) {
      router.push("/dashboard");
    } else {
      setError(data.error ?? "Contraseña incorrecta");
    }
  };

  if (loading) return <p className="mt-16 text-center text-slate-400">Cargando…</p>;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Mis Wallets</h1>
        <button
          onClick={() => { setShowCreate(true); setError(""); setSuccess(""); }}
          className="rounded-lg bg-solana-purple px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          + Nueva Wallet
        </button>
      </div>

      {success && (
        <p className="mb-4 rounded-md bg-green-500/10 px-4 py-2 text-sm text-green-400">{success}</p>
      )}
      {error && (
        <p className="mb-4 rounded-md bg-red-500/10 px-4 py-2 text-sm text-red-400">{error}</p>
      )}

      {/* Lista de wallets */}
      {wallets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-solana-border p-12 text-center">
          <p className="text-slate-400">No tienes wallets aún.</p>
          <button
            onClick={() => setShowCreate(true)}
            className="mt-3 text-sm text-solana-purple hover:underline"
          >
            Crea tu primera wallet
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {wallets.map((w) => (
            <div key={w._id} className="rounded-xl border border-solana-border bg-solana-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-white">{w.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-slate-400">
                    {w.publicKey.slice(0, 12)}…{w.publicKey.slice(-8)}
                  </p>
                </div>
                <button
                  onClick={() => { setUnlocking(w._id); setUnlockPassword(""); setError(""); }}
                  className="rounded-lg border border-solana-purple px-3 py-1.5 text-sm text-solana-purple hover:bg-solana-purple/10"
                >
                  Desbloquear
                </button>
              </div>

              {/* Formulario de desbloqueo inline */}
              {unlocking === w._id && (
                <div className="mt-3 flex gap-2 border-t border-solana-border pt-3">
                  <input
                    type="password"
                    value={unlockPassword}
                    onChange={(e) => setUnlockPassword(e.target.value)}
                    placeholder="Contraseña"
                    className="flex-1 rounded-lg border border-solana-border bg-[#0d0d1a] px-3 py-1.5 text-sm text-white focus:border-solana-purple focus:outline-none"
                    onKeyDown={(e) => e.key === "Enter" && handleUnlock(w._id)}
                    autoFocus
                  />
                  <button
                    onClick={() => handleUnlock(w._id)}
                    className="rounded-lg bg-solana-purple px-3 py-1.5 text-sm text-white hover:opacity-90"
                  >
                    OK
                  </button>
                  <button
                    onClick={() => setUnlocking(null)}
                    className="rounded-lg border border-solana-border px-3 py-1.5 text-sm text-slate-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal crear wallet */}
      {showCreate && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-solana-border bg-solana-card p-6 shadow-xl">
            <h2 className="mb-4 text-lg font-bold text-white">Nueva Wallet</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <input
                type="text"
                placeholder="Nombre (ej. Mi Wallet Principal)"
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                required
                className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-4 py-2.5 text-white placeholder-slate-500 focus:border-solana-purple focus:outline-none"
              />
              <input
                type="password"
                placeholder="Contraseña"
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                minLength={4}
                required
                className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-4 py-2.5 text-white placeholder-slate-500 focus:border-solana-purple focus:outline-none"
              />
              <input
                type="password"
                placeholder="Confirmar contraseña"
                value={createForm.confirm}
                onChange={(e) => setCreateForm({ ...createForm, confirm: e.target.value })}
                minLength={4}
                required
                className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-4 py-2.5 text-white placeholder-slate-500 focus:border-solana-purple focus:outline-none"
              />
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
