import "server-only";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import {
  deleteFileFromDrive,
  downloadFileFromDrive,
  getGoogleDriveConfig,
  uploadFileToDrive,
} from "@/lib/google-drive";

export type CvUploadInput = {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
};

export type CvStoredObject = {
  /** Storage key persisted in applications.cvPath (local filename or Google Drive file ID). */
  storageKey: string;
};

export type CvRetrievedObject = {
  buffer: Buffer;
  mimeType: string;
  extension: string;
};

export interface CvStorageProvider {
  saveCv(input: CvUploadInput): Promise<CvStoredObject>;
  getCv(storageKey: string): Promise<CvRetrievedObject | null>;
  deleteCv(storageKey: string): Promise<void>;
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
};

const EXT_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/msword": "doc",
};

function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base || "cv.pdf";
}

function resolveExtension(fileName: string, mimeType?: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext in MIME_BY_EXT) return ext;
  if (mimeType && mimeType in EXT_BY_MIME) return EXT_BY_MIME[mimeType];
  return "pdf";
}

/**
 * Local filesystem CV storage (for local development).
 */
class LocalCvStorageProvider implements CvStorageProvider {
  private getCandidateDirs(): string[] {
    return [
      path.join(process.cwd(), "uploads", "cv"),
      path.join("/tmp", "uploads", "cv"),
    ];
  }

  async saveCv(input: CvUploadInput): Promise<CvStoredObject> {
    const safeName = `${Date.now()}-${sanitizeFileName(input.fileName)}`;
    let lastErr: unknown;

    for (const dir of this.getCandidateDirs()) {
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, safeName), input.buffer);
        return { storageKey: safeName };
      } catch (err) {
        lastErr = err;
      }
    }

    throw new Error(
      `Unable to store CV file in local storage: ${
        lastErr instanceof Error ? lastErr.message : "unknown error"
      }`
    );
  }

  async getCv(storageKey: string): Promise<CvRetrievedObject | null> {
    const safeKey = path.basename(storageKey);
    if (!safeKey || safeKey !== storageKey || safeKey.startsWith("[unpersisted]")) {
      return null;
    }

    for (const dir of this.getCandidateDirs()) {
      const resolved = path.resolve(dir, safeKey);
      if (!resolved.startsWith(path.resolve(dir) + path.sep)) {
        continue;
      }
      try {
        const buffer = await readFile(resolved);
        const extension = resolveExtension(safeKey);
        return {
          buffer,
          mimeType: MIME_BY_EXT[extension] ?? "application/octet-stream",
          extension,
        };
      } catch {
        continue;
      }
    }

    return null;
  }

  async deleteCv(storageKey: string): Promise<void> {
    const safeKey = path.basename(storageKey);
    for (const dir of this.getCandidateDirs()) {
      const resolved = path.resolve(dir, safeKey);
      if (!resolved.startsWith(path.resolve(dir) + path.sep)) continue;
      try {
        await unlink(resolved);
      } catch {
        // ignore missing files
      }
    }
  }
}

/**
 * Google Drive v3 CV storage (for production on Vercel).
 */
class GoogleDriveCvStorageProvider implements CvStorageProvider {
  private assertDriveReady(): string {
    const { clientId, clientSecret, refreshToken, folderId } = getGoogleDriveConfig();
    if (!clientId || !clientSecret || !refreshToken || !folderId) {
      throw new Error(
        "Google Drive CV storage is missing required environment variables (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, GOOGLE_DRIVE_CV_FOLDER_ID)."
      );
    }
    return folderId;
  }

  async saveCv(input: CvUploadInput): Promise<CvStoredObject> {
    const folderId = this.assertDriveReady();
    const safeName = `${Date.now()}-${sanitizeFileName(input.fileName)}`;
    const { id } = await uploadFileToDrive({
      fileName: safeName,
      mimeType: input.mimeType || "application/octet-stream",
      buffer: input.buffer,
      folderId,
    });
    return { storageKey: id };
  }

  async getCv(storageKey: string): Promise<CvRetrievedObject | null> {
    this.assertDriveReady();
    if (!/^[a-zA-Z0-9_-]{10,128}$/.test(storageKey)) {
      return null;
    }
    const file = await downloadFileFromDrive(storageKey);
    if (!file) return null;

    const extension = resolveExtension(file.name, file.mimeType);
    return {
      buffer: file.buffer,
      mimeType: MIME_BY_EXT[extension] ?? file.mimeType,
      extension,
    };
  }

  async deleteCv(storageKey: string): Promise<void> {
    this.assertDriveReady();
    if (!/^[a-zA-Z0-9_-]{10,128}$/.test(storageKey)) {
      return;
    }
    await deleteFileFromDrive(storageKey);
  }
}

export function getCvStorage(): CvStorageProvider {
  const provider = (process.env.CV_STORAGE_PROVIDER || "local").toLowerCase();
  if (provider === "google-drive") {
    return new GoogleDriveCvStorageProvider();
  }
  return new LocalCvStorageProvider();
}
