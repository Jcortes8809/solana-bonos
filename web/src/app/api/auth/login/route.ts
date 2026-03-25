import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { createSession, sessionCookieOptions } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { username } = await req.json();
    if (!username || typeof username !== "string" || username.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Usuario inválido (mínimo 2 caracteres)" },
        { status: 400 }
      );
    }

    await connectDB();
    const normalized = username.trim().toLowerCase();

    // Crear usuario si no existe (registro automático al primer login)
    await User.findOneAndUpdate(
      { username: normalized },
      { username: normalized },
      { upsert: true, new: true }
    );

    const token = await createSession({ sub: normalized });
    const response = NextResponse.json({ success: true, username: normalized });
    response.cookies.set(sessionCookieOptions(token));
    return response;
  } catch (err) {
    console.error("login error:", err);
    return NextResponse.json({ success: false, error: "Error interno" }, { status: 500 });
  }
}
