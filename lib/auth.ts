import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";

export const COOKIE_NAME = "scraperfy_admin_token";
export const SESSION_SECONDS = 60 * 60 * 8;

/**
 * Secreto de firma. SIN valor por defecto: si falta o es corto, la autenticacion
 * falla cerrada (nadie entra).
 */
function getSecret(): string | null {
  const s = process.env.ADMIN_TOKEN_SECRET;
  return s && s.length >= 32 ? s : null;
}

function firmar(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function igual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Compara dos strings en tiempo constante (sin filtrar longitud ni prefijo). */
export function compararSeguro(a: string, b: string): boolean {
  const ha = createHmac("sha256", "cmp").update(a).digest();
  const hb = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Token = `<id>.<expira_epoch_seg>.<firma HMAC>`. Ademas de la firma, el id debe
 * existir en `admin_sesiones`: asi "Cerrar sesion" invalida el token en el servidor.
 */
export async function generateToken(): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error("ADMIN_TOKEN_SECRET no esta definido o tiene menos de 32 caracteres");
  const id = randomBytes(24).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  await execute("DELETE FROM admin_sesiones WHERE expira < ?", [new Date()]); // limpieza oportunista
  await execute("INSERT INTO admin_sesiones (id, expira) VALUES (?, ?)", [id, new Date(exp * 1000)]);
  const payload = `${id}.${exp}`;
  return `${payload}.${firmar(payload, secret)}`;
}

function partes(token: string): { id: string; exp: number } | null {
  const secret = getSecret();
  if (!secret) return null;
  const p = token.split(".");
  if (p.length !== 3) return null;
  const [id, exp, firma] = p;
  if (!id || !/^\d+$/.test(exp)) return null;
  if (!igual(firma, firmar(`${id}.${exp}`, secret))) return null;
  if (Number(exp) <= Math.floor(Date.now() / 1000)) return null;
  return { id, exp: Number(exp) };
}

export async function verifyToken(token: string): Promise<boolean> {
  const t = partes(token);
  if (!t) return false;
  try {
    const rows = await query<RowDataPacket>("SELECT 1 FROM admin_sesiones WHERE id = ? AND expira > ? LIMIT 1", [t.id, new Date()]);
    return rows.length > 0;
  } catch {
    return false; // si la BD falla, nadie entra
  }
}

/** Revoca la sesion de un token (cerrar sesion). */
export async function revokeToken(token: string): Promise<void> {
  const t = partes(token);
  if (t) await execute("DELETE FROM admin_sesiones WHERE id = ?", [t.id]);
}

export async function getAdminToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_NAME)?.value;
}

export async function isAuthenticated(): Promise<boolean> {
  const token = await getAdminToken();
  if (!token) return false;
  return verifyToken(token);
}
