import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  GOOGLE_DRIVE_LOCAL_REDIRECT_URI,
  GOOGLE_DRIVE_SCOPE,
  getGoogleDriveConfig,
} from "@/lib/google-drive";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "wizzo_gdrive_oauth_state";

function isLocalhostRequest(req: Request): boolean {
  const host = req.headers.get("host") || "";
  return host.startsWith("localhost:") || host.startsWith("127.0.0.1:");
}

export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production" || !isLocalhostRequest(req)) {
    return NextResponse.json(
      { error: "OAuth setup is only available in local development." },
      { status: 403 }
    );
  }

  // Ensure the cookie host matches the callback host (localhost)
  const host = req.headers.get("host") || "";
  if (host.startsWith("127.0.0.1:")) {
    return NextResponse.redirect("http://localhost:3000/api/google-drive/auth");
  }

  const { clientId, clientSecret } = getGoogleDriveConfig();
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      {
        error:
          "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in your local .env before authorizing.",
      },
      { status: 500 }
    );
  }

  const state = crypto.randomBytes(24).toString("hex");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", GOOGLE_DRIVE_LOCAL_REDIRECT_URI);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", GOOGLE_DRIVE_SCOPE);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: false, // localhost HTTP only
    maxAge: 60 * 10,
    path: "/",
  });

  return response;
}
