"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requestAdminCode, signOutAdmin, verifyAdminCode } from "@/lib/admin-auth";

export async function sendCode(email: string): Promise<{ ok: boolean; message?: string }> {
  if (!z.string().email().safeParse(email.trim()).success) return { ok: false, message: "Enter a valid email address." };
  try {
    await requestAdminCode(email);
  } catch (e) {
    console.error("Admin code send failed", e);
    return { ok: false, message: "We couldn’t send a code just now. Please try again." };
  }
  return { ok: true };
}

export async function checkCode(email: string, code: string): Promise<{ message: string }> {
  const ok = await verifyAdminCode(email, code.trim());
  if (!ok) return { message: "That code is incorrect or has expired." };
  redirect("/admin");
}

export async function signOut() {
  await signOutAdmin();
  redirect("/admin/login");
}
