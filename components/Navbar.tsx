"use client";

import {
  Activity,
  BookOpenText,
  CalendarDays,
  MessageSquareText,
  TicketCheck,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ROLE_LABELS } from "@/lib/constants";

type Role = "STUDENT" | "OPERATOR" | "REVIEWER" | "ADMIN";

interface NavbarProps {
  role: Role;
  pseudonymToken: string | null;
}

const navigationByRole: Record<
  Role,
  Array<{ label: string; href: string; icon: typeof CalendarDays }>
> = {
  STUDENT: [
    { label: "Activity Calendar", href: "/student", icon: CalendarDays },
    {
      label: "Registration & Attendance",
      href: "/student/registrations",
      icon: TicketCheck,
    },
    {
      label: "Resources & Help Contacts",
      href: "/student/resources",
      icon: BookOpenText,
    },
    { label: "Feedback", href: "/student/feedback", icon: MessageSquareText },
  ],
  OPERATOR: [
    { label: "Operations", href: "/operator", icon: LayoutDashboard },
  ],
  REVIEWER: [
    {
      label: "Aggregate Dashboard",
      href: "/reviewer",
      icon: LayoutDashboard,
    },
  ],
  ADMIN: [
    {
      label: "Admin Gateway",
      href: "/admin",
      icon: ShieldCheck,
    },
  ],
};

export default function Navbar({ role, pseudonymToken }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setSigningOut(true);
    setError("");

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        throw new Error("Sign out failed. Please try again.");
      }

      router.replace("/login");
      router.refresh();
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? signOutError.message
          : "Sign out failed. Please try again.",
      );
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-[#fbfcf8]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center justify-between gap-5">
          <Link href="/" className="flex items-center gap-3" aria-label="Wellbeing 360 home">
            <span className="grid size-10 place-items-center rounded-2xl bg-emerald-800 text-white shadow-sm">
              <Activity aria-hidden="true" size={21} />
            </span>
            <span>
              <span className="block text-base font-bold tracking-tight text-slate-950">
                Wellbeing 360
              </span>
              <span className="block text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
                Campus wellness
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2 lg:hidden">
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
              {ROLE_LABELS[role]}
            </span>
            {pseudonymToken && (
              <span className="font-mono text-xs font-semibold text-slate-500">
                {pseudonymToken}
              </span>
            )}
          </div>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex flex-wrap items-center gap-1"
        >
          {navigationByRole[role].map(({ label, href, icon: Icon }) => {
            const active =
              pathname === href ||
              (href !== "/student" && pathname.startsWith(`${href}/`));

            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-100 text-emerald-950"
                    : "text-slate-600 hover:bg-white hover:text-slate-950"
                }`}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </Link>
            );
          })}

          <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 lg:flex">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">
              <ShieldCheck size={14} aria-hidden="true" />
              {ROLE_LABELS[role]}
            </span>
            {pseudonymToken && (
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-600">
                {pseudonymToken}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:cursor-wait disabled:opacity-60"
          >
            <LogOut size={16} aria-hidden="true" />
            {signingOut ? "Signing out…" : "Sign Out"}
          </button>
        </nav>
        {error && (
          <p role="alert" className="text-sm font-medium text-rose-700 lg:absolute lg:right-8 lg:top-16">
            {error}
          </p>
        )}
      </div>
    </header>
  );
}
