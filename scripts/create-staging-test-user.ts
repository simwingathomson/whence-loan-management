import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const prisma = new PrismaClient();

async function main() {
  const email = "staging-test-user@whence.local";

  // Prevent duplicate staging accounts.
  const existing = await prisma.user.findUnique({
    where: { email },
  });

  if (existing) {
    console.log(`Staging user already exists. ID: ${existing.id}`);
    return;
  }

  // Generate a random password that is never displayed or used for login.
  const randomPassword = randomBytes(48).toString("base64url");
  const passwordHash = await bcrypt.hash(randomPassword, 12);

  // Create the dedicated staging audit identity.
  const user = await prisma.user.create({
    data: {
      name: "Staging Test User",
      email,
      passwordHash,
      isActive: true,
    },
  });

  console.log(`Staging user created. ID: ${user.id}`);
}

main()
  .catch((error) => {
    console.error("Staging user creation failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });