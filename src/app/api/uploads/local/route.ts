import { NextRequest, NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { getCurrentUser } from "@/lib/auth";
import { localPath } from "@/lib/local-files";

// Development fallback when no S3 bucket is configured.
export async function PUT(req: NextRequest) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const file = localPath(req.nextUrl.searchParams.get("key") || "");
  if (!file || !req.body) return NextResponse.json({ error: "Bad upload" }, { status: 400 });
  await mkdir(path.dirname(file), { recursive: true });
  await pipeline(Readable.fromWeb(req.body as never), createWriteStream(file));
  return NextResponse.json({ ok: true });
}
