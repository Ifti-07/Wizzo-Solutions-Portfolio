import { NextResponse } from "next/server";
import { db } from "@/db";
import { applications } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getCvStorage } from "@/lib/storage/cv";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireRole("ADMIN");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const appId = Number(id);
  if (!Number.isInteger(appId) || appId <= 0) {
    return NextResponse.json({ error: "Invalid application id" }, { status: 400 });
  }

  const [app] = await db
    .select()
    .from(applications)
    .where(eq(applications.id, appId))
    .limit(1);

  if (!app?.cvPath) return NextResponse.json({ error: "No CV found" }, { status: 404 });

  const cv = await getCvStorage().getCv(app.cvPath);
  if (!cv) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const safeDownloadName = app.fullName.replace(/[^a-zA-Z0-9_-]+/g, "_") || "Applicant";

  return new NextResponse(new Uint8Array(cv.buffer), {
    headers: {
      "Content-Type": cv.mimeType,
      "Content-Disposition": `attachment; filename="${safeDownloadName}_CV.${cv.extension}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
