import type { Metadata } from "next";
import Link from "next/link";
import { Pending, ProsePage } from "@/components/prose-page";

export const metadata: Metadata = { title: "Help & travel information" };

const faqs: { q: string; a: React.ReactNode }[] = [
  {
    q: "Which routes do you run?",
    a: "Lagos – Ogbomoso – Ilorin, in both directions. You can book the full corridor or just one leg, for example Lagos to Ogbomoso.",
  },
  {
    q: "Can I choose my seat?",
    a: "Yes. After picking a departure you’ll see the seat map and can choose any available seat. Your seats are held for 10 minutes while you pay.",
  },
  {
    q: "How do I pay?",
    a: "Payments are handled securely by Paystack. You can pay by card, bank transfer or USSD. We never see or store your card details.",
  },
  {
    q: "Where’s my ticket?",
    a: (
      <>
        Your e-ticket is emailed as soon as payment is confirmed. The link in that email opens your ticket any time. Can’t find
        it? Check your spam folder, or contact us with your booking reference and we’ll send it again.
      </>
    ),
  },
  {
    q: "Can I cancel?",
    a: "Contact us with your booking reference. Our team reviews every request and, where the passenger terms allow, refunds the original payment method via Paystack.",
  },
  {
    q: "Are you planning a group trip?",
    a: (
      <>
        Use our <Link href="/group" className="font-semibold text-brand underline">group journey form</Link> and we’ll come back to you with a quote.
      </>
    ),
  },
];

export default function HelpPage() {
  return (
    <ProsePage eyebrow="Help" title="A little help for your journey.">
      {faqs.map((f) => (
        <section key={f.q}>
          <h2>{f.q}</h2>
          <p>{f.a}</p>
        </section>
      ))}
      <section>
        <h2>Contact us</h2>
        <Pending>Operator to supply: support phone, WhatsApp and email, plus opening hours.</Pending>
      </section>
    </ProsePage>
  );
}
