import "server-only";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomBytes } from "crypto";

// Clips must sit at a public URL so Instagram can download them when publishing.
// Production: any S3-compatible bucket (Cloudflare R2, AWS S3, Backblaze B2...).
// Development fallback: files saved on this server under ./uploads, served at /media/<key>.

export const s3Enabled = () =>
  !!(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY && process.env.S3_PUBLIC_BASE_URL);

let client: S3Client | null = null;
function s3() {
  client ??= new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
  });
  return client;
}

export function newKey(filename: string) {
  const ext = (filename.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
  const d = new Date().toISOString().slice(0, 10);
  return `clips/${d}/${randomBytes(9).toString("base64url")}.${ext}`;
}

export function publicUrlFor(key: string) {
  if (s3Enabled()) return `${process.env.S3_PUBLIC_BASE_URL!.replace(/\/$/, "")}/${key}`;
  return `${process.env.APP_URL}/media/${key}`;
}

export async function presignUpload(key: string, contentType: string) {
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: process.env.S3_BUCKET!, Key: key, ContentType: contentType }), {
    expiresIn: 3600,
  });
}
