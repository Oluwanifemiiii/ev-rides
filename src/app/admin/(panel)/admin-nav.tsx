"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/admin", label: "Dashboard", exact: true },
  { href: "/admin/trips", label: "Trips & manifests" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/refunds", label: "Refunds" },
  { href: "/admin/enquiries", label: "Group enquiries" },
  { href: "/admin/settings", label: "Routes & fares" },
];

export function AdminNav({ isOwner }: { isOwner: boolean }) {
  const path = usePathname();
  const all = isOwner ? [...items, { href: "/admin/staff", label: "Staff" }] : items;

  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0">
      {all.map((item) => {
        const active = item.exact ? path === item.href : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap ${active ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
