"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export async function cancelPost(formData: FormData) {
  await requireUser();
  await db.scheduledPost.updateMany({ where: { id: String(formData.get("id")), status: "SCHEDULED" }, data: { status: "CANCELLED" } });
  revalidatePath("/posts");
}

export async function retryPost(formData: FormData) {
  await requireUser();
  await db.scheduledPost.updateMany({
    where: { id: String(formData.get("id")), status: "FAILED" },
    data: { status: "SCHEDULED", scheduledAt: new Date(), error: null, containerId: null, attempts: 0, lockedAt: null },
  });
  revalidatePath("/posts");
}
