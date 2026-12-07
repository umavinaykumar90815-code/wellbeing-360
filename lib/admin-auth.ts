import bcrypt from "bcryptjs";
import { Role } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function ensureSingleAdminSeeded() {
  const adminCount = await prisma.user.count({
    where: { role: Role.ADMIN },
  });

  if (adminCount > 0) return;

  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "ADMIN_PASSWORD must be configured with 12-72 UTF-8 bytes before bootstrapping an administrator.",
    );
  }
  const email = (
    process.env.ADMIN_EMAIL || "admin@wellbeing360.local"
  ).trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    await prisma.user.create({
      data: {
        email,
        fullName: "Administrator",
        passwordHash,
        role: "ADMIN",
        active: true,
      },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002" &&
      (await prisma.user.count({ where: { role: Role.ADMIN } })) > 0
    ) {
      return;
    }

    throw error;
  }
}

export async function requireAdminRequest() {
  try {
    const user = await requireRole([Role.ADMIN]);
    return { ok: true as const, user };
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { error: error.message },
          { status: error.status, headers: { "Cache-Control": "no-store" } },
        ),
      };
    }

    throw error;
  }
}
