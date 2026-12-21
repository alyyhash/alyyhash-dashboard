import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { newKey, presignUpload, publicUrlFor, s3Enabled } from "@/lib/storage";

const MAX_BYTES = 300 * 1024 * 1024; // Instagram Reels limit

export async function POST(req: NextRequest) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { filename, contentType, size } = await req.json();
  if (!/^video\/(mp4|quicktime)$/.test(contentType)) return NextResponse.json({ error: "Upload an MP4 or MOV video." }, { status: 400 });
  if (size > MAX_BYTES) return NextResponse.json({ error: "Video is over 300 MB, Instagram's limit for Reels." }, { status: 400 });
  const key = newKey(String(filename));
  const uploadUrl = s3Enabled() ? await presignUpload(key, contentType) : `/api/uploads/local?key=${encodeURIComponent(key)}`;
  return NextResponse.json({ key, uploadUrl, publicUrl: publicUrlFor(key) });
}
