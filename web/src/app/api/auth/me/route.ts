import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }
  return NextResponse.json({
    success: true,
    username: session.sub,
    walletId: session.walletId ?? null,
    publicKey: session.publicKey ?? null,
  });
}
