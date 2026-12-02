"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { INDUSTRIES } from "@/lib/catalog";
import { emailField, errorCode, optionalText, requiredText } from "@/lib/validation";

/**
 * Public contact enquiry. Stored in the platform queue (not a tenant) and
 * triaged by the AlphaTech Super Admin — no email provider is required.
 */
export async function submitInquiry(formData: FormData) {
  let name: string;
  let email: string;
  let message: string;
  try {
    name = requiredText(formData, "name", { code: "missing", label: "Name", max: 120 });
    email = emailField(formData, "email", { code: "email" });
    message = requiredText(formData, "message", { code: "short", label: "Message", min: 10, max: 4000 });
  } catch (error) {
    redirect(`/contact?error=${errorCode(error, "missing")}`);
  }

  const industry = String(formData.get("industry") ?? "").trim();
  const validIndustry = INDUSTRIES.some((i) => i.slug === industry) ? industry : null;

  await prisma.contactInquiry.create({
    data: {
      name,
      email,
      phone: optionalText(formData, "phone", { max: 40 }),
      company: optionalText(formData, "company", { max: 120 }),
      industry: validIndustry,
      message,
    },
  });

  redirect("/contact?sent=1");
}
