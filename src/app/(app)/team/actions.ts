"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { hashPassword, requireAdmin } from "@/lib/auth";

export async function addMember(_: unknown, formData: FormData) {
  await requireAdmin();
  const email = String(formData.get("email") || "").toLowerCase().trim();
  const name = String(formData.get("name") || "").trim();
  const password = String(formData.get("password") || "");
  const role = formData.get("role") === "ADMIN" ? "ADMIN" : "MANAGER";
  if (!email || !name) return { error: "Name and email are required." };
  if (password.length < 10) return { error: "Password must be at least 10 characters." };
  if (await db.user.findUnique({ where: { email } })) return { error: "That email is already on the team." };
  await db.user.create({ data: { email, name, role, passwordHash: await hashPassword(password) } });
  revalidatePath("/team");
  return { ok: `Added ${name}. Send them the email and password privately.` };
}

export async function resetPassword(formData: FormData) {
  await requireAdmin();
  const password = String(formData.get("password") || "");
  if (password.length < 10) return;
  const id = String(formData.get("id"));
  await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  await db.session.deleteMany({ where: { userId: id } });
  revalidatePath("/team");
}

export async function setMemberActive(formData: FormData) {
  const me = await requireAdmin();
  const id = String(formData.get("id"));
  if (id === me.id) return;
  const active = formData.get("active") === "true";
  await db.user.update({ where: { id }, data: { active } });
  if (!active) await db.session.deleteMany({ where: { userId: id } });
  revalidatePath("/team");
}

export async function setAssignments(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId"));
  const accountIds = formData.getAll("accountIds").map(String);
  await db.$transaction([
    db.assignment.deleteMany({ where: { userId } }),
    db.assignment.createMany({ data: accountIds.map((accountId) => ({ userId, accountId })) }),
  ]);
  revalidatePath("/team");
}
