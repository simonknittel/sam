/**
 * Seeds a local dev database with the data of the aUEC Wallet: five
 * citizens, the history of their wallet balance, their aUEC log entries,
 * their grants and the LIVE patches. A run replaces the data of an earlier
 * run, with times relative to now. Only for a local stack: see the README.
 * The script refuses a `DATABASE_URL` of a different host.
 */
import { prisma, UserRole } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  findGrpcFrameMapping,
  GranteeKind,
  GrantOperation,
  LogAnalyzerEntryType,
  prepareLogEntryLine,
} from "@sam-monorepo/domain";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const EMAIL_DOMAIN = "auec-wallet.seed.example.com";
const ROLE_NAME = "aUEC Wallet Seed";
const PERMISSIONS = [
  "login;manage",
  "remoteControlProgram;use",
  "logAnalyzer;read",
];
const RUNTIME_ID = "6d1f3a52-8c1e-4f5b-9a77-2f0c3d4e5a61";

/** The hosts of a local stack. `URL` gives an IPv6 host in brackets. */
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Versions that a real patch does not have, thus a run never replaces one.
 * The names are invented.
 */
const PATCHES = [
  {
    version: "9.10.1",
    name: null,
    daysAgo: 118,
    build: "10812345",
    isWipe: false,
  },
  {
    version: "9.10.2",
    name: null,
    daysAgo: 84,
    build: "10954321",
    isWipe: false,
  },
  {
    version: "9.11",
    name: "Fresh Start",
    daysAgo: 52,
    build: "11203344",
    isWipe: true,
  },
  {
    version: "9.11.1",
    name: null,
    daysAgo: 31,
    build: "11377120",
    isWipe: false,
  },
  {
    version: "9.12",
    name: "Cargo Rush",
    daysAgo: 9,
    build: "11690872",
    isWipe: false,
  },
] as const;

const PTU_BUILD = "11655410";

/** The balance after a wipe */
const WIPE_BALANCE = 20_000;

interface SeedCitizen {
  readonly handle: string;
  /** The dev login lists only the admins */
  readonly isAdmin: boolean;
}

const OWNER: SeedCitizen = { handle: "Wallet_Pilot", isAdmin: true };
const LIVE_SHARER: SeedCitizen = { handle: "Cargo_Hauler", isAdmin: false };
const HISTORY_SHARER: SeedCitizen = { handle: "Mining_Miri", isAdmin: false };
/** Shares nothing with the owner */
const OTHER: SeedCitizen = { handle: "Quiet_Trader", isAdmin: false };
/** Has log entries, but no wallet data: no desktop companion yet */
const NEWCOMER: SeedCitizen = { handle: "New_Pilot", isAdmin: true };

/** Mulberry32: the same data on each run, apart from the times */
const createRandom = (seed: number) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

type Random = ReturnType<typeof createRandom>;

const between = (random: Random, minimum: number, maximum: number) =>
  Math.round(minimum + random() * (maximum - minimum));

const pick = <Value>(random: Random, values: readonly [Value, ...Value[]]) =>
  values[Math.floor(random() * values.length)] ?? values[0];

const upsertCitizen = async ({ handle, isAdmin }: SeedCitizen) => {
  const email = `${handle.toLowerCase()}@${EMAIL_DOMAIN}`;
  const providerAccountId = `seed-${handle.toLowerCase()}`;

  const user =
    (await prisma.user.findUnique({ where: { email } })) ??
    (await prisma.user.create({
      data: {
        name: handle,
        email,
        emailVerified: new Date(),
        role: isAdmin ? UserRole.ADMIN : null,
        discordTwoFactorEnabled: true,
        accounts: {
          create: {
            type: "oauth",
            provider: "discord",
            providerAccountId,
          },
        },
      },
    }));

  const citizen =
    (await prisma.citizen.findUnique({ where: { userId: user.id } })) ??
    (await prisma.citizen.create({
      data: {
        handle,
        discordId: providerAccountId,
        userId: user.id,
        welcomedAt: new Date("2020-01-01T00:00:00Z"),
      },
    }));

  return citizen;
};

const upsertRole = async (citizenIds: readonly string[]) => {
  const role =
    (await prisma.role.findUnique({ where: { name: ROLE_NAME } })) ??
    (await prisma.role.create({
      data: {
        name: ROLE_NAME,
        permissionStrings: {
          create: PERMISSIONS.map((permissionString) => ({
            permissionString,
          })),
        },
      },
    }));

  for (const citizenId of citizenIds) {
    const assignment = await prisma.roleAssignment.findFirst({
      where: { citizenId, roleId: role.id },
    });
    if (!assignment)
      await prisma.roleAssignment.create({
        data: { citizenId, roleId: role.id },
      });
  }
};

/** The balance of one session: the start, and each change */
interface BalancePeriod {
  readonly startedAt: Date;
  readonly endedAt: Date;
  readonly gameEnvironment: string;
  readonly gameBuild: string;
  readonly rows: readonly {
    readonly observedAt: Date;
    readonly balance: number;
  }[];
}

interface LogEntry {
  readonly type: LogAnalyzerEntryType;
  readonly rawLine: string;
  readonly eventAt: Date;
  readonly gameEnvironment: string;
  readonly gameBuild: string;
}

enum ChangeKind {
  Reward = "reward",
  Sale = "sale",
  Purchase = "purchase",
  Commodity = "commodity",
  Refuel = "refuel",
  Fine = "fine",
  Insurance = "insurance",
}

/** The kind of a change, with its weight, and its amount in aUEC */
const CHANGES: readonly {
  readonly kind: ChangeKind;
  readonly weight: number;
  readonly minimum: number;
  readonly maximum: number;
}[] = [
  { kind: ChangeKind.Reward, weight: 34, minimum: 15_000, maximum: 180_000 },
  { kind: ChangeKind.Sale, weight: 12, minimum: 150_000, maximum: 900_000 },
  { kind: ChangeKind.Purchase, weight: 24, minimum: -60_000, maximum: -2_000 },
  {
    kind: ChangeKind.Commodity,
    weight: 12,
    minimum: -600_000,
    maximum: -60_000,
  },
  { kind: ChangeKind.Refuel, weight: 9, minimum: -8_000, maximum: -1_000 },
  { kind: ChangeKind.Fine, weight: 3, minimum: -30_000, maximum: -5_000 },
  { kind: ChangeKind.Insurance, weight: 6, minimum: -40_000, maximum: -5_000 },
];

const NOTIFICATION_SUFFIX =
  "to queue. New queue size: 1, MissionId: [00000000-0000-0000-0000-000000000000], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]";

const ITEMS = [
  "behr_smg_ballistic_01_mag",
  "grin_multitool_01",
  "crlf_medgun_01_refill",
  "klwe_pistol_energy_01",
  "rrs_armor_heavy_helmet_01",
] as const;

const SHOPS = [
  "SCShop_Orison_KelTo",
  "SCShop_Area18_CenterMass",
  "SCShop_Lorville_Tammany",
  "SCShop_NewBabbage_Conscientious",
] as const;

const COMMODITY_SHOPS = [
  "SCShop_Pyro_RestStop_Rund_Admin",
  "SCShop_ARC_L1_Admin",
  "SCShop_HUR_L2_Admin",
] as const;

const CONTRACTS = [
  "Cargo Haul: Bulk Supplies",
  "Bounty: Wanted Pilot",
  "Investigate Missing Ship",
  "Salvage Rights: Derelict Freighter",
] as const;

/** A line of the log, like the game writes it */
const createLogLine = (
  type: LogAnalyzerEntryType,
  eventAt: Date,
  message: string,
) => ({ type, eventAt, rawLine: `<${eventAt.toISOString()}> ${message}` });

/** The lines of the log entries of one change */
const createLogLines = (
  random: Random,
  kind: ChangeKind,
  amount: number,
  at: Date,
) => {
  const shop = pick(random, SHOPS);

  switch (kind) {
    case ChangeKind.Reward:
      return [
        createLogLine(
          LogAnalyzerEntryType.ContractCompleteNotificationV2,
          at,
          `[Notice] <SHUDEvent_OnNotification> Added notification "Contract Complete:  ${pick(random, CONTRACTS)}: " [5] ${NOTIFICATION_SUFFIX}`,
        ),
        createLogLine(
          LogAnalyzerEntryType.FundsAwardedNotification,
          at,
          `[Notice] <SHUDEvent_OnNotification> Added notification "Awarded ${amount} aUEC: " [81] ${NOTIFICATION_SUFFIX}`,
        ),
      ];

    case ChangeKind.Sale:
      return [
        createLogLine(
          LogAnalyzerEntryType.TransactionCompleteNotification,
          at,
          `[Notice] <SHUDEvent_OnNotification> Added notification "Transaction Complete: " [83] ${NOTIFICATION_SUFFIX}`,
        ),
      ];

    case ChangeKind.Purchase:
      return [
        createLogLine(
          LogAnalyzerEntryType.ShopPurchase,
          at,
          `[Notice] <CEntityComponentShopUIProvider::SendShopBuyRequest> Sending SShopBuyRequest - playerId[200123456789] shopId[783648035105] shopName[${shop}] kioskId[783648035110] client_price[${amount}.000000] itemClassGUID[90adb28a-049e-4357-8000-a4bb75bb7f6f] itemName[${pick(random, ITEMS)}] quantity[${between(random, 1, 20)}]  [Team_CoreGameplayFeatures][Shops][UI]`,
        ),
      ];

    case ChangeKind.Commodity:
      return [
        createLogLine(
          LogAnalyzerEntryType.CommodityPurchase,
          at,
          `[Notice] <CEntityComponentCommodityUIProvider::SendCommodityBuyRequest> Sending SShopCommodityBuyRequest - playerId[200123456789] shopId[783648035105] shopName[${pick(random, COMMODITY_SHOPS)}] kioskId[783648035110] price[${amount}.000000] shopPricePerCentiSCU[28.927500] resourceGUID[a789f57a-e12b-4bcd-8132-e0c03d84fc89] autoLoading[1] quantity[1600.000000 cSCU] Cargo Box Data: boxSize[8.000000] | unitAmount[2] [Team_CoreGameplayFeatures][Shops][UI]`,
        ),
      ];

    case ChangeKind.Refuel:
      return [
        createLogLine(
          LogAnalyzerEntryType.RefuelRequestNotification,
          at,
          `[Notice] <SHUDEvent_OnNotification> Added notification "Refuel Request Complete: <= UNINITIALIZED =>" [60] ${NOTIFICATION_SUFFIX}`,
        ),
      ];

    case ChangeKind.Fine:
      return [
        createLogLine(
          LogAnalyzerEntryType.FineNotification,
          at,
          `[Notice] <SHUDEvent_OnNotification> Added notification "Fined ${amount} UEC: " [4] ${NOTIFICATION_SUFFIX}`,
        ),
      ];

    case ChangeKind.Insurance: {
      const requestId = between(random, 2, 99);
      const entitlementUrn = `urn:sc:entitygraph:ltp:geid:${between(random, 1_000_000_000_000, 9_000_000_000_000)}`;
      return [
        createLogLine(
          LogAnalyzerEntryType.InsuranceClaimRequest,
          at,
          `[Notice] <CWallet::ProcessClaimToNextStep> New Insurance Claim Request - entitlementURN: ${entitlementUrn}, requestId : ${requestId} [Team_GameServices][Transaction]`,
        ),
      ];
    }

    default:
      throw new Error(`Unknown change kind: ${kind satisfies never}`);
  }
};

const TOTAL_WEIGHT = CHANGES.reduce((total, { weight }) => total + weight, 0);

const pickChange = (random: Random) => {
  let remaining = random() * TOTAL_WEIGHT;
  const change = CHANGES.find(({ weight }) => {
    remaining -= weight;
    return remaining < 0;
  });
  if (!change) throw new Error("The weights of the changes are not valid");

  return change;
};

const getLiveBuild = (time: number, now: number) =>
  PATCHES.toReversed().find(({ daysAgo }) => time >= now - daysAgo * DAY)
    ?.build ?? PATCHES[0].build;

interface Session {
  readonly start: number;
  readonly end: number;
  readonly gameEnvironment: string;
}

interface SimulationOptions {
  readonly random: Random;
  readonly now: number;
  readonly sessions: readonly Session[];
  readonly startBalance: number;
  /** Only the changes after this time get log entries */
  readonly logEntriesSince: number;
}

/** The balances of the sessions, like the relay stores them, and the log entries */
const simulateSessions = ({
  random,
  now,
  sessions,
  startBalance,
  logEntriesSince,
}: SimulationOptions) => {
  const periods: BalancePeriod[] = [];
  const logEntries: LogEntry[] = [];
  const balanceByEnvironment = new Map<string, number>();
  const wipeTimes = PATCHES.filter(({ isWipe }) => isWipe).map(
    ({ daysAgo }) => now - daysAgo * DAY,
  );
  let lastLiveSessionEnd = 0;

  for (const session of sessions) {
    const isLive = session.gameEnvironment === "LIVE";
    let balance =
      balanceByEnvironment.get(session.gameEnvironment) ??
      (isLive ? startBalance : 15_000_000);
    if (
      isLive &&
      wipeTimes.some(
        (wipeTime) =>
          wipeTime > lastLiveSessionEnd && wipeTime <= session.start,
      )
    )
      balance = WIPE_BALANCE;

    const gameBuild = isLive ? getLiveBuild(session.start, now) : PTU_BUILD;
    const rows = [{ observedAt: new Date(session.start), balance }];
    for (
      let time = session.start + between(random, 5, 20) * MINUTE;
      time < session.end;
      time += between(random, 5, 25) * MINUTE
    ) {
      const change = pickChange(random);
      const amount = between(random, change.minimum, change.maximum);
      if (balance + amount < 0) continue;

      balance += amount;
      rows.push({ observedAt: new Date(time), balance });
      if (time >= logEntriesSince)
        for (const line of createLogLines(
          random,
          change.kind,
          Math.abs(amount),
          new Date(time),
        ))
          logEntries.push({
            ...line,
            gameEnvironment: session.gameEnvironment,
            gameBuild,
          });
    }
    periods.push({
      startedAt: new Date(session.start),
      endedAt: new Date(session.end),
      gameEnvironment: session.gameEnvironment,
      gameBuild,
      rows,
    });

    balanceByEnvironment.set(session.gameEnvironment, balance);
    if (isLive) lastLiveSessionEnd = session.end;
  }

  return { periods, logEntries };
};

/**
 * Evening sessions on some of the days, from `daysAgo` days ago until
 * yesterday, and a session that ends one hour ago
 */
const createSessions = (
  random: Random,
  now: number,
  daysAgo: number,
  probability: number,
  ptuDays: readonly number[],
) => {
  const sessions: Session[] = [];
  const startOfToday = now - (now % DAY);

  for (let day = daysAgo; day >= 1; day--) {
    const gameEnvironment = ptuDays.includes(day) ? "PTU" : "LIVE";
    if (gameEnvironment === "LIVE" && random() > probability) continue;

    const start = startOfToday - day * DAY + between(random, 16, 20) * HOUR;
    sessions.push({
      start,
      end: start + between(random, 90, 240) * MINUTE,
      gameEnvironment,
    });
  }

  const lastSession = {
    start: now - 5 * HOUR,
    end: now - HOUR,
    gameEnvironment: "LIVE",
  };

  return [
    ...sessions.filter(({ end }) => end < lastSession.start),
    lastSession,
  ];
};

/** The version of the mapping of the gRPC frames of the game version 5.0 */
const GRPC_FRAME_MAPPING_VERSION = findGrpcFrameMapping("5.0")!.version;

const seedWallet = async (
  ownerId: string,
  simulation: ReturnType<typeof simulateSessions>,
) => {
  for (const { rows, ...period } of simulation.periods) {
    const { id: periodId } =
      await prisma.remoteControlProgramObservationPeriod.create({
        data: {
          ownerId,
          runtimeId: RUNTIME_ID,
          connectorId: ConnectorId.Grpc,
          connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
          mappingVersion: GRPC_FRAME_MAPPING_VERSION,
          ...period,
        },
        select: { id: true },
      });
    await prisma.remoteControlProgramFieldHistory.createMany({
      data: rows.map(({ observedAt, balance }, index) => ({
        periodId,
        ownerId,
        capabilityId: CapabilityId.WalletBalance,
        fieldPath: "balance",
        observedAt,
        isPeriodStart: index === 0,
        numberValue: balance,
      })),
    });
  }

  const preparedEntries = await Promise.all(
    simulation.logEntries.map(async (entry, index) => {
      const prepared = await prepareLogEntryLine(entry.type, entry.rawLine);
      return {
        type: entry.type,
        rawLine: prepared.rawLine,
        hash: prepared.hash,
        eventAt: entry.eventAt,
        lineNumber: index + 1,
        gameEnvironment: entry.gameEnvironment,
        gameBuild: entry.gameBuild,
        createdById: ownerId,
      };
    }),
  );
  await prisma.logAnalyzerEntry.createMany({
    data: preparedEntries,
    skipDuplicates: true,
  });
};

/** Throws for a database that is not on this machine */
const assertLocalDatabase = () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl)
    throw new Error(
      "Set DATABASE_URL to the database of the local stack of this checkout.",
    );

  const { hostname } = new URL(databaseUrl);
  if (!LOCAL_HOSTNAMES.has(hostname))
    throw new Error(
      `The seed of the aUEC Wallet writes only to a local database, not to the host "${hostname}".`,
    );
};

const main = async () => {
  assertLocalDatabase();
  const now = Date.now();
  const random = createRandom(2280);

  const owner = await upsertCitizen(OWNER);
  const liveSharer = await upsertCitizen(LIVE_SHARER);
  const historySharer = await upsertCitizen(HISTORY_SHARER);
  const other = await upsertCitizen(OTHER);
  const newcomer = await upsertCitizen(NEWCOMER);
  const citizenIds = [
    owner.id,
    liveSharer.id,
    historySharer.id,
    other.id,
    newcomer.id,
  ];
  await upsertRole(citizenIds);

  await prisma.remoteControlProgramFieldHistory.deleteMany({
    where: { ownerId: { in: citizenIds } },
  });
  await prisma.remoteControlProgramObservationPeriod.deleteMany({
    where: { ownerId: { in: citizenIds } },
  });
  await prisma.logAnalyzerEntry.deleteMany({
    where: { createdById: { in: citizenIds } },
  });
  await prisma.shareGrant.deleteMany({
    where: { ownerId: { in: citizenIds } },
  });
  await prisma.gamePatch.deleteMany({
    where: { createdById: { in: citizenIds } },
  });

  await prisma.gamePatch.createMany({
    data: PATCHES.map(({ version, name, daysAgo, isWipe }) => ({
      version,
      name,
      releasedAt: new Date(now - (now % DAY) - daysAgo * DAY + 15 * HOUR),
      isWipe,
      createdById: owner.id,
      updatedById: owner.id,
    })),
  });

  await seedWallet(
    owner.id,
    simulateSessions({
      random,
      now,
      sessions: createSessions(random, now, 130, 0.6, [38, 33, 27, 19, 14]),
      startBalance: 2_400_000,
      logEntriesSince: now - 100 * DAY,
    }),
  );
  await seedWallet(
    liveSharer.id,
    simulateSessions({
      random,
      now,
      sessions: createSessions(random, now, 40, 0.5, []),
      startBalance: 6_800_000,
      logEntriesSince: now - 40 * DAY,
    }),
  );
  await seedWallet(
    historySharer.id,
    simulateSessions({
      random,
      now,
      sessions: createSessions(random, now, 80, 0.4, []),
      startBalance: 1_200_000,
      logEntriesSince: now - 80 * DAY,
    }),
  );
  await seedWallet(
    other.id,
    simulateSessions({
      random,
      now,
      sessions: createSessions(random, now, 30, 0.5, []),
      startBalance: 900_000,
      logEntriesSince: now - 30 * DAY,
    }),
  );

  const { logEntries: newcomerLogEntries } = simulateSessions({
    random,
    now,
    sessions: createSessions(random, now, 20, 0.5, []),
    startBalance: 300_000,
    logEntriesSince: now - 20 * DAY,
  });
  await seedWallet(newcomer.id, {
    periods: [],
    logEntries: newcomerLogEntries,
  });

  await prisma.shareGrant.createMany({
    data: [
      {
        ownerId: liveSharer.id,
        granteeKind: GranteeKind.citizen,
        granteeCitizenId: owner.id,
        capabilityIds: [CapabilityId.WalletBalance],
        operations: [GrantOperation.Read],
        startsAt: new Date(now - 8 * HOUR + MINUTE),
        endsAt: null,
      },
      {
        ownerId: historySharer.id,
        granteeKind: GranteeKind.citizen,
        granteeCitizenId: owner.id,
        capabilityIds: [CapabilityId.WalletBalance, CapabilityId.LogEntries],
        operations: [GrantOperation.ReadHistory],
        startsAt: new Date(now),
        endsAt: null,
      },
    ],
  });

  console.log(
    `Seeded the aUEC Wallet. Sign in with the dev login as ${OWNER.handle}.`,
  );
};

await main();
await prisma.$disconnect();
