import crypto from "crypto";
import { readFile, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  GOOGLE_DRIVE_LOCAL_REDIRECT_URI,
  ensureWizzoApplicationsFolder,
  getGoogleDriveConfig,
} from "@/lib/google-drive";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "wizzo_gdrive_oauth_state";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

function isLocalhostRequest(req: Request): boolean {
  const host = req.headers.get("host") || "";
  return host.startsWith("localhost:") || host.startsWith("127.0.0.1:");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function jsonWithClearedState(
  body: Record<string, unknown>,
  status: number
): NextResponse {
  const response = NextResponse.json(body, { status });
  response.cookies.set(STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    maxAge: 0,
    path: "/",
  });
  return response;
}

async function upsertLocalEnv(updates: Record<string, string>) {
  const envPath = path.join(process.cwd(), ".env");
  let existing = "";
  try {
    existing = await readFile(envPath, "utf8");
  } catch {
    existing = "";
  }

  const lines = existing ? existing.split(/\r?\n/) : [];
  const handled = new Set<string>();

  const nextLines = lines.map((line) => {
    for (const [key, val] of Object.entries(updates)) {
      const re = new RegExp(`^\\s*${key}\\s*=`);
      if (re.test(line)) {
        handled.add(key);
        return `${key}="${val}"`;
      }
    }
    return line;
  });

  for (const [key, val] of Object.entries(updates)) {
    if (!handled.has(key)) {
      nextLines.push(`${key}="${val}"`);
    }
  }

  await writeFile(envPath, nextLines.join("\n").trimEnd() + "\n", "utf8");
}

export async function GET(req: Request) {
  if (process.env.NODE_ENV === "production" || !isLocalhostRequest(req)) {
    return NextResponse.json(
      { error: "OAuth callback is only available in local development." },
      { status: 403 }
    );
  }

  const url = new URL(req.url);
  const errorParam = url.searchParams.get("error");
  if (errorParam) {
    return jsonWithClearedState(
      { error: `Google authorization denied: ${errorParam}` },
      400
    );
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") || "";

  const jar = await cookies();
  const expectedState = jar.get(STATE_COOKIE)?.value || "";

  if (!expectedState) {
    return jsonWithClearedState(
      {
        error:
          "Missing or expired OAuth state cookie. Please restart authorization at http://localhost:3000/api/google-drive/auth in the same browser tab.",
      },
      400
    );
  }

  if (!state) {
    return jsonWithClearedState(
      { error: "Missing OAuth state parameter in callback URL." },
      400
    );
  }

  if (!safeEqual(state, expectedState)) {
    return jsonWithClearedState(
      { error: "Invalid OAuth state parameter. Possible CSRF attempt." },
      400
    );
  }

  if (!code) {
    return jsonWithClearedState(
      { error: "Missing authorization code." },
      400
    );
  }

  const { clientId, clientSecret } = getGoogleDriveConfig();
  if (!clientId || !clientSecret) {
    return jsonWithClearedState(
      { error: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured." },
      500
    );
  }

  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: GOOGLE_DRIVE_LOCAL_REDIRECT_URI,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    return jsonWithClearedState(
      { error: `Failed to exchange authorization code (status ${tokenRes.status}).` },
      502
    );
  }

  const tokens = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
  };

  if (!tokens.access_token || !tokens.refresh_token) {
    return jsonWithClearedState(
      {
        error:
          "Google did not return a refresh_token. Ensure access_type=offline and prompt=consent were used, or revoke prior app access in your Google Account and retry.",
      },
      400
    );
  }

  const folderId = await ensureWizzoApplicationsFolder(tokens.access_token);

  await upsertLocalEnv({
    GOOGLE_REFRESH_TOKEN: tokens.refresh_token,
    GOOGLE_DRIVE_CV_FOLDER_ID: folderId,
    CV_STORAGE_PROVIDER: "google-drive",
  });

  return jsonWithClearedState(
    {
      ok: true,
      message:
        "Google Drive OAuth setup complete. GOOGLE_REFRESH_TOKEN and GOOGLE_DRIVE_CV_FOLDER_ID have been saved directly to your local .env file (tokens are never displayed).",
      folderPath: "WIZZO Solutions/Careers/Applications",
      folderId,
    },
    200
  );
}
