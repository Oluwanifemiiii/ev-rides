import type { Metadata } from "next";
import { getCities } from "@/lib/trips";
import { EnquiryForm } from "./enquiry-form";

export const metadata: Metadata = { title: "Group journeys" };

export default async function GroupPage() {
  const cities = await getCities();
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.8fr_1.4fr]">
      <div>
        <p className="eyebrow text-brand">Travel together</p>
        <h1 className="mt-4 text-[34px] leading-tight tracking-tight">Bring your people.</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          Schools, teams, churches and celebrations. Tell us your route, date and group size, and we’ll confirm vehicle
          capacity, charging stops and a price before you pay anything.
        </p>
      </div>
      <EnquiryForm cities={cities} />
    </div>
  );
}
