/**
 * POST /api/bonos/[id]/pay-coupon
 * El propietario del bono marca un cupón como pagado en MongoDB.
 * Los bonistas lo reclamarán on-chain desde su cartera.
 */
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Bono from "@/models/Bono";
import { getServerSession } from "@/lib/auth";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session?.publicKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  const { couponIndex } = await req.json();
  if (couponIndex === undefined || couponIndex < 0 || couponIndex > 3) {
    return NextResponse.json({ success: false, error: "Índice de cupón inválido (0-3)" }, { status: 400 });
  }

  await connectDB();
  const bono = await Bono.findById(params.id);
  if (!bono) {
    return NextResponse.json({ success: false, error: "Bono no encontrado" }, { status: 404 });
  }
  if (bono.issuerPublicKey !== session.publicKey) {
    return NextResponse.json({ success: false, error: "Solo el emisor puede marcar pagos" }, { status: 403 });
  }

  const alreadyPaid = bono.couponPayments.some((p) => p.index === couponIndex);
  if (alreadyPaid) {
    return NextResponse.json({ success: false, error: "Cupón ya marcado como pagado" }, { status: 409 });
  }

  bono.couponPayments.push({
    index: couponIndex,
    paidAt: new Date(),
    markedByUsername: session.sub,
  });
  await bono.save();

  return NextResponse.json({ success: true, couponIndex });
}
