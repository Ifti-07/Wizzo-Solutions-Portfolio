import "server-only";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";

export const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const GOOGLE_DRIVE_LOCAL_REDIRECT_URI =
  "http://localhost:3000/api/google-drive/callback";

type TokenCache = {
  accessToken: string;
  expiresAt: number;
};

const globalForDrive = globalThis as typeof globalThis & {
  __wizzoDriveTokenCache?: TokenCache;
};

export function getGoogleDriveConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  const folderId = process.env.GOOGLE_DRIVE_CV_FOLDER_ID?.trim();
  return { clientId, clientSecret, refreshToken, folderId };
}

function formatDriveError(status: number, bodyText: string): Error {
  let reason = "";
  let message = "";
  try {
    const parsed = JSON.parse(bodyText);
    if (parsed?.error === "invalid_grant") {
      return new Error(
        "Google Drive refresh token is expired or revoked. Re-authorize locally via /api/google-drive/auth."
      );
    }
    message = parsed?.error?.message || parsed?.error_description || "";
    reason = parsed?.error?.errors?.[0]?.reason || "";
  } catch {
    // Non-JSON error body
  }

  if (reason === "storageQuotaExceeded" || reason === "quotaExceeded") {
    return new Error("Google Drive storage quota exceeded.");
  }
  if (status === 401) {
    return new Error(
      "Google Drive authentication failed. Refresh token may be invalid or expired."
    );
  }
  if (status === 403) {
    return new Error(
      `Google Drive permission or quota error (${reason || "forbidden"}).`
    );
  }
  return new Error(
    `Google Drive API request failed (${status})${message ? `: ${message}` : "."}`
  );
}

export async function getGoogleAccessToken(): Promise<string> {
  const cached = globalForDrive.__wizzoDriveTokenCache;
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.accessToken;
  }

  const { clientId, clientSecret, refreshToken } = getGoogleDriveConfig();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Google Drive OAuth credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN) are not configured."
    );
  }

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    throw formatDriveError(res.status, await res.text());
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error("Google OAuth token response did not include an access_token.");
  }

  globalForDrive.__wizzoDriveTokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };

  return data.access_token;
}

async function findOrCreateFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const escapedName = name.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : " and 'root' in parents";
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${escapedName}' and trashed = false${parentClause}`;

  const searchUrl = new URL(DRIVE_FILES_URL);
  searchUrl.searchParams.set("q", q);
  searchUrl.searchParams.set("fields", "files(id,name)");
  searchUrl.searchParams.set("pageSize", "1");

  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!searchRes.ok) {
    throw formatDriveError(searchRes.status, await searchRes.text());
  }

  const searchJson = (await searchRes.json()) as { files?: { id: string }[] };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await fetch(`${DRIVE_FILES_URL}?fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    }),
    cache: "no-store",
  });

  if (!createRes.ok) {
    throw formatDriveError(createRes.status, await createRes.text());
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error(`Failed to create Google Drive folder "${name}".`);
  }
  return created.id;
}

/**
 * Ensures `WIZZO Solutions/Careers/Applications` exists under `drive.file` scope
 * and returns the `Applications` folder ID.
 */
export async function ensureWizzoApplicationsFolder(
  accessToken: string
): Promise<string> {
  const rootId = await findOrCreateFolder(accessToken, "WIZZO Solutions");
  const careersId = await findOrCreateFolder(accessToken, "Careers", rootId);
  return findOrCreateFolder(accessToken, "Applications", careersId);
}

export async function uploadFileToDrive(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  folderId: string;
}): Promise<{ id: string }> {
  const accessToken = await getGoogleAccessToken();
  const boundary = `wizzo_drive_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const metadataPart = JSON.stringify({
    name: params.fileName,
    parents: [params.folderId],
  });

  const head = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadataPart}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${params.mimeType}\r\n\r\n`,
    "utf8"
  );
  const tail = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const multipartBody = Buffer.concat([head, params.buffer, tail]);

  const res = await fetch(
    `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
      cache: "no-store",
    }
  );

  if (!res.ok) {
    throw formatDriveError(res.status, await res.text());
  }

  const data = (await res.json()) as { id?: string };
  if (!data.id) {
    throw new Error("Google Drive upload succeeded but returned no file ID.");
  }
  return { id: data.id };
}

export async function downloadFileFromDrive(
  fileId: string
): Promise<{ buffer: Buffer; name: string; mimeType: string } | null> {
  const accessToken = await getGoogleAccessToken();
  const encodedId = encodeURIComponent(fileId);

  const metaRes = await fetch(
    `${DRIVE_FILES_URL}/${encodedId}?fields=id,name,mimeType,trashed`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );
  if (metaRes.status === 404) return null;
  if (!metaRes.ok) {
    throw formatDriveError(metaRes.status, await metaRes.text());
  }

  const meta = (await metaRes.json()) as {
    name?: string;
    mimeType?: string;
    trashed?: boolean;
  };
  if (meta.trashed) return null;

  const mediaRes = await fetch(`${DRIVE_FILES_URL}/${encodedId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (mediaRes.status === 404) return null;
  if (!mediaRes.ok) {
    throw formatDriveError(mediaRes.status, await mediaRes.text());
  }

  const arrayBuffer = await mediaRes.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    name: meta.name || "cv.pdf",
    mimeType: meta.mimeType || "application/octet-stream",
  };
}

export async function deleteFileFromDrive(fileId: string): Promise<void> {
  const accessToken = await getGoogleAccessToken();
  const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (res.status === 404) return;
  if (!res.ok) {
    throw formatDriveError(res.status, await res.text());
  }
}
