"use client";

import { BrainCircuit, Database, LayoutDashboard, Lightbulb, Server, ShieldCheck, Tags } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const menu = [
  ["/", "Dashboard", LayoutDashboard],
  ["/sumber-data", "Sumber Data", Database],
  ["/kualitas-data", "Kualitas Data", ShieldCheck],
  ["/kategori", "Kategori Keluhan", Tags],
  ["/pemodelan", "Klasifikasi", BrainCircuit],
  ["/insight", "Insight", Lightbulb],
  ["/sistem", "Sistem", Server],
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {menu.map(([href, nama, Ikon]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className="flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm text-neutral-600 hover:bg-neutral-100 aria-[current=page]:bg-neutral-800 aria-[current=page]:text-white"
        >
          <Ikon className="size-4 shrink-0" />
          {nama}
        </Link>
      ))}
    </nav>
  );
}

export function Breadcrumb() {
  const path = usePathname();
  const nama = menu.find(([href]) => href === path)?.[1] ?? "Status";
  return (
    <p className="text-sm text-neutral-400">
      Halaman / <span className="text-neutral-800">{nama}</span>
    </p>
  );
}
