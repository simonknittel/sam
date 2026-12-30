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
import { listGroupCandidates as listGameMfdGroupCandidates } from "./routers/gameMfd/listGroupCandidates";
import { listOwners as listGameTelemetryInspectorOwners } from "./routers/gameTelemetryInspector/listOwners";
import { readFieldHistory } from "./routers/gameTelemetryInspector/readFieldHistory";
import { listSharingOwners as listLogAnalyzerSharingOwners } from "./routers/logAnalyzer/listSharingOwners";
import { readEntries as readLogAnalyzerEntries } from "./routers/logAnalyzer/readEntries";
import { renewWatchLease as renewLogAnalyzerWatchLease } from "./routers/logAnalyzer/renewWatchLease";
import { getManufacturerById } from "./routers/manufacturer/getById";
import { getSeriesByManufacturerId } from "./routers/manufacturer/getSeriesByManufacturerId";
import { list as listOnSiteNotifications } from "./routers/onSiteNotifications/list";
import { unreadCount as countUnreadOnSiteNotifications } from "./routers/onSiteNotifications/unreadCount";
import { endWatchLease } from "./routers/remoteControlProgram/endWatchLease";
import { getDesktopCompanionSignIns } from "./routers/remoteControlProgram/getDesktopCompanionSignIns";
import { getSharingPopover } from "./routers/remoteControlProgram/getSharingPopover";
import { listActionRequests } from "./routers/remoteControlProgram/listActionRequests";
import { listOwnRuntimes } from "./routers/remoteControlProgram/listOwnRuntimes";
import { listShareableEvents } from "./routers/remoteControlProgram/listShareableEvents";
import { readOwnLatestRawFrame } from "./routers/remoteControlProgram/readOwnLatestRawFrame";
import { requestGameAction } from "./routers/remoteControlProgram/requestGameAction";
import { watchCurrentStates } from "./routers/remoteControlProgram/watchCurrentStates";
import { getAssignableRoles } from "./routers/roles/getAssignableRoles";
import { find as findSearchHits } from "./routers/search/find";
import { listTypes as listSearchTypes } from "./routers/search/listTypes";
import { recordFinished as recordFinishedSearch } from "./routers/search/recordFinished";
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
  }),
  gameMfd: createTRPCRouter({
    listGroupCandidates: listGameMfdGroupCandidates,
  }),
  gameTelemetryInspector: createTRPCRouter({
    listOwners: listGameTelemetryInspectorOwners,
    readFieldHistory,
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
    getDesktopCompanionSignIns,
    getSharingPopover,
    listActionRequests,
    listOwnRuntimes,
    listShareableEvents,
    readOwnLatestRawFrame,
    requestGameAction,
    watchCurrentStates,
  }),
  roles: createTRPCRouter({
    getAssignableRoles,
  }),
  silc: createTRPCRouter({
    getRolesForSalaries,
  }),
  search: createTRPCRouter({
    find: findSearchHits,
    listTypes: listSearchTypes,
    recordFinished: recordFinishedSearch,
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
