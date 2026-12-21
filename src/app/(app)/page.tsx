import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader, Stat, StatusBadge, fmtNum } from "@/components/ui";
import { fmtDateTime, startOfDay } from "@/lib/time";

export default async function Overview() {
  const now = new Date();
  const dayStart = startOfDay(now);
  const dayEnd = new Date(dayStart.getTime() + 86400_000);
  const weekAgo = new Date(now.getTime() - 7 * 86400_000);

  const [accounts, todayCounts, views7, upcoming, failures, attention] = await Promise.all([
    db.account.count({ where: { active: true } }),
    db.scheduledPost.groupBy({ by: ["status"], where: { scheduledAt: { gte: dayStart, lt: dayEnd } }, _count: true }),
    db.scheduledPost.aggregate({ where: { publishedAt: { gte: weekAgo } }, _sum: { views: true } }),
    db.scheduledPost.findMany({
      where: { status: { in: ["SCHEDULED", "PROCESSING"] } },
      orderBy: { scheduledAt: "asc" },
      take: 10,
      include: { account: true, clip: true },
    }),
    db.scheduledPost.findMany({
      where: { status: "FAILED", scheduledAt: { gte: weekAgo } },
      orderBy: { scheduledAt: "desc" },
      take: 8,
      include: { account: true },
    }),
    db.account.findMany({
      where: {
        active: true,
        OR: [
          { tokenExpiresAt: { lt: new Date(now.getTime() + 7 * 86400_000) } },
          { lastError: { not: null } },
          { NOT: { biography: { contains: "alyyhash", mode: "insensitive" } } },
          { biography: null },
        ],
      },
      take: 10,
    }),
  ]);
  const count = (s: string) => todayCounts.find((c) => c.status === s)?._count ?? 0;

  return (
    <>
      <PageHeader title="Overview" sub="Today across the whole network">
        <Link href="/schedule" className="btn">Schedule posts</Link>
      </PageHeader>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat label="Active accounts" value={accounts} />
        <Stat label="Waiting today" value={count("SCHEDULED") + count("PROCESSING")} />
        <Stat label="Posted today" value={count("PUBLISHED")} />
        <Stat label="Failed today" value={count("FAILED")} tone={count("FAILED") ? "red" : undefined} />
        <Stat label="Views, last 7 days" value={fmtNum(views7._sum.views ?? 0)} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Coming up next</h2>
          {upcoming.length === 0 ? (
            <p className="text-sm text-stone-500">Nothing scheduled yet.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {upcoming.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="truncate">
                    <span className="font-medium">@{p.account.username}</span> · {p.clip.title}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-stone-500">
                    {fmtDateTime(p.scheduledAt)} <StatusBadge status={p.status} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">Failed in the last 7 days</h2>
          {failures.length === 0 ? (
            <p className="text-sm text-stone-500">No failures.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {failures.map((p) => (
                <li key={p.id} className="py-2 text-sm">
                  <div className="flex justify-between">
                    <span className="font-medium">@{p.account.username}</span>
                    <span className="text-stone-500">{fmtDateTime(p.scheduledAt)}</span>
                  </div>
                  <div className="text-red-700">{p.error}</div>
                </li>
              ))}
            </ul>
          )}
          <Link href="/posts?status=FAILED" className="mt-3 inline-block text-sm underline">See all failed posts</Link>
        </section>

        <section className="card lg:col-span-2">
          <h2 className="mb-1 font-semibold">Accounts that need attention</h2>
          <p className="mb-3 text-sm text-stone-500">Connection expiring, an error (such as reconnect needed), or &quot;AlyyHash&quot; missing from the bio.</p>
          {attention.length === 0 ? (
            <p className="text-sm text-stone-500">All good.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {attention.map((a) => (
                <li key={a.id} className="flex justify-between gap-3 py-2 text-sm">
                  <span className="font-medium">@{a.username}</span>
                  <span className="text-right text-stone-600">
                    {a.lastError ??
                      (a.tokenExpiresAt && a.tokenExpiresAt < new Date(now.getTime() + 7 * 86400_000)
                        ? `Connection expires ${fmtDateTime(a.tokenExpiresAt)}. Reconnect it.`
                        : "Bio doesn't say it's an AlyyHash page")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
