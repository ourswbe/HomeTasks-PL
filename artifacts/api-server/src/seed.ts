import "dotenv/config";
import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

async function main() {
  const adminEmail = "admin@hometasks.local";
  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, adminEmail))
    .limit(1);
  if (existing.length > 0) {
    console.log("Admin already exists");
    return;
  }
  const passwordHash = await bcrypt.hash("admin123", 10);
  await db.insert(usersTable).values({
    email: adminEmail,
    passwordHash,
    fullName: "Администратор",
    role: "admin",
    subject: null,
  });
  console.log("Seeded admin: admin@hometasks.local / admin123");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
