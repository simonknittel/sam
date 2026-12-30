import type { PrismaClient } from "@sam-monorepo/database/client";
import { startFakeDiscord } from "../../auth/test/fakeDiscord";

/**
 * The Discord of the authentication service, one per worker: its page lists all
 * users of the database. The bot of the guild has its own mock
 * (`discord-mock.ts`).
 */
export const startLoginDiscord = (prisma: PrismaClient) =>
  startFakeDiscord({
    listChoices: async () => {
      const accounts = await prisma.account.findMany({
        where: { provider: "discord" },
        select: {
          providerAccountId: true,
          user: { select: { name: true, email: true } },
        },
      });

      return accounts.map(({ providerAccountId, user }) => ({
        label: user.name ?? providerAccountId,
        account: {
          id: providerAccountId,
          email: user.email,
          mfaEnabled: true,
          isGuildMember: true,
        },
      }));
    },
  });
