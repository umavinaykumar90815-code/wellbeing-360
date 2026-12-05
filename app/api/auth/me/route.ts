import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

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
