"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";

export async function updateAccount(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id"));
  const groupName = String(formData.get("groupName") || "").trim() || "Ungrouped";
  const dailyCap = Math.max(1, Math.min(25, Number(formData.get("dailyCap")) || 3));
  await db.account.update({ where: { id }, data: { groupName, dailyCap } });
  revalidatePath("/accounts");
}

export async function setAccountActive(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id"));
  const active = formData.get("active") === "true";
  await db.account.update({ where: { id }, data: { active } });
  revalidatePath("/accounts");
}

export async function removeAccount(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  await db.account.delete({ where: { id } });
  revalidatePath("/accounts");
}
