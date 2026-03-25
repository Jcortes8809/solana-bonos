/**
 * POST /api/bonos/[id]/claim-coupon
 * El bonista reclama su cupón on-chain.
 */
import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, getAccount } from "@solana/spl-token";
import { connectDB } from "@/lib/mongodb";
import Bono from "@/models/Bono";
import { getServerSession } from "@/lib/auth";
import {
  getConnection,
  buildProgram,
  keypairFromSessionKey,
  extractAnchorError,
  EUROCOIN_MINT_PDA,
  BOND_MINT_PDA,
  deriveCouponClaimPDA,
} from "@/lib/solana-server";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session?.privateKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  const { couponIndex } = await req.json();
  if (couponIndex === undefined || couponIndex < 0 || couponIndex > 3) {
    return NextResponse.json({ success: false, error: "Índice inválido (0-3)" }, { status: 400 });
  }

  await connectDB();
  const bono = await Bono.findById(params.id);
  if (!bono) {
    return NextResponse.json({ success: false, error: "Bono no encontrado" }, { status: 404 });
  }

  // Verificar que el emisor haya marcado este cupón como pagable
  const couponPayment = bono.couponPayments.find((p) => p.index === couponIndex);
  if (!couponPayment) {
    return NextResponse.json(
      { success: false, error: "El emisor aún no ha autorizado este pago de cupón" },
      { status: 403 }
    );
  }

  try {
    const connection = getConnection();
    const keypair = keypairFromSessionKey(session.privateKey);
    const investorPubkey = new PublicKey(session.publicKey!);

    const eurocoinATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair,
      EUROCOIN_MINT_PDA,
      investorPubkey
    );
    const bondATA = await getOrCreateAssociatedTokenAccount(
      connection,
      keypair,
      BOND_MINT_PDA,
      investorPubkey
    );

    // Validar que el inversor tenga bonos antes de llamar on-chain
    const bondAccount = await getAccount(connection, bondATA.address).catch(() => null);
    const bondBalance = bondAccount ? Number(bondAccount.amount) : 0;
    if (bondBalance === 0) {
      return NextResponse.json(
        { success: false, error: "No tienes tokens BonoDeuda. Debes comprar bonos para reclamar cupones." },
        { status: 400 }
      );
    }

    const couponClaim = deriveCouponClaimPDA(investorPubkey, couponIndex);

    // Verificar si el cupón ya fue reclamado (coupon_claim PDA ya existe)
    const claimAccount = await connection.getAccountInfo(couponClaim);
    if (claimAccount) {
      return NextResponse.json(
        { success: false, error: "Este cupón ya fue reclamado por esta wallet." },
        { status: 409 }
      );
    }

    const program = buildProgram(connection, keypair);
    const sig = await program.methods
      .claimCoupon(couponIndex)
      .accounts({
        investor: investorPubkey,
        couponClaim,
        investorBondAccount: bondATA.address,
        investorEurocoinAccount: eurocoinATA.address,
      } as never)
      .signers([keypair])
      .rpc();

    return NextResponse.json({ success: true, signature: sig });
  } catch (err) {
    console.error("claim-coupon error:", err);
    return NextResponse.json({ success: false, error: extractAnchorError(err) }, { status: 500 });
  }
}
