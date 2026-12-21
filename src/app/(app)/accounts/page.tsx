import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Notice, PageHeader, fmtNum } from "@/components/ui";
import { fmtDateTime, startOfDay } from "@/lib/time";
import { isConfigured } from "@/lib/instagram";
import { removeAccount, setAccountActive, updateAccount } from "./actions";

type SP = Promise<{ q?: string; group?: string; mine?: string; connected?: string; error?: string }>;

export default async function AccountsPage({ searchParams }: { searchParams: SP }) {
  const user = await requireUser();
  const sp = await searchParams;
  const dayStart = startOfDay(new Date());
  const [accounts, groups, todayCounts] = await Promise.all([
    db.account.findMany({
      where: {
        ...(sp.q ? { username: { contains: sp.q, mode: "insensitive" as const } } : {}),
        ...(sp.group ? { groupName: sp.group } : {}),
        ...(sp.mine ? { assignments: { some: { userId: user.id } } } : {}),
      },
      include: { assignments: { include: { user: true } } },
      orderBy: [{ groupName: "asc" }, { username: "asc" }],
    }),
    db.account.groupBy({ by: ["groupName"], _count: true, orderBy: { groupName: "asc" } }),
    db.scheduledPost.groupBy({
      by: ["accountId"],
      where: { scheduledAt: { gte: dayStart, lt: new Date(dayStart.getTime() + 86400_000) }, status: { not: "CANCELLED" } },
      _count: true,
    }),
  ]);
  const today = new Map(todayCounts.map((c) => [c.accountId, c._count]));
  const igConfigured = isConfigured();

  return (
    <>
      <PageHeader title="Accounts" sub={`${accounts.length} shown · every manager can post to every account`}>
        {igConfigured ? (
          <a href="/api/instagram/connect" className="btn">Connect Instagram pages</a>
        ) : (
          <span className="text-sm text-amber-700">Add META_APP_ID, META_APP_SECRET and META_LOGIN_CONFIG_ID to connect pages</span>
        )}
      </PageHeader>

      {sp.connected && <Notice tone="ok">Connected {sp.connected}.</Notice>}
      {sp.error && <Notice tone="warn">{sp.error}</Notice>}
      <Notice>
        Click Connect, log in with Facebook, pick your Business Portfolio and tick the Instagram pages to share. You can connect
        all pages at once. To add more later, click Connect again. Every page must be a professional account in your
        portfolio, and its bio should say it&apos;s an official AlyyHash page.
      </Notice>

      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search username" className="input max-w-xs" />
        <select name="group" defaultValue={sp.group ?? ""} className="input max-w-xs">
          <option value="">All groups</option>
          {groups.map((g) => (
            <option key={g.groupName} value={g.groupName}>{g.groupName} ({g._count})</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="mine" value="1" defaultChecked={!!sp.mine} /> Only my pages
        </label>
        <button className="btn-ghost">Filter</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-stone-200 bg-stone-50">
            <tr>
              <th className="th">Account</th>
              <th className="th">Group · posts per day</th>
              <th className="th">Followers</th>
              <th className="th">Today</th>
              <th className="th">Managers</th>
              <th className="th">Connection</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {accounts.map((a) => {
              const branded = a.biography?.toLowerCase().includes("alyyhash");
              return (
                <tr key={a.id} className={a.active ? "" : "opacity-50"}>
                  <td className="td">
                    <div className="flex items-center gap-2">
                      {a.profilePicture ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.profilePicture} alt="" className="h-8 w-8 rounded-full" />
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-stone-200" />
                      )}
                      <div>
                        <a href={`https://instagram.com/${a.username}`} target="_blank" className="font-medium hover:underline">@{a.username}</a>
                        {!branded && <div className="text-xs text-amber-700">Bio doesn&apos;t mention AlyyHash</div>}
                        {a.lastError && <div className="text-xs text-red-700">{a.lastError}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="td">
                    <form action={updateAccount} className="flex gap-1">
                      <input type="hidden" name="id" value={a.id} />
                      <input name="groupName" defaultValue={a.groupName} className="input w-40 py-1" />
                      <input name="dailyCap" type="number" min={1} max={25} defaultValue={a.dailyCap} className="input w-16 py-1" title="Max posts per day" />
                      <button className="btn-ghost">Save</button>
                    </form>
                  </td>
                  <td className="td tabular-nums">{fmtNum(a.followers)}</td>
                  <td className="td tabular-nums">{today.get(a.id) ?? 0} / {a.dailyCap}</td>
                  <td className="td text-xs text-stone-600">{a.assignments.map((x) => x.user.name).join(", ") || "–"}</td>
                  <td className="td text-xs text-stone-600">{a.tokenExpiresAt ? `until ${fmtDateTime(a.tokenExpiresAt)}` : "OK"}</td>
                  <td className="td">
                    <div className="flex gap-1">
                      <form action={setAccountActive}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="active" value={String(!a.active)} />
                        <button className="btn-ghost">{a.active ? "Pause" : "Resume"}</button>
                      </form>
                      {user.role === "ADMIN" && (
                        <form action={removeAccount}>
                          <input type="hidden" name="id" value={a.id} />
                          <button className="btn-danger">Remove</button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {accounts.length === 0 && (
              <tr><td className="td py-8 text-center text-stone-500" colSpan={7}>No accounts connected yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
