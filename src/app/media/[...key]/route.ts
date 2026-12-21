import { NextRequest } from "next/server";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import { localPath } from "@/lib/local-files";

// Serves locally stored clips publicly so Instagram can fetch them (dev fallback only).
export async function GET(_: NextRequest, { params }: { params: Promise<{ key: string[] }> }) {
  const file = localPath((await params).key.join("/"));
  if (!file) return new Response("Not found", { status: 404 });
  try {
    const s = await stat(file);
    const type = file.endsWith(".mov") ? "video/quicktime" : "video/mp4";
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
      headers: { "Content-Type": type, "Content-Length": String(s.size) },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
