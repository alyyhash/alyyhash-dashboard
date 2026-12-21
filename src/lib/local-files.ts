import "server-only";
import path from "path";

export const UPLOAD_DIR = path.resolve(process.env.LOCAL_UPLOAD_DIR || "uploads");
const KEY_RE = /^clips\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_-]+\.[a-z0-9]+$/;

export function localPath(key: string) {
  if (!KEY_RE.test(key)) return null;
  return path.join(UPLOAD_DIR, key);
}
