import { getRoleNameSuggestions } from "./routers/ai/getRoleNameSuggestions";
import { listGameEnvironments as listAuecWalletGameEnvironments } from "./routers/auecWallet/listGameEnvironments";
import { listOwners as listAuecWalletOwners } from "./routers/auecWallet/listOwners";
import { listPatches as listAuecWalletPatches } from "./routers/auecWallet/listPatches";
import { readBalance as readAuecWalletBalance } from "./routers/auecWallet/readBalance";
import { readLogEntries as readAuecWalletLogEntries } from "./routers/auecWallet/readLogEntries";
import { getHistory } from "./routers/citizenLog/getHistory";
import { getAllCitizens } from "./routers/citizens/getAllCitizens";
import { getCitizenById } from "./routers/citizens/getCitizenById";
import { getCitizensGroupedByVisibleRoles } from "./routers/citizens/getCitizensGroupedByVisibleRoles";
import { getAddableParticipants } from "./routers/events/getAddableParticipants";
import { getAllEvents } from "./routers/events/getAllEvents";
import { getOwnInvitationState } from "./routers/events/getOwnInvitationState";
import { getPublishableDiscordChannels } from "./routers/events/getPublishableDiscordChannels";
import { getUsableEventTemplates } from "./routers/events/getUsableEventTemplates";
import { listFriends } from "./routers/friendList/listFriends";
import { watchCurrentStates as watchFriendListCurrentStates } from "./routers/friendList/watchCurrentStates";
import { listGroupCandidates as listGameMfdGroupCandidates } from "./routers/gameMfd/listGroupCandidates";
import { watchCurrentStates as watchGameMfdCurrentStates } from "./routers/gameMfd/watchCurrentStates";
import { watchGroupStates as watchGameMfdGroupStates } from "./routers/gameMfd/watchGroupStates";
import { listOwners as listGameTelemetryInspectorOwners } from "./routers/gameTelemetryInspector/listOwners";
import { readFieldHistory } from "./routers/gameTelemetryInspector/readFieldHistory";
import { watchCurrentStates as watchGameTelemetryInspectorCurrentStates } from "./routers/gameTelemetryInspector/watchCurrentStates";
import { watchCurrentStates as watchLineupCurrentStates } from "./routers/lineupLiveStatus/watchCurrentStates";
import { listSharingOwners as listLogAnalyzerSharingOwners } from "./routers/logAnalyzer/listSharingOwners";
import { readEntries as readLogAnalyzerEntries } from "./routers/logAnalyzer/readEntries";
import { renewWatchLease as renewLogAnalyzerWatchLease } from "./routers/logAnalyzer/renewWatchLease";
import { getManufacturerById } from "./routers/manufacturer/getById";
import { getSeriesByManufacturerId } from "./routers/manufacturer/getSeriesByManufacturerId";
import { list as listOnSiteNotifications } from "./routers/onSiteNotifications/list";
import { unreadCount as countUnreadOnSiteNotifications } from "./routers/onSiteNotifications/unreadCount";
import { endWatchLease } from "./routers/remoteControlProgram/endWatchLease";
import { getSharingPopover } from "./routers/remoteControlProgram/getSharingPopover";
import { listActionRequests } from "./routers/remoteControlProgram/listActionRequests";
import { listOwnRuntimes } from "./routers/remoteControlProgram/listOwnRuntimes";
import { listShareableEvents } from "./routers/remoteControlProgram/listShareableEvents";
import { readOwnLatestRawFrame } from "./routers/remoteControlProgram/readOwnLatestRawFrame";
import { requestGameAction } from "./routers/remoteControlProgram/requestGameAction";
import { getAssignableRoles } from "./routers/roles/getAssignableRoles";
import { getRolesForSalaries } from "./routers/silc/getRolesForSalaries";
import { search as searchSpynet } from "./routers/spynet/search";
import { getAssumableUsers } from "./routers/users/getAssumableUsers";
import { getAll as getAllVariants } from "./routers/variant/getAll";
import { getById as getVariantById } from "./routers/variant/getById";
import { getDetailById as getVariantDetailById } from "./routers/variant/getDetailById";
import { getLinkablePages } from "./routers/wiki/getLinkablePages";
import { getPageDetails } from "./routers/wiki/getPageDetails";
import { getPageIndex } from "./routers/wiki/getPageIndex";
import { getPageTargets } from "./routers/wiki/getPageTargets";
import { getRoleCitizens } from "./routers/wiki/getRoleCitizens";
import { getTags } from "./routers/wiki/getTags";
import { search } from "./routers/wiki/search";
import { createCallerFactory, createTRPCRouter } from "./trpc";

export const appRouter = createTRPCRouter({
  ai: createTRPCRouter({
    getRoleNameSuggestions,
  }),
  auecWallet: createTRPCRouter({
    listGameEnvironments: listAuecWalletGameEnvironments,
    listOwners: listAuecWalletOwners,
    listPatches: listAuecWalletPatches,
    readBalance: readAuecWalletBalance,
    readLogEntries: readAuecWalletLogEntries,
  }),
  citizens: createTRPCRouter({
    getAllCitizens,
    getCitizenById,
    getCitizensGroupedByVisibleRoles,
  }),
  citizenLog: createTRPCRouter({
    getHistory,
  }),
  events: createTRPCRouter({
    getAddableParticipants,
    getAllEvents,
    getOwnInvitationState,
    getPublishableDiscordChannels,
    getUsableEventTemplates,
  }),
  friendList: createTRPCRouter({
    listFriends,
    watchCurrentStates: watchFriendListCurrentStates,
  }),
  gameMfd: createTRPCRouter({
    listGroupCandidates: listGameMfdGroupCandidates,
    watchCurrentStates: watchGameMfdCurrentStates,
    watchGroupStates: watchGameMfdGroupStates,
  }),
  gameTelemetryInspector: createTRPCRouter({
    listOwners: listGameTelemetryInspectorOwners,
    readFieldHistory,
    watchCurrentStates: watchGameTelemetryInspectorCurrentStates,
  }),
  lineupLiveStatus: createTRPCRouter({
    watchCurrentStates: watchLineupCurrentStates,
  }),
  logAnalyzer: createTRPCRouter({
    listSharingOwners: listLogAnalyzerSharingOwners,
    readEntries: readLogAnalyzerEntries,
    renewWatchLease: renewLogAnalyzerWatchLease,
  }),
  manufacturer: createTRPCRouter({
    getById: getManufacturerById,
    getSeriesByManufacturerId,
  }),
  onSiteNotifications: createTRPCRouter({
    list: listOnSiteNotifications,
    unreadCount: countUnreadOnSiteNotifications,
  }),
  remoteControlProgram: createTRPCRouter({
    endWatchLease,
    getSharingPopover,
    listActionRequests,
    listOwnRuntimes,
    listShareableEvents,
    readOwnLatestRawFrame,
    requestGameAction,
  }),
  roles: createTRPCRouter({
    getAssignableRoles,
  }),
  silc: createTRPCRouter({
    getRolesForSalaries,
  }),
  spynet: createTRPCRouter({
    search: searchSpynet,
  }),
  users: createTRPCRouter({
    getAssumableUsers,
  }),
  variant: createTRPCRouter({
    getAll: getAllVariants,
    getById: getVariantById,
    getDetailById: getVariantDetailById,
  }),
  wiki: createTRPCRouter({
    getLinkablePages,
    getPageDetails,
    getPageIndex,
    getPageTargets,
    getRoleCitizens,
    getTags,
    search,
  }),
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
