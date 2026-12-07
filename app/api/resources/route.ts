import { Role } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { RESOURCE_CATEGORIES, WELLBEING_RESOURCES } from "@/lib/resources";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  try {
    await requireRole([
      Role.STUDENT,
      Role.OPERATOR,
      Role.REVIEWER,
      Role.ADMIN,
    ]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }
    throw error;
  }

  const category = new URL(request.url).searchParams.get("category");
  if (
    category &&
    category !== "ALL" &&
    !RESOURCE_CATEGORIES.some((value) => value === category)
  ) {
    return NextResponse.json(
      { error: "Invalid resource category." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const resources =
    category && category !== "ALL"
      ? WELLBEING_RESOURCES.filter(
          (resource) =>
            resource.resourceType === "CONTACT" ||
            resource.category === category,
        )
      : WELLBEING_RESOURCES;
  return NextResponse.json(resources, { headers: NO_STORE_HEADERS });
}
