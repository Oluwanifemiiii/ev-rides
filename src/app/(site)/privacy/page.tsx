import type { Metadata } from "next";
import { Pending, ProsePage } from "@/components/prose-page";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <ProsePage eyebrow="Privacy" title="How we look after your information">
      <Pending>
        Draft for review. The operator must approve a privacy notice that complies with the Nigeria Data Protection Act 2023,
        including the named data controller, contact details and retention periods.
      </Pending>
      <section>
        <h2>What we collect</h2>
        <p>
          When you book: the booking contact’s email and mobile number, each passenger’s name and seat, and an emergency
          contact number. When you send a group enquiry: the details you enter in the form.
        </p>
      </section>
      <section>
        <h2>Payments</h2>
        <p>
          Payments are processed by Paystack. We receive confirmation of payment and a transaction reference; we never
          receive or store your full card details.
        </p>
      </section>
      <section>
        <h2>Emails</h2>
        <p>We use Resend to send your e-tickets, and booking updates.</p>
      </section>
      <section>
        <h2>How we use it</h2>
        <p>
          To issue tickets, manage boarding and passenger lists, contact you about changes to your journey, handle
          cancellations and refunds, and reach your emergency contact if needed during travel.
        </p>
      </section>
      <section>
        <h2>Retention and your rights</h2>
        <p className="text-muted">Retention periods and how to exercise your rights: to be confirmed by the operator.</p>
      </section>
    </ProsePage>
  );
}
