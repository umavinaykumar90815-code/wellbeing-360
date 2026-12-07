import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { Role } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { forgotPasswordSchema } from "@/lib/validators";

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

  const result = forgotPasswordSchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  let user;
  try {
    user = await prisma.user.findUnique({
      where: { email: result.data.email },
      select: { id: true, role: true, active: true },
    });
  } catch {
    console.error("[auth/forgot-password] Database query failed.");
    return NextResponse.json(
      { error: "Unable to request a reset code. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  if (user && user.role !== Role.STUDENT) {
    return NextResponse.json(
      {
        error:
          "Staff and Admin password resets must be performed via the Admin Gateway.",
      },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  if (!user || !user.active) {
    return NextResponse.json(
      { error: "No student account found with that email." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const resetToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(resetToken).digest("hex");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  try {
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });
  } catch {
    console.error("[auth/forgot-password] Could not store reset token.");
    return NextResponse.json(
      { error: "Unable to request a reset code. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      message: "Password reset verification generated.",
      resetToken,
      expiresInMinutes: 15,
    },
    { headers: NO_STORE_HEADERS },
  );
}
