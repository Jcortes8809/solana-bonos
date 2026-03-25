import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getServerSession } from "@/lib/auth";
import { getConnection, deriveCouponClaimPDA } from "@/lib/solana-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/bonos/[id]/coupon-claimed?index=0
 * Verifica on-chain si esta wallet ya reclamó el cupón de índice `index`.
 */
export async function GET(
  req: NextRequest,
  _ctx: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session?.publicKey) {
    return NextResponse.json({ claimed: false });
  }

  const index = Number(req.nextUrl.searchParams.get("index") ?? "-1");
  if (index < 0 || index > 3) {
    return NextResponse.json({ claimed: false });
  }

  try {
    const connection = getConnection();
    const investorPubkey = new PublicKey(session.publicKey);
    const couponClaimPDA = deriveCouponClaimPDA(investorPubkey, index);
    const account = await connection.getAccountInfo(couponClaimPDA);
    return NextResponse.json({ claimed: !!account });
  } catch {
    return NextResponse.json({ claimed: false });
  }
}
