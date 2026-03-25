"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface SessionInfo {
  username: string;
  publicKey: string | null;
  walletId: string | null;
}

const NAV_LINKS = [
  { href: "/dashboard", label: "Panel" },
  { href: "/bonos", label: "Bonos" },
  { href: "/portfolio", label: "Mi Cartera" },
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setSession({ username: d.username, publicKey: d.publicKey, walletId: d.walletId });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [pathname]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession(null);
    router.push("/login");
  };

  return (
    <nav className="border-b border-solana-border bg-solana-card px-6 py-3">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        {/* Logo */}
        <Link href={session ? "/dashboard" : "/"} className="flex items-center gap-2">
          <span className="text-xl font-bold text-solana-purple">◈</span>
          <span className="font-semibold text-white">BonoDeuda</span>
          <span className="rounded bg-solana-purple/20 px-1.5 py-0.5 text-xs text-solana-purple">
            Solana
          </span>
        </Link>

        {/* Nav */}
        {session && (
          <div className="hidden gap-1 md:flex">
            {NAV_LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  pathname.startsWith(href)
                    ? "bg-solana-purple/20 text-solana-purple"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
        )}

        {/* Auth */}
        <div className="flex items-center gap-3">
          {loading ? (
            <div className="h-8 w-24 animate-pulse rounded-md bg-solana-border" />
          ) : session ? (
            <>
              <Link
                href="/wallets"
                className="flex items-center gap-2 rounded-md border border-solana-border px-3 py-1.5 text-sm text-slate-300 hover:text-white"
              >
                <span className="h-2 w-2 rounded-full bg-solana-green" />
                <span className="max-w-[120px] truncate">{session.username}</span>
                {session.publicKey && (
                  <span className="text-xs text-slate-500">
                    {session.publicKey.slice(0, 4)}…{session.publicKey.slice(-4)}
                  </span>
                )}
              </Link>
              <button
                onClick={handleLogout}
                className="rounded-md px-3 py-1.5 text-sm text-slate-400 hover:text-red-400"
              >
                Salir
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-solana-purple px-4 py-1.5 text-sm font-medium text-white hover:bg-solana-purple/80"
            >
              Entrar
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
