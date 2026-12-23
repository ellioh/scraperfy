import { createHmac } from "crypto";

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32ADesdeBytes(b32: string): Buffer | null {
  const limpio = b32.replace(/[\s=]/g, "").toUpperCase();
  if (!limpio || /[^A-Z2-7]/.test(limpio)) return null;
  let bits = 0, valor = 0;
  const out: number[] = [];
  for (const c of limpio) {
    valor = (valor << 5) | ALFABETO.indexOf(c);
    bits += 5;
    if (bits >= 8) { out.push((valor >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

/** Secreto TOTP configurado (base32) o null si el 2FA no esta activado. */
export function totpSecret(): Buffer | null {
  const s = process.env.ADMIN_TOTP_SECRET;
  return s ? base32ADesdeBytes(s) : null;
}

export function totpActivo(): boolean {
  return totpSecret() !== null;
}

function codigo(secreto: Buffer, paso: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(paso));
  const h = createHmac("sha1", secreto).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

/** Verifica un codigo de 6 digitos (RFC 6238, pasos de 30 s, tolerancia de +-1 paso). */
export function verificarTotp(ingresado: unknown): boolean {
  const secreto = totpSecret();
  if (!secreto || typeof ingresado !== "string") return false;
  const limpio = ingresado.replace(/\s/g, "");
  if (!/^\d{6}$/.test(limpio)) return false;
  const paso = Math.floor(Date.now() / 30_000);
  let ok = false;
  for (const d of [-1, 0, 1]) if (codigo(secreto, paso + d) === limpio) ok = true;
  return ok;
}
