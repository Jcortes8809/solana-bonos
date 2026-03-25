import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import * as anchor from "@coral-xyz/anchor";
import {
  getConnection,
  getAdminKeypair,
  buildProgram,
  EUROCOIN_MINT_PDA,
} from "@/lib/solana-server";

export const runtime = "nodejs";

// Next.js necesita leer el body crudo para verificar la firma de Stripe
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const isDev = process.env.NODE_ENV === "development";

  if (!stripeKey) {
    return NextResponse.json(
      { error: "Stripe no configurado" },
      { status: 503 }
    );
  }

  const stripe = new Stripe(stripeKey);
  const rawBody = await req.text();

  let event: Stripe.Event;

  if (webhookSecret) {
    // Producción: verificar firma Stripe
    const sig = req.headers.get("stripe-signature");
    if (!sig) {
      return NextResponse.json({ error: "Sin firma Stripe" }, { status: 400 });
    }
    try {
      event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
    } catch (err) {
      console.error("Webhook signature verification failed:", err);
      return NextResponse.json(
        { error: "Firma inválida: " + String(err) },
        { status: 400 }
      );
    }
  } else if (isDev) {
    // Desarrollo local (WSL): parsear sin verificar firma
    console.warn("⚠ Webhook sin verificación de firma (solo desarrollo)");
    try {
      event = JSON.parse(rawBody) as Stripe.Event;
    } catch {
      return NextResponse.json({ error: "Body inválido" }, { status: 400 });
    }
  } else {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET requerido en producción" },
      { status: 503 }
    );
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;

    // Sólo procesar pagos completados
    if (session.payment_status !== "paid") {
      return NextResponse.json({ received: true });
    }

    const publicKeyStr = session.metadata?.publicKey;
    const amountEur = Number(session.metadata?.amountEur);

    if (!publicKeyStr || !amountEur) {
      console.error("Webhook: metadata incompleta", session.metadata);
      return NextResponse.json({ error: "Metadata incompleta" }, { status: 400 });
    }

    try {
      const connection = getConnection();
      const adminKeypair = getAdminKeypair();
      const recipientPubkey = new PublicKey(publicKeyStr);

      // Crear ATA del receptor si no existe
      const recipientATA = await getOrCreateAssociatedTokenAccount(
        connection,
        adminKeypair,
        EUROCOIN_MINT_PDA,
        recipientPubkey
      );

      const program = buildProgram(connection, adminKeypair);
      const amountBase = new anchor.BN(amountEur).muln(1_000_000);

      const sig = await program.methods
        .mintEurocoin(amountBase)
        .accounts({
          authority: adminKeypair.publicKey,
          recipientTokenAccount: recipientATA.address,
        } as never)
        .rpc();

      console.log(
        `Stripe webhook: acreditados ${amountEur} EUROCC a ${publicKeyStr} — tx: ${sig}`
      );
    } catch (err) {
      console.error("Stripe webhook: error al mintear EUROCC:", err);
      // Devolver 500 para que Stripe reintente
      return NextResponse.json(
        { error: "Error al mintear EUROCC: " + String(err) },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ received: true });
}
