"use client";
import { useMemo, useState, useTransition } from "react";
import { createSchedule, type ScheduleResult } from "./actions";

type Clip = { id: string; title: string; format: string; caption: string };
type Account = { id: string; username: string; groupName: string; mine: boolean };

export function ScheduleForm({ clips, accounts, initialClip, defaultStart }: { clips: Clip[]; accounts: Account[]; initialClip?: string; defaultStart: string }) {
  const [clipIds, setClipIds] = useState<string[]>(initialClip ? [initialClip] : []);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const [start, setStart] = useState(defaultStart);
  const [stagger, setStagger] = useState(2);
  const [clipGap, setClipGap] = useState(4);
  const [caption, setCaption] = useState("");
  const [shareToFeed, setShareToFeed] = useState(true);
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => {
    const m = new Map<string, Account[]>();
    for (const a of accounts) {
      if (filter && !a.username.toLowerCase().includes(filter.toLowerCase())) continue;
      m.set(a.groupName, [...(m.get(a.groupName) ?? []), a]);
    }
    return [...m.entries()];
  }, [accounts, filter]);

  const toggle = (ids: string[], on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
      return n;
    });

  const total = clipIds.length * selected.size;
  const spanMin = (selected.size - 1) * stagger + (clipIds.length - 1) * clipGap * 60;

  function submit() {
    setResult(null);
    startTransition(async () => {
      const r = await createSchedule({ clipIds, accountIds: [...selected], start, staggerMinutes: stagger, clipGapHours: clipGap, caption, shareToFeed });
      setResult(r);
      if (r.created) setSelected(new Set());
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section className="card space-y-4">
        <h2 className="font-semibold">1. Clips</h2>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {clips.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-stone-50">
              <input type="checkbox" checked={clipIds.includes(c.id)} onChange={(e) => setClipIds((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id)))} />
              <span className="font-medium">{c.title}</span>
              {c.format && <span className="text-xs text-stone-500">{c.format}</span>}
            </label>
          ))}
          {clips.length === 0 && <p className="text-sm text-stone-500">Upload clips in the clip library first.</p>}
        </div>

        <h2 className="pt-2 font-semibold">3. Timing</h2>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">First post (Pakistan time)</label>
            <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Minutes between accounts</label>
            <input type="number" min={0} value={stagger} onChange={(e) => setStagger(Number(e.target.value))} className="input" />
          </div>
          <div>
            <label className="label">Hours between clips</label>
            <input type="number" min={0} step={0.5} value={clipGap} onChange={(e) => setClipGap(Number(e.target.value))} className="input" />
          </div>
        </div>
        <div>
          <label className="label">Caption (leave blank to use each clip&apos;s own caption)</label>
          <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={3} className="input" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={shareToFeed} onChange={(e) => setShareToFeed(e.target.checked)} /> Also show the Reel on the profile grid
        </label>
        <div className="rounded-lg bg-stone-50 p-3 text-sm">
          <b>{total}</b> post{total === 1 ? "" : "s"} · {clipIds.length} clip{clipIds.length === 1 ? "" : "s"} × {selected.size} account{selected.size === 1 ? "" : "s"}
          {total > 1 && <> · spread over {Math.floor(spanMin / 60)}h {spanMin % 60}m</>}
        </div>
        <button onClick={submit} disabled={pending || total === 0} className="btn w-full">{pending ? "Scheduling…" : `Schedule ${total} post${total === 1 ? "" : "s"}`}</button>
        {result?.error && <p className="text-sm text-red-700">{result.error}</p>}
        {result && !result.error && (
          <div className="text-sm">
            <p className="text-emerald-700">Scheduled {result.created} post{result.created === 1 ? "" : "s"}.</p>
            {result.skipped.length > 0 && (
              <details className="mt-1 text-amber-800">
                <summary>{result.skipped.length} skipped because the account hit its daily limit</summary>
                <ul className="mt-1 list-disc pl-5 text-xs">{result.skipped.map((s, i) => <li key={i}>{s}</li>)}</ul>
              </details>
            )}
          </div>
        )}
      </section>

      <section className="card">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-semibold">2. Accounts <span className="text-sm font-normal text-stone-500">({selected.size} selected)</span></h2>
          <div className="flex gap-1">
            <button className="btn-ghost" onClick={() => toggle(accounts.filter((a) => a.mine).map((a) => a.id), true)}>My pages</button>
            <button className="btn-ghost" onClick={() => toggle(accounts.map((a) => a.id), true)}>All</button>
            <button className="btn-ghost" onClick={() => setSelected(new Set())}>None</button>
          </div>
        </div>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search accounts" className="input mb-3" />
        <div className="max-h-[32rem] space-y-4 overflow-y-auto">
          {groups.map(([g, list]) => {
            const allOn = list.every((a) => selected.has(a.id));
            return (
              <div key={g}>
                <label className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <input type="checkbox" checked={allOn} onChange={(e) => toggle(list.map((a) => a.id), e.target.checked)} /> {g} ({list.length})
                </label>
                <div className="grid grid-cols-2 gap-1 pl-5">
                  {list.map((a) => (
                    <label key={a.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={selected.has(a.id)} onChange={(e) => toggle([a.id], e.target.checked)} />
                      @{a.username}
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
