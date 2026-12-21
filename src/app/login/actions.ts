"use server";
import { redirect } from "next/navigation";
import { createSession, destroySession, verifyLogin } from "@/lib/auth";

// Simple in-memory throttle against password guessing (per email, per server process).
const attempts = new Map<string, { n: number; until: number }>();

export async function login(_: unknown, formData: FormData) {
  const email = String(formData.get("email") || "").toLowerCase().trim();
  const password = String(formData.get("password") || "");
  const a = attempts.get(email);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: "Too many tries. Wait 15 minutes and try again." };
  const user = await verifyLogin(email, password);
  if (!user) {
    const n = (a && a.until > Date.now() ? a.n : 0) + 1;
    attempts.set(email, { n, until: Date.now() + 15 * 60_000 });
    return { error: "Wrong email or password." };
  }
  attempts.delete(email);
  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
