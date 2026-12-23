import { NextRequest, NextResponse } from "next/server";
import { COOKIE_NAME, revokeToken } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (token) {
    try { await revokeToken(token); } catch (err) { console.error("[logout]", err); }
  }
  const res = NextResponse.redirect(new URL("/admin", process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000"), 303);
  res.cookies.delete(COOKIE_NAME);
  return res;
}
