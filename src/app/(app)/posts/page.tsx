import Link from "next/link";
import type { PostStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { PageHeader, StatusBadge, fmtNum } from "@/components/ui";
import { fmtDateTime } from "@/lib/time";
import { cancelPost, retryPost } from "./actions";

const STATUSES: PostStatus[] = ["SCHEDULED", "PROCESSING", "PUBLISHED", "FAILED", "CANCELLED"];
const PAGE = 100;
type SP = Promise<{ status?: string; group?: string; account?: string; page?: string }>;

export default async function PostsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ScheduledPostWhereInput = {
    ...(STATUSES.includes(sp.status as PostStatus) ? { status: sp.status as PostStatus } : {}),
    ...(sp.group ? { account: { groupName: sp.group } } : {}),
    ...(sp.account ? { accountId: sp.account } : {}),
  };
  const [posts, total, groups, accounts, sums] = await Promise.all([
    db.scheduledPost.findMany({
      where,
      include: { account: { select: { username: true, groupName: true } }, clip: { select: { title: true, format: true } }, createdBy: { select: { name: true } } },
      orderBy: { scheduledAt: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
    }),
    db.scheduledPost.count({ where }),
    db.account.groupBy({ by: ["groupName"], orderBy: { groupName: "asc" } }),
    db.account.findMany({ select: { id: true, username: true }, orderBy: { username: "asc" } }),
    db.scheduledPost.aggregate({ where: { ...where, status: "PUBLISHED" }, _sum: { views: true, likes: true, comments: true, shares: true, saves: true } }),
  ]);
  const pageLink = (p: number) => `?${new URLSearchParams({ ...(sp as Record<string, string>), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Posts" sub={`${total} posts · published totals: ${fmtNum(sums._sum.views)} views, ${fmtNum(sums._sum.likes)} likes, ${fmtNum(sums._sum.shares)} shares, ${fmtNum(sums._sum.saves)} saves`} />
      <form className="mb-4 flex flex-wrap gap-2">
        <select name="status" defaultValue={sp.status ?? ""} className="input max-w-[10rem]">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
        </select>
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
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-stone-200 bg-stone-50">
            <tr>
              <th className="th">When</th>
              <th className="th">Account</th>
              <th className="th">Clip</th>
              <th className="th">Status</th>
              <th className="th text-right">Views</th>
              <th className="th text-right">Likes</th>
              <th className="th text-right">Comments</th>
              <th className="th text-right">Shares</th>
              <th className="th">By</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {posts.map((p) => (
              <tr key={p.id}>
                <td className="td whitespace-nowrap">{fmtDateTime(p.publishedAt ?? p.scheduledAt)}</td>
                <td className="td">@{p.account.username}<div className="text-xs text-stone-500">{p.account.groupName}</div></td>
                <td className="td max-w-56">
                  <div className="truncate">{p.clip.title}</div>
                  {p.error && <div className="text-xs text-red-700">{p.error}</div>}
                </td>
                <td className="td"><StatusBadge status={p.status} /></td>
                <td className="td text-right tabular-nums">{fmtNum(p.views)}</td>
                <td className="td text-right tabular-nums">{fmtNum(p.likes)}</td>
                <td className="td text-right tabular-nums">{fmtNum(p.comments)}</td>
                <td className="td text-right tabular-nums">{fmtNum(p.shares)}</td>
                <td className="td text-xs text-stone-600">{p.createdBy.name}</td>
                <td className="td">
                  {p.permalink && <a href={p.permalink} target="_blank" className="btn-ghost">Open</a>}
                  {p.status === "SCHEDULED" && (
                    <form action={cancelPost}><input type="hidden" name="id" value={p.id} /><button className="btn-danger">Cancel</button></form>
                  )}
                  {p.status === "FAILED" && (
                    <form action={retryPost}><input type="hidden" name="id" value={p.id} /><button className="btn-ghost">Retry now</button></form>
                  )}
                </td>
              </tr>
            ))}
            {posts.length === 0 && <tr><td colSpan={10} className="td py-8 text-center text-stone-500">No posts match.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > PAGE && (
        <div className="mt-4 flex gap-2">
          {page > 1 && <Link href={pageLink(page - 1)} className="btn-ghost">← Newer</Link>}
          {page * PAGE < total && <Link href={pageLink(page + 1)} className="btn-ghost">Older →</Link>}
        </div>
      )}
    </>
  );
}
