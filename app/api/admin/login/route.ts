import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, SESSION_SECONDS, compararSeguro, generateToken } from "@/lib/auth";

// Limite basico anti fuerza bruta (en memoria, por IP): 5 fallos -> bloqueo de 15 min.
const MAX_FALLOS = 5;
const VENTANA_MS = 15 * 60 * 1000;
const fallos = new Map<string, { n: number; hasta: number }>();

function ipDe(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "desconocida";
}

export async function POST(request: NextRequest) {
  const ip = ipDe(request);
  const ahora = Date.now();
  const reg = fallos.get(ip);
  if (reg && reg.hasta > ahora && reg.n >= MAX_FALLOS) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let password: unknown;
  try {
    ({ password } = await request.json());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected || typeof password !== "string" || !compararSeguro(password, expected)) {
    const n = reg && reg.hasta > ahora ? reg.n + 1 : 1;
    fallos.set(ip, { n, hasta: ahora + VENTANA_MS });
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let token: string;
  try {
    token = generateToken();
  } catch (err) {
    console.error("[login]", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, msg: "Servidor mal configurado" }, { status: 500 });
  }

  fallos.delete(ip);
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
