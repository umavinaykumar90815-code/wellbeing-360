import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const authorization = await requireAdminRequest();
  if (!authorization.ok) return authorization.response;

  const logs = await prisma.adminAuditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      adminEmail: true,
      action: true,
      targetEmail: true,
      targetRole: true,
      details: true,
      createdAt: true,
    },
  });

  return NextResponse.json(logs, {
    headers: { "Cache-Control": "no-store" },
  });
}
