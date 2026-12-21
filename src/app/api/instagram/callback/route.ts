import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { assignedAccounts, exchangeCode, getProfile } from "@/lib/instagram";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(`${process.env.APP_URL}/accounts?${q}`);
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${process.env.APP_URL}/login`);

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code) return back(`error=${encodeURIComponent(req.nextUrl.searchParams.get("error_description") || "Connection was cancelled.")}`);
  if (!state || state !== req.cookies.get("ig_state")?.value) return back("error=Connection+expired.+Try+again.");

  try {
    const { token, expiresAt } = await exchangeCode(code);
    const accounts = await assignedAccounts(token);
    if (!accounts.length) return back("error=No+Instagram+pages+were+shared.+Click+Connect+again+and+tick+your+pages.");
    let connected = 0;
    const failed: string[] = [];
    for (const a of accounts) {
      try {
        const p = await getProfile(a.id, token);
        const data = {
          username: p.username ?? a.username,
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
        await db.account.upsert({ where: { igUserId: a.id }, update: { ...data, active: true }, create: { igUserId: a.id, ...data } });
        connected++;
      } catch {
        failed.push(a.username);
      }
    }
    const msg = `${connected} page${connected === 1 ? "" : "s"}` + (failed.length ? `. Could not read: @${failed.join(", @")}` : "");
    const res = back(`connected=${encodeURIComponent(msg)}`);
    res.cookies.delete("ig_state");
    return res;
  } catch (e) {
    return back(`error=${encodeURIComponent(e instanceof Error ? e.message : "Could not connect.")}`);
  }
}
