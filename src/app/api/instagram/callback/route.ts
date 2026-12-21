import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { exchangeCode, getProfile } from "@/lib/instagram";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(`${process.env.APP_URL}/accounts?${q}`);
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${process.env.APP_URL}/login`);

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code) return back(`error=${encodeURIComponent(req.nextUrl.searchParams.get("error_description") || "Connection was cancelled.")}`);
  if (!state || state !== req.cookies.get("ig_state")?.value) return back("error=Connection+expired.+Try+again.");

  try {
    const { token, expiresAt } = await exchangeCode(code.replace(/#_$/, ""));
    const p = await getProfile(token);
    const data = {
      username: p.username,
      name: p.name,
      profilePicture: p.profile_picture_url,
      biography: p.biography,
      followers: p.followers_count ?? 0,
      mediaCount: p.media_count ?? 0,
      accessToken: token,
      tokenExpiresAt: expiresAt,
      lastError: null,
      statsUpdatedAt: new Date(),
    };
    await db.account.upsert({ where: { igUserId: String(p.user_id) }, update: { ...data, active: true }, create: { igUserId: String(p.user_id), ...data } });
    const res = back(`connected=${encodeURIComponent(p.username)}`);
    res.cookies.delete("ig_state");
    return res;
  } catch (e) {
    return back(`error=${encodeURIComponent(e instanceof Error ? e.message : "Could not connect the account.")}`);
  }
}
