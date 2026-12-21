// Dev only: adds 120 plain-text messages to a channel, to test paging.
//
//   npm run db:seed-messages -- <channelId>
//
// Only ever inserts rows. Running it again adds another 120.

import { loadEnvConfig } from "@next/env";
import { PrismaNeon } from "@prisma/adapter-neon";

// The app must go through the oRPC procedures; this script runs outside it and
// has no session to call them with.
// eslint-disable-next-line no-restricted-imports
import { PrismaClient } from "../generated/prisma/client";

const MESSAGE_COUNT = 120;
const MINUTE_MS = 60 * 1000;

function assertNotProduction() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV is production.");
  }
}

async function main() {
  assertNotProduction();

  const channelId = process.argv[2]?.trim();
  if (!channelId) {
    throw new Error("Usage: npm run db:seed-messages -- <channelId>");
  }

  // true: the development env files, as `next dev` loads them.
  loadEnvConfig(process.cwd(), true);
  // Again, in case an env file sets it.
  assertNotProduction();

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");

  const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
  try {
    const channel = await db.channel.findUnique({
      where: { id: channelId },
      select: { name: true },
    });
    if (!channel) throw new Error(`Channel not found: ${channelId}`);

    // Message 1 is the oldest, message 120 is one minute old.
    const now = Date.now();
    const { count } = await db.message.createMany({
      data: Array.from({ length: MESSAGE_COUNT }, (_, index) => ({
        content: `Seed message ${index + 1}`,
        channelId,
        authorId: "seed-bot",
        authorName: "Seed Bot",
        authorEmail: "",
        authorAvatar: null,
        createdAt: new Date(now - (MESSAGE_COUNT - index) * MINUTE_MS),
      })),
    });
    console.log(`Added ${count} messages to #${channel.name}.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Seeding failed.");
  process.exitCode = 1;
});
