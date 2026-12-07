import { NextResponse } from "next/server";
import { Role } from "@/app/generated/prisma/client";
import { requireAdminRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { accountStatusSchema } from "@/lib/validators";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authorization = await requireAdminRequest();
  if (!authorization.ok) return authorization.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = accountStatusSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { error: "Provide an active boolean value." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { id } = await context.params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { email: true, role: true },
  });
  if (!target) {
    return NextResponse.json(
      { error: "User not found." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }
  if (target.role === Role.ADMIN) {
    return NextResponse.json(
      { error: "The Admin account cannot be suspended or changed here." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { active: result.data.active } }),
      prisma.adminAuditLog.create({
        data: {
          adminEmail: authorization.user.email,
          action: result.data.active ? "ACCOUNT_REACTIVATED" : "ACCOUNT_SUSPENDED",
          targetEmail: target.email,
          targetRole: target.role,
          details: `Account ${result.data.active ? "reactivated" : "suspended"} by administrator.`,
        },
      }),
    ]);

    return NextResponse.json(
      { id, email: target.email, role: target.role, active: result.data.active },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    console.error("[admin/users/status] Failed to update account status.");
    return NextResponse.json(
      { error: "Unable to update account status. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
