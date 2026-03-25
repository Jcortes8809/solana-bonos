import { NextRequest, NextResponse } from "next/server";
import { Keypair } from "@solana/web3.js";
import { connectDB } from "@/lib/mongodb";
import Wallet from "@/models/Wallet";
import { getServerSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/encryption";

export const dynamic = "force-dynamic";

// GET /api/wallets — listar wallets del usuario autenticado
export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  await connectDB();
  const wallets = await Wallet.find({ username: session.sub })
    .select("_id name publicKey createdAt")
    .sort({ createdAt: 1 });

  return NextResponse.json({ success: true, wallets });
}

// POST /api/wallets — crear nueva wallet
export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  const { name, password } = await req.json();
  if (!name || typeof name !== "string" || name.trim().length < 1) {
    return NextResponse.json({ success: false, error: "Nombre inválido" }, { status: 400 });
  }
  if (!password || typeof password !== "string" || password.length < 4) {
    return NextResponse.json(
      { success: false, error: "Contraseña demasiado corta (mínimo 4 caracteres)" },
      { status: 400 }
    );
  }

  // Generar keypair Solana
  const keypair = Keypair.generate();
  const publicKey = keypair.publicKey.toBase58();
  const privateKeyJson = JSON.stringify(Array.from(keypair.secretKey));
  const encryptedPrivateKey = encryptSecret(privateKeyJson, password);

  await connectDB();
  const wallet = await Wallet.create({
    username: session.sub,
    name: name.trim(),
    publicKey,
    encryptedPrivateKey,
  });

  return NextResponse.json({
    success: true,
    wallet: { _id: wallet._id, name: wallet.name, publicKey, createdAt: wallet.createdAt },
  });
}
