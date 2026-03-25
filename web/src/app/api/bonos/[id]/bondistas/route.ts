import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { connectDB } from "@/lib/mongodb";
import Compra from "@/models/Compra";
import { getServerSession } from "@/lib/auth";
import { getConnection, BOND_MINT_PDA } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

// GET — lista bondistas calculando posición neta desde MongoDB
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  await connectDB();

  const compras = await Compra.find({ bonoId: params.id });

  const holdings: Record<string, { username: string; publicKey: string; net: number }> = {};

  for (const c of compras) {
    const key = c.walletPublicKey;
    if (!holdings[key]) {
      holdings[key] = { username: c.username, publicKey: key, net: 0 };
    }
    if (c.type === "buy" || c.type === "transfer_in") {
      holdings[key].net += c.quantity;
    } else if (c.type === "transfer_out") {
      holdings[key].net -= c.quantity;
    }
  }

  const bondistas = Object.values(holdings).filter((h) => h.net > 0);
  return NextResponse.json({ success: true, bondistas });
}

// POST — sincroniza MongoDB con saldos on-chain reales.
// Elimina registros de wallets que ya no tienen tokens (ej: tras re-despliegue).
export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  await connectDB();
  const connection = getConnection();

  // Obtener todas las wallets con compras registradas
  const compras = await Compra.find({ bonoId: params.id });
  const wallets = [...new Set(compras.map((c) => c.walletPublicKey))];

  let limpiadas = 0;
  const resultados: { wallet: string; onChain: number; accion: string }[] = [];

  for (const walletStr of wallets) {
    try {
      const pubkey = new PublicKey(walletStr);
      const ata = getAssociatedTokenAddressSync(BOND_MINT_PDA, pubkey);
      const balance = await connection
        .getTokenAccountBalance(ata)
        .then((r) => r.value.uiAmount ?? 0)
        .catch(() => 0);

      if (balance === 0) {
        // Sin tokens on-chain → eliminar sus registros de MongoDB
        await Compra.deleteMany({ bonoId: params.id, walletPublicKey: walletStr });
        limpiadas++;
        resultados.push({ wallet: walletStr.slice(0, 12) + "…", onChain: 0, accion: "eliminado" });
      } else {
        resultados.push({ wallet: walletStr.slice(0, 12) + "…", onChain: balance, accion: "ok" });
      }
    } catch {
      // wallet inválida — ignorar
    }
  }

  return NextResponse.json({
    success: true,
    mensaje: `Sincronización completada. ${limpiadas} wallet(s) limpiadas.`,
    resultados,
  });
}
