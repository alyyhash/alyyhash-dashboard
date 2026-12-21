"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClip } from "./actions";

export function Uploader({ formats }: { formats: string[] }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState("");
  const [caption, setCaption] = useState("");
  const [progress, setProgress] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function put(url: string, file: File, onPct: (p: number) => void) {
    return new Promise<void>((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("PUT", url);
      x.setRequestHeader("Content-Type", file.type);
      x.upload.onprogress = (e) => e.lengthComputable && onPct(Math.round((e.loaded / e.total) * 100));
      x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status})`)));
      x.onerror = () => reject(new Error("Upload failed"));
      x.send(file);
    });
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const log = files.map((f) => `${f.name}: waiting`);
    setProgress([...log]);
    for (const [i, file] of files.entries()) {
      try {
        const r = await fetch("/api/uploads/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: file.name, contentType: file.type, size: file.size }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        await put(j.uploadUrl, file, (p) => {
          log[i] = `${file.name}: ${p}%`;
          setProgress([...log]);
        });
        await createClip({ title: file.name.replace(/\.[^.]+$/, ""), format, caption, key: j.key, size: file.size });
        log[i] = `${file.name}: done`;
      } catch (err) {
        log[i] = `${file.name}: ${err instanceof Error ? err.message : "failed"}`;
      }
      setProgress([...log]);
    }
    setBusy(false);
    setFiles([]);
    router.refresh();
  }

  return (
    <form onSubmit={upload} className="card mb-6 grid gap-4 md:grid-cols-3">
      <div>
        <label className="label">Videos (MP4 or MOV, 9:16, up to 300 MB)</label>
        <input type="file" multiple accept="video/mp4,video/quicktime" onChange={(e) => setFiles([...(e.target.files ?? [])])} className="text-sm" />
      </div>
      <div>
        <label className="label">Editing format</label>
        <input list="formats" value={format} onChange={(e) => setFormat(e.target.value)} placeholder="e.g. Format 3 - Bold captions" className="input" />
        <datalist id="formats">{formats.map((f) => <option key={f} value={f} />)}</datalist>
      </div>
      <div>
        <label className="label">Default caption</label>
        <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={2} className="input" placeholder="Caption and hashtags" />
      </div>
      <div className="md:col-span-3 flex items-center gap-4">
        <button className="btn" disabled={busy || files.length === 0}>{busy ? "Uploading…" : `Upload ${files.length || ""} clip${files.length === 1 ? "" : "s"}`}</button>
        <ul className="text-xs text-stone-600">{progress.map((p, i) => <li key={i}>{p}</li>)}</ul>
      </div>
    </form>
  );
}
