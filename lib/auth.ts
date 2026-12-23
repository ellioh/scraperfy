import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const COOKIE_NAME = "scraperfy_admin_token";
export const SESSION_SECONDS = 60 * 60 * 8;

/**
 * Secreto de firma. SIN valor por defecto: antes habia un fallback hardcodeado
 * en el repo publico, lo que permitia a cualquiera falsificar una sesion admin.
 * Si falta o es corto, la autenticacion falla cerrada (nadie entra).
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

/** Token = `<expira_en_epoch_seg>.<firma HMAC-SHA256>`; no contiene el secreto. */
export function generateToken(): string {
  const secret = getSecret();
  if (!secret) throw new Error("ADMIN_TOKEN_SECRET no esta definido o tiene menos de 32 caracteres");
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = String(exp);
  return `${payload}.${firmar(payload, secret)}`;
}

export function verifyToken(token: string): boolean {
  const secret = getSecret();
  if (!secret) return false;
  const [payload, firma, ...resto] = token.split(".");
  if (!payload || !firma || resto.length) return false;
  if (!/^\d+$/.test(payload)) return false;
  if (!igual(firma, firmar(payload, secret))) return false;
  return Number(payload) > Math.floor(Date.now() / 1000);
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
