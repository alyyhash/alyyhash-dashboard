"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { publicUrlFor } from "@/lib/storage";

export async function createClip(input: { title: string; format: string; caption: string; key: string; size: number }) {
  const user = await requireUser();
  if (!/^clips\//.test(input.key)) throw new Error("Bad key");
  await db.clip.create({
    data: {
      title: input.title.trim() || "Untitled clip",
      format: input.format.trim(),
      caption: input.caption,
      storageKey: input.key,
      publicUrl: publicUrlFor(input.key),
      sizeBytes: input.size,
      uploadedById: user.id,
    },
  });
  revalidatePath("/clips");
}

export async function updateClip(formData: FormData) {
  await requireUser();
  await db.clip.update({
    where: { id: String(formData.get("id")) },
    data: {
      title: String(formData.get("title") || "").trim() || "Untitled clip",
      format: String(formData.get("format") || "").trim(),
      caption: String(formData.get("caption") || ""),
    },
  });
  revalidatePath("/clips");
}

export async function archiveClip(formData: FormData) {
  await requireUser();
  await db.clip.update({ where: { id: String(formData.get("id")) }, data: { archived: formData.get("archived") === "true" } });
  revalidatePath("/clips");
}
