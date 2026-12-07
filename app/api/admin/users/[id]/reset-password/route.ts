import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { Role } from "@/app/generated/prisma/client";
import { requireAdminRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { adminPasswordResetSchema } from "@/lib/validators";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(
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

  const result = adminPasswordResetSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      {
        error: "Please provide a password of at least 8 characters.",
        details: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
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
      { error: "Admin passwords can only be changed outside this gateway." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const passwordHash = await bcrypt.hash(result.data.newPassword, 12);
  try {
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { passwordHash } }),
      prisma.adminAuditLog.create({
        data: {
          adminEmail: authorization.user.email,
          action: "STAFF_PASSWORD_RESET",
          targetEmail: target.email,
          targetRole: target.role,
          details: "Password reset by administrator.",
        },
      }),
    ]);
  } catch {
    console.error("[admin/users/reset-password] Password reset failed.");
    return NextResponse.json(
      { error: "Unable to reset the password. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { message: "Password reset successfully." },
    { headers: NO_STORE_HEADERS },
  );
}
