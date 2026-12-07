import { Role } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { cancelRegistration } from "@/lib/registration-actions";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

type RouteContext = { params: Promise<{ id: string }> };

async function cancel(request: Request, context: RouteContext) {
  let user;

  try {
    user = await requireRole([Role.STUDENT]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  if (request.method === "PATCH") {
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
      typeof body !== "object" ||
      body === null ||
      !("status" in body) ||
      body.status !== "CANCELLED" ||
      Object.keys(body).some((key) => key !== "status")
    ) {
      return NextResponse.json(
        { error: "Only cancellation is supported." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
  }

  const { id } = await context.params;
  const cancelled = await cancelRegistration(user.id, {
    registrationId: id.trim(),
  });

  if (!cancelled) {
    return NextResponse.json(
      { error: "Active registration not found." },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}

export async function DELETE(request: Request, context: RouteContext) {
  return cancel(request, context);
}

export async function PATCH(request: Request, context: RouteContext) {
  return cancel(request, context);
}
