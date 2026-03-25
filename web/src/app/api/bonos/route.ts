import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Bono from "@/models/Bono";
import { getServerSession } from "@/lib/auth";
import { BOND_MINT_PDA } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

// GET /api/bonos — listar todos los bonos
export async function GET() {
  await connectDB();
  const bonos = await Bono.find().sort({ createdAt: -1 });
  return NextResponse.json({ success: true, bonos });
}

// POST /api/bonos — crear bono (guarda en MongoDB; la emisión on-chain es preexistente)
export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session?.publicKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  const body = await req.json();
  const { name, description, nominalValue, couponRateBps, redemptionRateBps, maturityDate } = body;

  if (!name || !nominalValue || !couponRateBps || !maturityDate) {
    return NextResponse.json({ success: false, error: "Faltan campos obligatorios" }, { status: 400 });
  }

  await connectDB();
  const bono = await Bono.create({
    name,
    description: description ?? "",
    nominalValue,
    couponRateBps,
    redemptionRateBps: redemptionRateBps ?? 700,
    maturityDate: new Date(maturityDate),
    totalSupply: 0,
    issuerUsername: session.sub,
    issuerPublicKey: session.publicKey,
    bondMintAddress: BOND_MINT_PDA.toBase58(),
    couponPayments: [],
  });

  return NextResponse.json({ success: true, bono });
}
