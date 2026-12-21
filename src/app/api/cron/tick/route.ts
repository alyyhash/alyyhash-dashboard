import { NextRequest, NextResponse } from "next/server";
import { tick } from "@/lib/publisher";

// Alternative to the always-on worker: call this every minute from a cron service
// with header "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const lines: string[] = [];
  await tick((m) => lines.push(m));
  return NextResponse.json({ ok: true, log: lines });
}
export const maxDuration = 60;
