import "dotenv/config";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "./index";
import { users } from "./schema";

async function setupAdmin() {
  if (!pool) {
    console.error("ERROR: DATABASE_URL is not configured.");
    process.exit(1);
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Wizzo Admin";

  if (!email || !password) {
    console.error(
      "ERROR: ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required."
    );
    process.exit(1);
  }

  if (password.length < 10) {
    console.error("ERROR: ADMIN_PASSWORD must be at least 10 characters long.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) {
    await db
      .update(users)
      .set({
        name,
        passwordHash,
        role: "ADMIN",
        status: "ACTIVE",
      })
      .where(eq(users.id, existing.id));
    console.log(`Updated existing admin user: ${email}`);
  } else {
    await db.insert(users).values({
      name,
      email,
      passwordHash,
      role: "ADMIN",
      position: "System Administrator",
      department: "Management",
      status: "ACTIVE",
    });
    console.log(`Created admin user: ${email}`);
  }

  await pool.end();
}

setupAdmin().catch((err) => {
  console.error("Admin setup failed:", err);
  process.exit(1);
});
