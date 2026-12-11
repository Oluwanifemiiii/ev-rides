import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin-auth";
import { AdminNav } from "./admin-nav";
import { signOut } from "../login/actions";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · EV Rides admin" },
  robots: { index: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-screen flex-col bg-cream lg:flex-row">
      <Suspense fallback={<aside className="hidden w-60 shrink-0 bg-ink lg:block" />}>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <Suspense fallback={<div className="card h-64 animate-pulse" aria-busy="true" />}>{children}</Suspense>
      </main>
    </div>
  );
}

async function Sidebar() {
  const admin = await requireAdmin();
  return (
    <aside className="flex shrink-0 flex-col bg-ink text-white print:hidden lg:sticky lg:top-0 lg:h-screen lg:w-60">
      <div className="flex items-center justify-between px-5 py-4 lg:block lg:py-6">
        <p className="font-display text-lg font-bold">EV Rides</p>
        <p className="text-[11px] tracking-[0.16em] text-sky uppercase">Operations</p>
      </div>
      <AdminNav isOwner={admin.role === "owner"} />
      <div className="mt-auto hidden border-t border-white/10 px-5 py-4 text-sm lg:block">
        <p className="truncate font-semibold">{admin.name}</p>
        <p className="truncate text-xs text-white/60">{admin.email}</p>
        <form action={signOut}>
          <button className="mt-3 text-xs font-semibold text-sky hover:underline">Sign out</button>
        </form>
      </div>
    </aside>
  );
}
