import Link from "next/link";
import { db } from "@/lib/db";
import { StatusBadge, PageHeader } from "@/components/ui";
import { dayKey, fmtDay, fmtTime, fromLocalInput, startOfDay } from "@/lib/time";

type SP = Promise<{ week?: string; group?: string; account?: string }>;

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const weekStart = sp.week ? fromLocalInput(`${sp.week}T00:00`) : startOfDay(new Date());
  const days = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * 86400_000));
  const end = new Date(weekStart.getTime() + 7 * 86400_000);
  const [posts, groups, accounts] = await Promise.all([
    db.scheduledPost.findMany({
      where: {
        scheduledAt: { gte: weekStart, lt: end },
        status: { not: "CANCELLED" },
        ...(sp.group ? { account: { groupName: sp.group } } : {}),
        ...(sp.account ? { accountId: sp.account } : {}),
      },
      include: { account: { select: { username: true } }, clip: { select: { title: true } } },
      orderBy: { scheduledAt: "asc" },
    }),
    db.account.groupBy({ by: ["groupName"], orderBy: { groupName: "asc" } }),
    db.account.findMany({ select: { id: true, username: true }, orderBy: { username: "asc" } }),
  ]);
  const byDay = new Map<string, typeof posts>();
  for (const p of posts) {
    const k = dayKey(p.scheduledAt);
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }
  const qs = (week: Date) => {
    const u = new URLSearchParams({ week: dayKey(week) });
    if (sp.group) u.set("group", sp.group);
    if (sp.account) u.set("account", sp.account);
    return `?${u}`;
  };

  return (
    <>
      <PageHeader title="Calendar" sub={`${posts.length} posts this week`}>
        <div className="flex gap-2">
          <Link href={qs(new Date(weekStart.getTime() - 7 * 86400_000))} className="btn-ghost">← Previous</Link>
          <Link href="/calendar" className="btn-ghost">Today</Link>
          <Link href={qs(end)} className="btn-ghost">Next →</Link>
        </div>
      </PageHeader>
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="week" value={dayKey(weekStart)} />
        <select name="group" defaultValue={sp.group ?? ""} className="input max-w-xs">
          <option value="">All groups</option>
          {groups.map((g) => <option key={g.groupName}>{g.groupName}</option>)}
        </select>
        <select name="account" defaultValue={sp.account ?? ""} className="input max-w-xs">
          <option value="">All accounts</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>@{a.username}</option>)}
        </select>
        <button className="btn-ghost">Filter</button>
      </form>
      <div className="grid gap-3 md:grid-cols-7">
        {days.map((d) => {
          const list = byDay.get(dayKey(d)) ?? [];
          return (
            <div key={d.toISOString()} className="card min-h-40 p-3">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-sm font-semibold">{fmtDay(d)}</span>
                <span className="text-xs text-stone-500">{list.length}</span>
              </div>
              <ul className="max-h-[36rem] space-y-1.5 overflow-y-auto">
                {list.map((p) => (
                  <li key={p.id} className="rounded-md bg-stone-50 p-1.5 text-xs">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium tabular-nums">{fmtTime(p.scheduledAt)}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="truncate">@{p.account.username}</div>
                    <div className="truncate text-stone-500">{p.clip.title}</div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}
