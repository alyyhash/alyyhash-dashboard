"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dayKey, fromLocalInput, startOfDay } from "@/lib/time";

export type ScheduleInput = {
  clipIds: string[];
  accountIds: string[];
  start: string; // "YYYY-MM-DDTHH:mm" in team time zone
  staggerMinutes: number; // gap between accounts
  clipGapHours: number; // gap between clips on the same account
  caption: string; // blank = each clip's default caption
  shareToFeed: boolean;
};

export type ScheduleResult = { created: number; skipped: string[]; error?: string };

export async function createSchedule(input: ScheduleInput): Promise<ScheduleResult> {
  const user = await requireUser();
  if (!input.clipIds.length || !input.accountIds.length) return { created: 0, skipped: [], error: "Pick at least one clip and one account." };
  if (!input.start) return { created: 0, skipped: [], error: "Pick a start time." };
  const start = fromLocalInput(input.start);
  if (start.getTime() < Date.now() - 60_000) return { created: 0, skipped: [], error: "Start time is in the past." };
  if (input.caption.length > 2200) return { created: 0, skipped: [], error: "Captions can be at most 2,200 characters." };

  const [clips, accounts] = await Promise.all([
    db.clip.findMany({ where: { id: { in: input.clipIds } } }),
    db.account.findMany({ where: { id: { in: input.accountIds }, active: true }, orderBy: [{ groupName: "asc" }, { username: "asc" }] }),
  ]);
  const clipOrder = input.clipIds.map((id) => clips.find((c) => c.id === id)!).filter(Boolean);
  const stagger = Math.max(0, input.staggerMinutes) * 60_000;
  const clipGap = Math.max(0, input.clipGapHours) * 3600_000;

  // Build the plan
  const plan = accounts.flatMap((a, ai) =>
    clipOrder.map((c, ci) => ({ account: a, clip: c, at: new Date(start.getTime() + ai * stagger + ci * clipGap) })),
  );

  // Respect each account's posts-per-day cap
  const lastAt = plan.reduce((m, p) => (p.at > m ? p.at : m), start);
  const existing = await db.scheduledPost.findMany({
    where: {
      accountId: { in: accounts.map((a) => a.id) },
      status: { not: "CANCELLED" },
      scheduledAt: { gte: startOfDay(start), lt: new Date(startOfDay(lastAt).getTime() + 86400_000) },
    },
    select: { accountId: true, scheduledAt: true },
  });
  const counts = new Map<string, number>();
  for (const e of existing) {
    const k = `${e.accountId}|${dayKey(e.scheduledAt)}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  const toCreate: typeof plan = [];
  const skipped: string[] = [];
  for (const p of plan) {
    const k = `${p.account.id}|${dayKey(p.at)}`;
    const n = counts.get(k) ?? 0;
    if (n >= p.account.dailyCap) {
      skipped.push(`@${p.account.username} already has ${p.account.dailyCap} posts on ${dayKey(p.at)} ("${p.clip.title}")`);
      continue;
    }
    counts.set(k, n + 1);
    toCreate.push(p);
  }

  await db.scheduledPost.createMany({
    data: toCreate.map((p) => ({
      accountId: p.account.id,
      clipId: p.clip.id,
      caption: input.caption.trim() ? input.caption : p.clip.caption,
      shareToFeed: input.shareToFeed,
      scheduledAt: p.at,
      createdById: user.id,
    })),
  });
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/posts");
  return { created: toCreate.length, skipped };
}
