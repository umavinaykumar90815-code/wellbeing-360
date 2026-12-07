import { Role } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { NextResponse } from "next/server";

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
