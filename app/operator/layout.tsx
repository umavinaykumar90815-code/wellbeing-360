import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Role } from "@/app/generated/prisma/client";
import Navbar from "@/components/Navbar";
import { getCurrentUser } from "@/lib/auth";

export default async function OperatorLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const user = await getCurrentUser();

  if (!user || !user.active || user.role !== Role.OPERATOR) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-[#f7f8f3]">
      <Navbar role={user.role} pseudonymToken={user.pseudonymToken} />
      {children}
    </div>
  );
}
