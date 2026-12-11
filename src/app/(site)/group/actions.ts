"use server";

import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ngPhone } from "@/lib/checkout-schema";
import { sendEmail } from "@/lib/email";
import { env } from "@/lib/env";

const enquirySchema = z.object({
  contactName: z.string().trim().min(2, "Enter your name").max(80),
  organisation: z.string().trim().max(120).optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  phone: ngPhone,
  from: z.string().min(1, "Choose a city"),
  to: z.string().min(1, "Choose a city"),
  travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a travel date"),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  passengers: z.coerce.number().int().min(5, "Group bookings start at 5 people").max(500),
  tripPurpose: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export type EnquiryState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors: Record<string, string[] | undefined>; values: Record<string, string> }
  | { status: "sent"; reference: string; email: string };

const newReference = () => `GRP-${randomBytes(3).toString("hex").toUpperCase()}`;

export async function submitEnquiry(_prev: EnquiryState, form: FormData): Promise<EnquiryState> {
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: "Please check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors, values: raw };
  }
  const v = parsed.data;

  const [fromCity] = await db.select({ id: schema.cities.id, name: schema.cities.name }).from(schema.cities).where(eq(schema.cities.slug, v.from));
  const [toCity] = await db.select({ id: schema.cities.id, name: schema.cities.name }).from(schema.cities).where(eq(schema.cities.slug, v.to));

  const reference = newReference();
  await db.insert(schema.groupEnquiries).values({
    reference,
    contactName: v.contactName,
    organisation: v.organisation || null,
    email: v.email,
    phone: v.phone,
    fromCityId: fromCity?.id,
    toCityId: toCity?.id,
    travelDate: v.travelDate,
    returnDate: v.returnDate || null,
    passengers: v.passengers,
    tripPurpose: v.tripPurpose || null,
    notes: v.notes || null,
  });

  // Emails are best-effort: the enquiry is already saved and visible in admin.
  const { RESEND_API_KEY, OPERATIONS_EMAIL } = env();
  if (RESEND_API_KEY) {
    const summary = [
      `Reference: ${reference}`,
      `Name: ${v.contactName}${v.organisation ? ` (${v.organisation})` : ""}`,
      `Contact: ${v.email} · ${v.phone}`,
      `Route: ${fromCity?.name ?? v.from} → ${toCity?.name ?? v.to}`,
      `Dates: ${v.travelDate}${v.returnDate ? ` – return ${v.returnDate}` : ""}`,
      `Passengers: ${v.passengers}`,
      v.tripPurpose ? `Purpose: ${v.tripPurpose}` : "",
      v.notes ? `\nNotes:\n${v.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const results = await Promise.allSettled([
      sendEmail({
        to: v.email,
        subject: `We’ve received your group journey request (${reference})`,
        text: `Hi ${v.contactName},\n\nThanks for your enquiry. Our team will contact you with availability and a quote.\n\n${summary}\n\n— EV Rides`,
        idempotencyKey: `enquiry-ack:${reference}`,
      }),
      OPERATIONS_EMAIL
        ? sendEmail({
            to: OPERATIONS_EMAIL,
            replyTo: v.email,
            subject: `New group enquiry ${reference}: ${v.passengers} pax, ${v.travelDate}`,
            text: summary,
            idempotencyKey: `enquiry-ops:${reference}`,
          })
        : Promise.resolve(),
    ]);
    for (const r of results) if (r.status === "rejected") console.error("Enquiry email failed", reference, r.reason);
  }

  return { status: "sent", reference, email: v.email };
}
