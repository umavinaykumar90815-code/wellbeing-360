import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { createSessionCookie } from "@/lib/auth";
import { ensureSingleAdminSeeded } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validators";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = loginSchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      { error: "Enter a valid email address and password." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let user;

  try {
    if (
      result.data.email ===
      (process.env.ADMIN_EMAIL || "admin@wellbeing360.local")
        .trim()
        .toLowerCase()
    ) {
      await ensureSingleAdminSeeded();
    }

    user = await prisma.user.findUnique({
      where: { email: result.data.email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        role: true,
        pseudonymToken: true,
        active: true,
      },
    });
  } catch (err) {
    console.error("Admin seed error:", err);
    console.error("[auth/login] Database operation failed.");
    return NextResponse.json(
      { error: "Database connection failed. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  if (!user) {
    return NextResponse.json(
      { error: "Email or password wrong" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (!user.active) {
    return NextResponse.json(
      { error: "Account is deactivated. Contact the administrator." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  if (!(await bcrypt.compare(result.data.password, user.passwordHash))) {
    return NextResponse.json(
      { error: "Email or password wrong" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  await createSessionCookie(user.id);

  return NextResponse.json(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      pseudonymToken: user.pseudonymToken,
    },
    { headers: NO_STORE_HEADERS },
  );
}
