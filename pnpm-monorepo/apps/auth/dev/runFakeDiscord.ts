import { prisma } from "@sam-monorepo/database";
import { UserRole } from "@sam-monorepo/database/browser";
import { startFakeDiscord } from "../test/fakeDiscord.js";

/**
 * The Discord of the local stack. Its page lists the admins of the local
 * database, thus the authentication service needs no login without Discord.
 */
const listChoices = async () => {
  const users = await prisma.user.findMany({
    where: { role: UserRole.ADMIN, bannedAt: null },
    orderBy: { name: "asc" },
    select: {
      name: true,
      email: true,
      accounts: {
        where: { provider: "discord" },
        select: { providerAccountId: true },
      },
    },
  });

  return users.flatMap(({ name, email, accounts }) =>
    accounts.map(({ providerAccountId }) => ({
      label: name ?? providerAccountId,
      account: {
        id: providerAccountId,
        email,
        mfaEnabled: true,
        isGuildMember: true,
      },
    })),
  );
};

const { authorizationUrl } = await startFakeDiscord({
  port: Number(process.env.FAKE_DISCORD_PORT ?? 5250),
  listChoices,
});
console.log(`The fake Discord listens at ${authorizationUrl}`);
