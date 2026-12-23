import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { COOKIE_NAME, SESSION_SECONDS, compararSeguro, generateToken } from "@/lib/auth";
import { totpActivo, verificarTotp } from "@/lib/totp";
import { execute, query } from "@/lib/db";

// Anti fuerza bruta compartido entre instancias (tabla login_intentos): 5 fallos -> bloqueo de 15 min por IP.
const MAX_FALLOS = 5;
const VENTANA_MS = 15 * 60 * 1000;

function ipDe(request: NextRequest): string {
  return (request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "desconocida").slice(0, 64);
}

/** El login pregunta si debe mostrar el campo de codigo 2FA. */
export async function GET() {
  return NextResponse.json({ totp: totpActivo() });
}

export async function POST(request: NextRequest) {
  const ip = ipDe(request);
  const ahora = new Date();

  const prev = await query<RowDataPacket & { n: number; hasta: Date }>("SELECT n, hasta FROM login_intentos WHERE ip = ?", [ip]);
  if (prev[0] && new Date(prev[0].hasta) > ahora && prev[0].n >= MAX_FALLOS) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let body: { password?: unknown; codigo?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const expected = process.env.ADMIN_PASSWORD ?? "";
  const passOk = !!expected && typeof body.password === "string" && compararSeguro(body.password, expected);
  // Con 2FA activo el codigo TOTP tambien es obligatorio; ambos se evaluan siempre.
  const codigoOk = totpActivo() ? verificarTotp(body.codigo) : true;

  if (!passOk || !codigoOk) {
    await execute(
      `INSERT INTO login_intentos (ip, n, hasta) VALUES (?, 1, ?)
       ON DUPLICATE KEY UPDATE n = IF(hasta > ?, n + 1, 1), hasta = ?`,
      [ip, new Date(ahora.getTime() + VENTANA_MS), ahora, new Date(ahora.getTime() + VENTANA_MS)]
    );
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let token: string;
  try {
    token = await generateToken();
  } catch (err) {
    console.error("[login]", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, msg: "Servidor mal configurado" }, { status: 500 });
  }

  await execute("DELETE FROM login_intentos WHERE ip = ?", [ip]);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_SECONDS,
    path: "/",
  });
  return res;
}
