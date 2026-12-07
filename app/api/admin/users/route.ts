import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { Role } from "@/app/generated/prisma/client";
import { requireAdminRequest } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { adminProvisionSchema } from "@/lib/validators";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const ALLOWED_STAFF_ROLES: readonly unknown[] = [Role.OPERATOR, Role.REVIEWER];

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function GET() {
  const authorization = await requireAdminRequest();
  if (!authorization.ok) return authorization.response;

  const users = await prisma.user.findMany({
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      pseudonymToken: true,
      active: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
  const summary = users.reduce(
    (counts, user) => {
      if (user.role === Role.STUDENT) counts.totalStudents += 1;
      if (user.role === Role.OPERATOR) counts.totalOperators += 1;
      if (user.role === Role.REVIEWER) counts.totalReviewers += 1;
      if (user.role === Role.ADMIN) counts.totalAdmins += 1;
      if (user.active) counts.activeUsers += 1;
      else counts.suspendedUsers += 1;
      return counts;
    },
    {
      totalStudents: 0,
      totalOperators: 0,
      totalReviewers: 0,
      totalAdmins: 0,
      activeUsers: 0,
      suspendedUsers: 0,
    },
  );

  return NextResponse.json(
    {
      users: users.map(({ pseudonymToken, ...user }) => ({
        ...user,
        pseudonymId: pseudonymToken,
      })),
      summary,
    },
    { headers: NO_STORE_HEADERS },
  );
}

export async function POST(request: Request) {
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

  if (
    typeof body === "object" &&
    body !== null &&
    "role" in body &&
    !ALLOWED_STAFF_ROLES.includes(body.role)
  ) {
    return NextResponse.json(
      { error: "Only OPERATOR and REVIEWER accounts can be provisioned." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const result = adminProvisionSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      {
        error: "Please correct the account details.",
        details: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const passwordHash = await bcrypt.hash(result.data.password, 12);
  try {
    const user = await prisma.$transaction(async (transaction) => {
      const created = await transaction.user.create({
        data: {
          fullName: result.data.fullName,
          email: result.data.email,
          passwordHash,
          role: result.data.role,
          active: true,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          pseudonymToken: true,
          active: true,
          createdAt: true,
        },
      });

      await transaction.adminAuditLog.create({
        data: {
          adminEmail: authorization.user.email,
          action: "STAFF_ACCOUNT_CREATED",
          targetEmail: created.email,
          targetRole: created.role,
          details: `${created.role} account provisioned.`,
        },
      });
      return created;
    });

    const { pseudonymToken, ...safeUser } = user;
    return NextResponse.json(
      { ...safeUser, pseudonymId: pseudonymToken },
      { status: 201, headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return NextResponse.json(
        { message: "An account with this email already exists." },
        { status: 409, headers: NO_STORE_HEADERS },
      );
    }

    console.error("[admin/users] Failed to provision staff account.");
    return NextResponse.json(
      { error: "Unable to provision the account. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
