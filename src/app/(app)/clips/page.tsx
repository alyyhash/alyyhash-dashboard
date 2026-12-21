import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/time";
import { Uploader } from "./uploader";
import { archiveClip, updateClip } from "./actions";

type SP = Promise<{ q?: string; format?: string; archived?: string }>;

export default async function ClipsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const [clips, formats] = await Promise.all([
    db.clip.findMany({
      where: {
        archived: !!sp.archived,
        ...(sp.q ? { title: { contains: sp.q, mode: "insensitive" as const } } : {}),
        ...(sp.format ? { format: sp.format } : {}),
      },
      include: { uploadedBy: true, _count: { select: { posts: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.clip.groupBy({ by: ["format"], _count: true, orderBy: { format: "asc" } }),
  ]);
  const formatNames = formats.map((f) => f.format).filter(Boolean);

  return (
    <>
      <PageHeader title="Clip library" sub="Shared by the whole team. Upload once, post to any account." />
      <Uploader formats={formatNames} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Search clips" className="input max-w-xs" />
        <select name="format" defaultValue={sp.format ?? ""} className="input max-w-xs">
          <option value="">All formats</option>
          {formatNames.map((f) => <option key={f}>{f}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="archived" value="1" defaultChecked={!!sp.archived} /> Archived</label>
        <button className="btn-ghost">Filter</button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {clips.map((c) => (
          <div key={c.id} className="card p-3">
            <video src={c.publicUrl} controls preload="metadata" className="mb-3 aspect-[9/16] max-h-80 w-full rounded-lg bg-black object-contain" />
            <form action={updateClip} className="space-y-2">
              <input type="hidden" name="id" value={c.id} />
              <input name="title" defaultValue={c.title} className="input" />
              <input name="format" defaultValue={c.format} placeholder="Editing format" list="clip-formats" className="input" />
              <textarea name="caption" defaultValue={c.caption} rows={3} className="input" placeholder="Default caption" />
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>{c.uploadedBy.name} · {fmtDateTime(c.createdAt)} · used {c._count.posts}×</span>
                <button className="btn-ghost">Save</button>
              </div>
            </form>
            <div className="mt-2 flex gap-2">
              <Link href={`/schedule?clip=${c.id}`} className="btn flex-1">Schedule</Link>
              <form action={archiveClip}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="archived" value={String(!c.archived)} />
                <button className="btn-ghost">{c.archived ? "Restore" : "Archive"}</button>
              </form>
            </div>
          </div>
        ))}
        {clips.length === 0 && <p className="text-sm text-stone-500">No clips yet.</p>}
      </div>
      <datalist id="clip-formats">{formatNames.map((f) => <option key={f} value={f} />)}</datalist>
    </>
  );
}
