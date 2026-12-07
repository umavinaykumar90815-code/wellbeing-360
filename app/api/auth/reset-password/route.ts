import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { Role } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { resetPasswordSchema } from "@/lib/validators";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const INVALID_TOKEN_MESSAGE = "The reset code is invalid or has expired.";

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

  const result = resetPasswordSchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      {
        error: "Please correct the password reset details.",
        details: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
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
    console.error("[auth/reset-password] Database query failed.");
    return NextResponse.json(
      { error: "Unable to reset the password. Please retry in a moment." },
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
      { error: INVALID_TOKEN_MESSAGE },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const tokenHash = createHash("sha256")
    .update(result.data.resetToken)
    .digest("hex");
  const passwordHash = await bcrypt.hash(result.data.newPassword, 12);
  const now = new Date();

  try {
    const updated = await prisma.$transaction(async (transaction) => {
      const token = await transaction.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, usedAt: true, expiresAt: true },
      });

      if (
        !token ||
        token.userId !== user.id ||
        token.usedAt ||
        token.expiresAt <= now
      ) {
        return false;
      }

      const consumed = await transaction.passwordResetToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await transaction.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      return true;
    });

    if (!updated) {
      return NextResponse.json(
        { error: INVALID_TOKEN_MESSAGE },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
  } catch {
    console.error("[auth/reset-password] Password update failed.");
    return NextResponse.json(
      { error: "Unable to reset the password. Please retry in a moment." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    { message: "Password updated successfully. You can now sign in." },
    { headers: NO_STORE_HEADERS },
  );
}
