"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const data = await res.json();
      if (data.success) {
        router.push("/wallets");
      } else {
        setError(data.error ?? "Error de acceso");
      }
    } catch {
      setError("Error de red");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="w-full max-w-sm rounded-xl border border-solana-border bg-solana-card p-8 shadow-xl">
        <div className="mb-6 text-center">
          <span className="text-4xl">◈</span>
          <h1 className="mt-2 text-2xl font-bold text-white">BonoDeuda</h1>
          <p className="mt-1 text-sm text-slate-400">Introduce tu nombre de usuario para entrar</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm text-slate-300" htmlFor="username">
              Usuario
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ej. alice"
              minLength={2}
              required
              autoFocus
              className="w-full rounded-lg border border-solana-border bg-[#0d0d1a] px-4 py-2.5 text-white placeholder-slate-500 focus:border-solana-purple focus:outline-none focus:ring-1 focus:ring-solana-purple"
            />
          </div>

          {error && (
            <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading || username.trim().length < 2}
            className="w-full rounded-lg bg-solana-purple py-2.5 font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500">
          Si no tienes cuenta, se crea automáticamente.
        </p>
      </div>
    </div>
  );
}
