import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST() {
  await clearSessionCookie();

  return NextResponse.json(
    { ok: true },
    { headers: NO_STORE_HEADERS },
  );
}
