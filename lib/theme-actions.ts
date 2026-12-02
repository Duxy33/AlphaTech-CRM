"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

export async function toggleTheme(current: string) {
  const jar = await cookies();
  jar.set("at_theme", current === "light" ? "dark" : "light", {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/");
}

export async function goTo(path: string) {
  redirect(path);
}
