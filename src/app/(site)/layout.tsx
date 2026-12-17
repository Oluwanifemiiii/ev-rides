import type { Metadata } from "next";
import { DemoBanner } from "@/components/demo-banner";
import { isDemoMode } from "@/lib/env";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

/** Keep the demo out of search results. */
export function generateMetadata(): Metadata {
  return isDemoMode() ? { robots: { index: false, follow: false } } : {};
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <DemoBanner />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
