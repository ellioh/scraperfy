// Genera un secreto TOTP para el 2FA del panel admin.
//   node scripts/totp-secret.mjs
// Guarda el valor en ADMIN_TOTP_SECRET y agrega la URI a tu app de autenticacion (Google Authenticator, Authy, 1Password...).
import { randomBytes } from "node:crypto";
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
let bits = 0, v = 0, s = "";
for (const b of randomBytes(20)) { v = (v << 8) | b; bits += 8; while (bits >= 5) { s += A[(v >>> (bits - 5)) & 31]; bits -= 5; } }
console.log("ADMIN_TOTP_SECRET=" + s);
console.log("URI para la app: otpauth://totp/Scraperfy:admin?secret=" + s + "&issuer=Scraperfy");
