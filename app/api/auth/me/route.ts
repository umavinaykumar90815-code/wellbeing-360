import { NextResponse } from "next/server";
import { AuthError, getCurrentUser } from "@/lib/auth";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  let user;

  try {
    user = await getCurrentUser();
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: NO_STORE_HEADERS },
      );
    }

    throw error;
  }

  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  if (!user.active) {
    return NextResponse.json(
      { error: "Account is deactivated. Contact the administrator." },
      { status: 403, headers: NO_STORE_HEADERS },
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
