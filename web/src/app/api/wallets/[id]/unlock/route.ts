import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import Wallet from "@/models/Wallet";
import { getServerSession, createSession, sessionCookieOptions } from "@/lib/auth";
import { decryptSecret } from "@/lib/encryption";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  const { password } = await req.json();
  if (!password) {
    return NextResponse.json({ success: false, error: "Contraseña requerida" }, { status: 400 });
  }

  await connectDB();
  const wallet = await Wallet.findOne({ _id: params.id, username: session.sub });
  if (!wallet) {
    return NextResponse.json({ success: false, error: "Wallet no encontrada" }, { status: 404 });
  }

  let privateKeyJson: string;
  try {
    privateKeyJson = decryptSecret(wallet.encryptedPrivateKey, password);
  } catch {
    return NextResponse.json(
      { success: false, error: "Contraseña incorrecta" },
      { status: 401 }
    );
  }

  // Actualizar sesión con la wallet desbloqueada (la private key va encriptada en el JWT)
  const newToken = await createSession({
    sub: session.sub,
    walletId: String(wallet._id),
    publicKey: wallet.publicKey,
    privateKey: privateKeyJson,
  });

  const response = NextResponse.json({
    success: true,
    publicKey: wallet.publicKey,
    walletName: wallet.name,
  });
  response.cookies.set(sessionCookieOptions(newToken));
  return response;
}
