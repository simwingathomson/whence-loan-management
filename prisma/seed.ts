
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Create the five operational districts without duplicating existing ones.
  const districts = ["Kasama", "Mbala", "Mpulungu", "Mporokoso", "Luwingu"];

  for (const name of districts) {
    await prisma.district.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  console.log("Five operational districts prepared.");

  // Routine seeding never creates, promotes, reactivates, resets, or designates users.
  console.log("User accounts and owner identity were not changed.");
}

// Run the seed and always disconnect Prisma afterward.
main()
  .catch((error) => {
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
