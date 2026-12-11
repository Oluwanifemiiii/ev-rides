import { z } from "zod";

/** Accepts 080…, +23480…, 23480… with spaces/dashes; normalises to +234… */
export const ngPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => /^(\+?234|0)[789][01]\d{8}$/.test(v), "Enter a valid Nigerian mobile number")
  .transform((v) => (v.startsWith("0") ? `+234${v.slice(1)}` : v.startsWith("234") ? `+${v}` : v));

export const passengerSchema = z.object({
  seat: z.string().min(1),
  name: z.string().trim().min(2, "Enter the passenger’s full name").max(80),
  emergencyPhone: ngPhone,
});

export const checkoutSchema = z
  .object({
    tripId: z.string().uuid(),
    from: z.string().min(1),
    to: z.string().min(1),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    phone: ngPhone,
    passengers: z.array(passengerSchema).min(1).max(4),
    acceptTerms: z.literal(true, { message: "Please accept the passenger terms" }),
  })
  .refine((v) => new Set(v.passengers.map((p) => p.seat)).size === v.passengers.length, {
    message: "Each passenger needs a different seat",
    path: ["passengers"],
  })
  .refine((v) => !v.phone || v.passengers.every((p) => !p.emergencyPhone || p.emergencyPhone !== v.phone), {
    message: "Emergency contacts should be someone other than the booking contact",
    path: ["passengers"],
  });

export type CheckoutInput = z.input<typeof checkoutSchema>;
