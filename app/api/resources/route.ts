import { Role, ResourceCategory } from "@/app/generated/prisma/client";
import { AuthError, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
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

  const resources = await prisma.resourceContact.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { displayOrder: "asc" }],
    select: {
      id: true,
      name: true,
      category: true,
      phoneNumber: true,
      description: true,
      url: true,
      displayOrder: true,
    },
  });

  const categoryOrder: Record<ResourceCategory, number> = {
    [ResourceCategory.HELPLINE]: 0,
    [ResourceCategory.EMERGENCY]: 1,
    [ResourceCategory.CAMPUS_SUPPORT]: 2,
  };

  resources.sort(
    (left, right) =>
      categoryOrder[left.category] - categoryOrder[right.category] ||
      left.displayOrder - right.displayOrder,
  );

  return NextResponse.json(resources, { headers: NO_STORE_HEADERS });
}
