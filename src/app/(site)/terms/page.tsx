import type { Metadata } from "next";
import { Pending, ProsePage } from "@/components/prose-page";

export const metadata: Metadata = { title: "Passenger terms" };

const sections = [
  "Reporting time and boarding",
  "Luggage allowance",
  "Children and infants",
  "Cancellations and refunds",
  "Rescheduling and no-shows",
  "Delays and charging stops",
  "Accessible travel",
];

export default function TermsPage() {
  return (
    <ProsePage
      eyebrow="Passenger terms"
      title="Passenger terms of carriage"
      intro="These terms apply to every seat booked on EV Rides, operated by EV Mass Transit Solutions Limited."
    >
      <Pending>
        Draft placeholder. The operator must supply approved wording for each section below before the site takes live bookings.
      </Pending>
      {sections.map((s) => (
        <section key={s}>
          <h2>{s}</h2>
          <p className="text-muted">To be confirmed by the operator.</p>
        </section>
      ))}
    </ProsePage>
  );
}
