import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { authorizeUrl } from "@/lib/instagram";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${process.env.APP_URL}/login`);
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set("ig_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
  return res;
}
