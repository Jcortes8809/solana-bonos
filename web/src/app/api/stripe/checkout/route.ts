import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { getServerSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session?.publicKey) {
    return NextResponse.json(
      { success: false, error: "Wallet no desbloqueada" },
      { status: 401 }
    );
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { success: false, error: "Stripe no configurado en este entorno" },
      { status: 503 }
    );
  }

  const { amountEur } = await req.json();
  if (!amountEur || amountEur < 1) {
    return NextResponse.json({ success: false, error: "Importe inválido" }, { status: 400 });
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const origin = req.headers.get("origin") ?? "http://localhost:3000";

  const checkoutSession = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "eur",
          product_data: {
            name: `${amountEur} EUROCC`,
            description: "EuroCoin estable en Solana",
          },
          unit_amount: amountEur * 100, // céntimos
        },
        quantity: 1,
      },
    ],
    metadata: {
      username: session.sub,
      publicKey: session.publicKey,
      amountEur: String(amountEur),
    },
    success_url: `${origin}/dashboard?stripe=success&amount=${amountEur}`,
    cancel_url: `${origin}/dashboard?stripe=cancel`,
  });

  return NextResponse.json({ success: true, url: checkoutSession.url });
}
