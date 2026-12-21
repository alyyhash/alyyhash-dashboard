import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AddMember } from "./add-member";
import { resetPassword, setAssignments, setMemberActive } from "./actions";

export default async function TeamPage() {
  const me = await requireAdmin();
  const [users, accounts, postCounts] = await Promise.all([
    db.user.findMany({ include: { assignments: true }, orderBy: [{ role: "asc" }, { name: "asc" }] }),
    db.account.findMany({ select: { id: true, username: true, groupName: true }, orderBy: [{ groupName: "asc" }, { username: "asc" }] }),
    db.scheduledPost.groupBy({ by: ["createdById"], _count: true, where: { createdAt: { gte: new Date(Date.now() - 7 * 86400_000) } } }),
  ]);
  const counts = new Map(postCounts.map((c) => [c.createdById, c._count]));
  return (
    <>
      <PageHeader title="Team" sub="Managers can see and post to every account. Assigned pages are only a shortcut for them." />
      <AddMember />
      <div className="space-y-3">
        {users.map((u) => (
          <details key={u.id} className={`card ${u.active ? "" : "opacity-60"}`}>
            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-medium">{u.name}</span> <span className="text-sm text-stone-500">{u.email} · {u.role === "ADMIN" ? "Admin" : "Manager"}{u.active ? "" : " · disabled"}</span>
              </span>
              <span className="text-sm text-stone-500">{u.assignments.length} assigned pages · {counts.get(u.id) ?? 0} posts scheduled this week</span>
            </summary>
            <div className="mt-4 grid gap-6 md:grid-cols-[2fr_1fr]">
              <form action={setAssignments}>
                <input type="hidden" name="userId" value={u.id} />
                <div className="label">Assigned pages</div>
                <div className="grid max-h-60 grid-cols-2 gap-1 overflow-y-auto rounded-lg border border-stone-200 p-2 text-sm md:grid-cols-3">
                  {accounts.map((a) => (
                    <label key={a.id} className="flex items-center gap-2">
                      <input type="checkbox" name="accountIds" value={a.id} defaultChecked={u.assignments.some((x) => x.accountId === a.id)} />
                      @{a.username}
                    </label>
                  ))}
                  {accounts.length === 0 && <span className="text-stone-500">No accounts connected yet.</span>}
                </div>
                <button className="btn-ghost mt-2">Save assignments</button>
              </form>
              <div className="space-y-3">
                <form action={resetPassword} className="flex gap-2">
                  <input type="hidden" name="id" value={u.id} />
                  <input name="password" placeholder="New password" minLength={10} required className="input" />
                  <button className="btn-ghost">Reset</button>
                </form>
                {u.id !== me.id && (
                  <form action={setMemberActive}>
                    <input type="hidden" name="id" value={u.id} />
                    <input type="hidden" name="active" value={String(!u.active)} />
                    <button className={u.active ? "btn-danger" : "btn-ghost"}>{u.active ? "Disable login" : "Enable login"}</button>
                  </form>
                )}
              </div>
            </div>
          </details>
        ))}
      </div>
    </>
  );
}
