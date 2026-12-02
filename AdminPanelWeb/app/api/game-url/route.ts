import { NextResponse } from "next/server";

// The game's public address, for invitation links. Read on every request, so the
// same build works wherever it runs; the fallback is the App Service address.
export const dynamic = "force-dynamic";

export function GET(): NextResponse {
  return NextResponse.json({
    url: process.env.GAME_PUBLIC_URL ?? "https://ernibots-v2.azurewebsites.net",
  });
}
