import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Compra from "@/models/Compra";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  await connectDB();
  const compras = await Compra.find({ username: session.sub }).sort({ createdAt: -1 });
  return NextResponse.json({ success: true, compras });
}
