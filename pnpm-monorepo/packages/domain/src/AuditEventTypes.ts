import type { EventPositionRoleMatch } from "@sam-monorepo/database/browser";
import type { AccessGranteeKind } from "./access/accessGrantee.js";
import type { AccessItemKind } from "./access/accessItemKind.js";
import type { AccessLevel } from "./access/accessLevel.js";
import type { FavoriteSubject } from "./favorites/FavoriteSubject.js";
import type { WebPushPruneReason } from "./notifications/webPushPruneReason.js";
import type { ReadAuditEventType } from "./readAuditEventTypes.js";
import type { ReadMarkerSubject } from "./readMarkers/ReadMarkerSubject.js";
import type { ActionRequesterKind } from "./remoteControlProgram/actionRequests.js";
import type { CapabilityId } from "./remoteControlProgram/catalog.js";
import type { GameActionName } from "./remoteControlProgram/gameActions.js";
import type {
  GranteeKind,
  GrantOperation,
} from "./remoteControlProgram/grantAccess.js";
import type { ActionResult } from "./remoteControlProgram/protocol.js";
import type { SettingScope, SettingValue } from "./settings/settingTypes.js";

/**
 * The system log is immutable: event type definitions are only ever added —
 * never modified — with newer payload shapes introduced as V2/V3 types.
 */
export enum AuditEventType {
  USER_LOGIN = "USER_LOGIN",
  /** @deprecated Superseded by USER_LOGIN_V3 (adds the Discord two-factor authentication) */
  USER_LOGIN_V2 = "USER_LOGIN_V2",
  USER_LOGIN_V3 = "USER_LOGIN_V3",
  USER_LOGOUT = "USER_LOGOUT",
  USER_SESSION_DELETED = "USER_SESSION_DELETED",
  EXPIRED_AUTHENTICATION_RECORDS_PURGED = "EXPIRED_AUTHENTICATION_RECORDS_PURGED",
  USER_FIRST_VISIT_OF_THE_DAY = "USER_FIRST_VISIT_OF_THE_DAY",
  USER_FIRST_VISIT_OF_THE_DAY_V2 = "USER_FIRST_VISIT_OF_THE_DAY_V2",
  /** @deprecated Superseded by SHIP_CREATED_V2 (ownerId became a citizen id) */
  SHIP_CREATED = "SHIP_CREATED",
  /** @deprecated Superseded by SHIP_UPDATED_V2 (ownerId became a citizen id) */
  SHIP_UPDATED = "SHIP_UPDATED",
  /** @deprecated Superseded by SHIP_DELETED_V2 (ownerId became a citizen id) */
  SHIP_DELETED = "SHIP_DELETED",
  /** @deprecated Superseded by SHIP_CREATED_V3 (adds the acquisition source and the note) */
  SHIP_CREATED_V2 = "SHIP_CREATED_V2",
  /** @deprecated Superseded by SHIP_UPDATED_V3 (adds the acquisition source and the note) */
  SHIP_UPDATED_V2 = "SHIP_UPDATED_V2",
  SHIP_DELETED_V2 = "SHIP_DELETED_V2",
  SHIP_CREATED_V3 = "SHIP_CREATED_V3",
  SHIP_UPDATED_V3 = "SHIP_UPDATED_V3",
  VARIANT_CREATED = "VARIANT_CREATED",
  /** @deprecated Superseded by VARIANT_CREATED_V3 (adds the wiki page link) */
  VARIANT_CREATED_V2 = "VARIANT_CREATED_V2",
  /** @deprecated Superseded by VARIANT_CREATED_V4 (adds the store price) */
  VARIANT_CREATED_V3 = "VARIANT_CREATED_V3",
  VARIANT_CREATED_V4 = "VARIANT_CREATED_V4",
  VARIANT_UPDATED = "VARIANT_UPDATED",
  /** @deprecated Superseded by VARIANT_UPDATED_V3 (adds the wiki page link) */
  VARIANT_UPDATED_V2 = "VARIANT_UPDATED_V2",
  /** @deprecated Superseded by VARIANT_UPDATED_V4 (adds the store price) */
  VARIANT_UPDATED_V3 = "VARIANT_UPDATED_V3",
  VARIANT_UPDATED_V4 = "VARIANT_UPDATED_V4",
  VARIANT_DELETED = "VARIANT_DELETED",
  SERIES_UPDATED = "SERIES_UPDATED",
  SERIES_DELETED = "SERIES_DELETED",
  MANUFACTURER_UPDATED = "MANUFACTURER_UPDATED",
  MANUFACTURER_DELETED = "MANUFACTURER_DELETED",
  WEB_PUSH_SUBSCRIBED = "WEB_PUSH_SUBSCRIBED",
  /** @deprecated No longer written: the citizen deletes each subscription alone (WEB_PUSH_SUBSCRIPTION_DELETED) */
  WEB_PUSH_UNSUBSCRIBED = "WEB_PUSH_UNSUBSCRIBED",
  WEB_PUSH_SUBSCRIPTION_DELETED = "WEB_PUSH_SUBSCRIPTION_DELETED",
  ROLE_CREATED = "ROLE_CREATED",
  ROLE_UPDATED = "ROLE_UPDATED",
  ROLE_UPDATED_V2 = "ROLE_UPDATED_V2",
  /** @deprecated Superseded by ROLE_UPDATED_V4 (adds the levels) */
  ROLE_UPDATED_V3 = "ROLE_UPDATED_V3",
  ROLE_UPDATED_V4 = "ROLE_UPDATED_V4",
  ROLE_DELETED = "ROLE_DELETED",
  ROLE_PERMISSIONS_UPDATED = "ROLE_PERMISSIONS_UPDATED",
  ROLE_PERMISSION_TOGGLED = "ROLE_PERMISSION_TOGGLED",
  ROLE_INHERITANCE_UPDATED = "ROLE_INHERITANCE_UPDATED",
  ROLE_INHERITANCE_TOGGLED = "ROLE_INHERITANCE_TOGGLED",
  ROLE_INHERITING_ROLES_UPDATED = "ROLE_INHERITING_ROLES_UPDATED",
  ROLE_ASSIGNMENTS_UPDATED = "ROLE_ASSIGNMENTS_UPDATED",
  ROLE_ASSIGNMENT_DELETED = "ROLE_ASSIGNMENT_DELETED",
  ROLE_ASSIGNMENT_LEVEL_INCREASED = "ROLE_ASSIGNMENT_LEVEL_INCREASED",
  ROLE_ASSIGNMENT_LEVEL_DECREASED = "ROLE_ASSIGNMENT_LEVEL_DECREASED",
  ROLE_AUTO_ASSIGNED = "ROLE_AUTO_ASSIGNED",
  ROLE_AUTO_REMOVED = "ROLE_AUTO_REMOVED",
  SILC_TRANSACTION_CREATED = "SILC_TRANSACTION_CREATED",
  SILC_TRANSACTION_UPDATED = "SILC_TRANSACTION_UPDATED",
  SILC_TRANSACTION_DELETED = "SILC_TRANSACTION_DELETED",
  SALARY_CONFIG_UPDATED = "SALARY_CONFIG_UPDATED",
  PENALTY_ENTRY_CREATED = "PENALTY_ENTRY_CREATED",
  PENALTY_ENTRY_DELETED = "PENALTY_ENTRY_DELETED",
  PROFIT_CYCLE_CREATED = "PROFIT_CYCLE_CREATED",
  PROFIT_CYCLE_COLLECTION_ENDED = "PROFIT_CYCLE_COLLECTION_ENDED",
  PROFIT_CYCLE_PAYOUT_STARTED = "PROFIT_CYCLE_PAYOUT_STARTED",
  PROFIT_CYCLE_PAYOUT_ENDED = "PROFIT_CYCLE_PAYOUT_ENDED",
  PROFIT_CYCLE_PARTICIPANT_UPDATED = "PROFIT_CYCLE_PARTICIPANT_UPDATED",
  PROFIT_DISTRIBUTION_MY_ACCEPTED_TOGGLED = "PROFIT_DISTRIBUTION_MY_ACCEPTED_TOGGLED",
  PROFIT_DISTRIBUTION_MY_CEDED_TOGGLED = "PROFIT_DISTRIBUTION_MY_CEDED_TOGGLED",
  TASK_CREATED = "TASK_CREATED",
  /** @deprecated Superseded by TASK_COMPLETED_V2 (adds the completion and the progress of the task) */
  TASK_COMPLETED = "TASK_COMPLETED",
  TASK_COMPLETED_V2 = "TASK_COMPLETED_V2",
  TASK_COMPLETION_DELETED = "TASK_COMPLETION_DELETED",
  TASK_DELETED = "TASK_DELETED",
  TASK_CANCELLED = "TASK_CANCELLED",
  TASK_ASSIGNMENTS_UPDATED = "TASK_ASSIGNMENTS_UPDATED",
  TASK_TITLE_UPDATED = "TASK_TITLE_UPDATED",
  TASK_DESCRIPTION_UPDATED = "TASK_DESCRIPTION_UPDATED",
  TASK_EXPIRES_AT_UPDATED = "TASK_EXPIRES_AT_UPDATED",
  TASK_REPEATABLE_UPDATED = "TASK_REPEATABLE_UPDATED",
  TASK_REQUIRED_ROLES_UPDATED = "TASK_REQUIRED_ROLES_UPDATED",
  TASK_REWARD_TEXT_UPDATED = "TASK_REWARD_TEXT_UPDATED",
  /** @deprecated The reward type SILC (paid by the creator of the task) was removed */
  TASK_REWARD_SILC_UPDATED = "TASK_REWARD_SILC_UPDATED",
  TASK_REWARD_NEW_SILC_UPDATED = "TASK_REWARD_NEW_SILC_UPDATED",
  TASK_SELF_ASSIGNMENT_CREATED = "TASK_SELF_ASSIGNMENT_CREATED",
  TASK_SELF_ASSIGNMENT_DELETED = "TASK_SELF_ASSIGNMENT_DELETED",
  /** @deprecated Superseded by EVENT_POSITION_CREATED_V2 (adds the required roles) */
  EVENT_POSITION_CREATED = "EVENT_POSITION_CREATED",
  EVENT_POSITION_CREATED_V2 = "EVENT_POSITION_CREATED_V2",
  EVENT_POSITION_UPDATED = "EVENT_POSITION_UPDATED",
  /** @deprecated Superseded by EVENT_POSITION_UPDATED_V3 (adds the option "Live-Status anzeigen") */
  EVENT_POSITION_UPDATED_V2 = "EVENT_POSITION_UPDATED_V2",
  EVENT_POSITION_UPDATED_V3 = "EVENT_POSITION_UPDATED_V3",
  EVENT_POSITION_DELETED = "EVENT_POSITION_DELETED",
  /** @deprecated Superseded by ACCESS_GRANTS_REPLACED (the grants of all item kinds) */
  EVENT_MANAGERS_ASSIGNED = "EVENT_MANAGERS_ASSIGNED",
  /** @deprecated Superseded by ACCESS_GRANTS_REPLACED (the grants of all item kinds) */
  EVENT_MANAGER_REMOVED = "EVENT_MANAGER_REMOVED",
  EVENT_LINEUP_STATUS_CHANGED = "EVENT_LINEUP_STATUS_CHANGED",
  EVENT_PARTICIPATION_STATUS_CHANGED = "EVENT_PARTICIPATION_STATUS_CHANGED",
  EVENT_BRIEFING_UPDATE_ANNOUNCED = "EVENT_BRIEFING_UPDATE_ANNOUNCED",
  EVENT_LINEUP_ORDER_CHANGED = "EVENT_LINEUP_ORDER_CHANGED",
  EVENT_POSITION_CITIZEN_ASSIGNED = "EVENT_POSITION_CITIZEN_ASSIGNED",
  EVENT_POSITION_CITIZEN_REMOVED = "EVENT_POSITION_CITIZEN_REMOVED",
  EVENT_POSITION_NAME_UPDATED = "EVENT_POSITION_NAME_UPDATED",
  EVENT_POSITION_APPLICATION_CREATED = "EVENT_POSITION_APPLICATION_CREATED",
  EVENT_POSITION_APPLICATION_DELETED = "EVENT_POSITION_APPLICATION_DELETED",
  EVENT_LINEUP_COPIED = "EVENT_LINEUP_COPIED",
  EVENT_POSITION_COPIED = "EVENT_POSITION_COPIED",
  /** @deprecated Superseded by EVENT_TEMPLATE_POSITION_CREATED_V2 (adds the required roles) */
  EVENT_TEMPLATE_POSITION_CREATED = "EVENT_TEMPLATE_POSITION_CREATED",
  EVENT_TEMPLATE_POSITION_CREATED_V2 = "EVENT_TEMPLATE_POSITION_CREATED_V2",
  /** @deprecated Superseded by EVENT_TEMPLATE_POSITION_UPDATED_V2 (adds the option "Live-Status anzeigen") */
  EVENT_TEMPLATE_POSITION_UPDATED = "EVENT_TEMPLATE_POSITION_UPDATED",
  EVENT_TEMPLATE_POSITION_UPDATED_V2 = "EVENT_TEMPLATE_POSITION_UPDATED_V2",
  EVENT_TEMPLATE_POSITION_NAME_UPDATED = "EVENT_TEMPLATE_POSITION_NAME_UPDATED",
  EVENT_TEMPLATE_POSITION_DELETED = "EVENT_TEMPLATE_POSITION_DELETED",
  EVENT_TEMPLATE_LINEUP_ORDER_CHANGED = "EVENT_TEMPLATE_LINEUP_ORDER_CHANGED",
  /**
   * Pasting a position where at least one side is a template. Event-to-event
   * pastes keep emitting EVENT_POSITION_COPIED unchanged.
   */
  EVENT_TEMPLATE_POSITION_COPIED = "EVENT_TEMPLATE_POSITION_COPIED",
  EVENT_TEMPLATE_CREATED = "EVENT_TEMPLATE_CREATED",
  /** @deprecated Superseded by EVENT_TEMPLATE_UPDATED_V2 (adds the participation switch) */
  EVENT_TEMPLATE_UPDATED = "EVENT_TEMPLATE_UPDATED",
  /** @deprecated Superseded by EVENT_TEMPLATE_UPDATED_V3 (adds the application switch) */
  EVENT_TEMPLATE_UPDATED_V2 = "EVENT_TEMPLATE_UPDATED_V2",
  EVENT_TEMPLATE_UPDATED_V3 = "EVENT_TEMPLATE_UPDATED_V3",
  EVENT_TEMPLATE_DUPLICATED = "EVENT_TEMPLATE_DUPLICATED",
  EVENT_TEMPLATE_CREATED_FROM_EVENT = "EVENT_TEMPLATE_CREATED_FROM_EVENT",
  EVENT_TEMPLATE_DELETED = "EVENT_TEMPLATE_DELETED",
  EVENT_TEMPLATE_RESTORED = "EVENT_TEMPLATE_RESTORED",
  /** @deprecated Superseded by ACCESS_GRANTS_REPLACED (the grants of all item kinds) */
  EVENT_TEMPLATE_ROLE_ACCESS_UPDATED = "EVENT_TEMPLATE_ROLE_ACCESS_UPDATED",
  /** @deprecated Superseded by ACCESS_OWNER_TRANSFERRED (the owners of all item kinds) */
  EVENT_TEMPLATE_OWNERSHIP_TRANSFERRED = "EVENT_TEMPLATE_OWNERSHIP_TRANSFERRED",
  /** The grants of an event template, a wiki page, an event or a task */
  ACCESS_GRANTS_REPLACED = "ACCESS_GRANTS_REPLACED",
  /** The owner of an event template, a wiki page, an event or a task */
  ACCESS_OWNER_TRANSFERRED = "ACCESS_OWNER_TRANSFERRED",
  EVENT_CREATED_FROM_TEMPLATE = "EVENT_CREATED_FROM_TEMPLATE",
  CITIZEN_CREATED = "CITIZEN_CREATED",
  CITIZEN_DELETED = "CITIZEN_DELETED",
  ENTITY_LOG_CREATED = "ENTITY_LOG_CREATED",
  ENTITY_LOG_UPDATED = "ENTITY_LOG_UPDATED",
  ENTITY_LOG_DELETED = "ENTITY_LOG_DELETED",
  ORGANIZATION_CREATED = "ORGANIZATION_CREATED",
  ORGANIZATION_MEMBERSHIP_CREATED = "ORGANIZATION_MEMBERSHIP_CREATED",
  ORGANIZATION_MEMBERSHIP_REMOVED = "ORGANIZATION_MEMBERSHIP_REMOVED",
  ORGANIZATION_MEMBERSHIP_CONFIRMED = "ORGANIZATION_MEMBERSHIP_CONFIRMED",
  CLASSIFICATION_LEVEL_CREATED = "CLASSIFICATION_LEVEL_CREATED",
  CLASSIFICATION_LEVEL_UPDATED = "CLASSIFICATION_LEVEL_UPDATED",
  CLASSIFICATION_LEVEL_DELETED = "CLASSIFICATION_LEVEL_DELETED",
  NOTE_TYPE_CREATED = "NOTE_TYPE_CREATED",
  NOTE_TYPE_UPDATED = "NOTE_TYPE_UPDATED",
  NOTE_TYPE_DELETED = "NOTE_TYPE_DELETED",
  UPLOAD_CREATED = "UPLOAD_CREATED",
  RESOURCE_IMAGE_ASSIGNED = "RESOURCE_IMAGE_ASSIGNED",
  EMAIL_VERIFIED = "EMAIL_VERIFIED",
  EMAIL_CONFIRMATION_REQUESTED = "EMAIL_CONFIRMATION_REQUESTED",
  EMAIL_VERIFIED_VIA_TOKEN = "EMAIL_VERIFIED_VIA_TOKEN",
  USER_BANNED = "USER_BANNED",
  USER_UNBANNED = "USER_UNBANNED",
  USER_LOGIN_BLOCKED = "USER_LOGIN_BLOCKED",
  WIKI_PAGE_CREATED = "WIKI_PAGE_CREATED",
  WIKI_PAGE_UPDATED = "WIKI_PAGE_UPDATED",
  WIKI_PAGE_RENAMED = "WIKI_PAGE_RENAMED",
  WIKI_PAGE_MOVED = "WIKI_PAGE_MOVED",
  WIKI_PAGE_DUPLICATED = "WIKI_PAGE_DUPLICATED",
  WIKI_PAGE_COPIED = "WIKI_PAGE_COPIED",
  /** @deprecated Superseded by WIKI_PAGE_PERMISSIONS_UPDATED_V2 (the grants with the citizens) */
  WIKI_PAGE_PERMISSIONS_UPDATED = "WIKI_PAGE_PERMISSIONS_UPDATED",
  WIKI_PAGE_PERMISSIONS_UPDATED_V2 = "WIKI_PAGE_PERMISSIONS_UPDATED_V2",
  /** @deprecated Superseded by WIKI_PAGE_EVENT_SCOPES_UPDATED_V2 (the audiences of the dialog) */
  WIKI_PAGE_EVENT_SCOPES_UPDATED = "WIKI_PAGE_EVENT_SCOPES_UPDATED",
  WIKI_PAGE_EVENT_SCOPES_UPDATED_V2 = "WIKI_PAGE_EVENT_SCOPES_UPDATED_V2",
  /** @deprecated Superseded by WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2 (the audiences of the dialog) */
  WIKI_PAGE_TEMPLATE_SCOPES_UPDATED = "WIKI_PAGE_TEMPLATE_SCOPES_UPDATED",
  WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2 = "WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2",
  WIKI_PAGE_ROLE_ACCESS_PRUNED = "WIKI_PAGE_ROLE_ACCESS_PRUNED",
  WIKI_PAGE_PERMISSIONS_RESET_BY_MOVE = "WIKI_PAGE_PERMISSIONS_RESET_BY_MOVE",
  WIKI_PAGE_OWNERSHIP_TRANSFERRED = "WIKI_PAGE_OWNERSHIP_TRANSFERRED",
  WIKI_PAGE_DELETED = "WIKI_PAGE_DELETED",
  WIKI_PAGE_RESTORED = "WIKI_PAGE_RESTORED",
  WIKI_PAGE_DESTROYED = "WIKI_PAGE_DESTROYED",
  /** @deprecated Superseded by SETTING_UPDATED (the wiki settings moved to the Setting table) */
  WIKI_SETTINGS_UPDATED = "WIKI_SETTINGS_UPDATED",
  WIKI_PAGE_REPORTED = "WIKI_PAGE_REPORTED",
  WIKI_PAGE_REPORT_RESOLVED = "WIKI_PAGE_REPORT_RESOLVED",
  WIKI_PAGE_SNAPSHOT_RESTORED = "WIKI_PAGE_SNAPSHOT_RESTORED",
  WIKI_PAGE_CONTENT_IMPORTED = "WIKI_PAGE_CONTENT_IMPORTED",
  WIKI_PAGE_SIDEBAR_MODE_UPDATED = "WIKI_PAGE_SIDEBAR_MODE_UPDATED",
  WIKI_PAGE_TAGS_UPDATED = "WIKI_PAGE_TAGS_UPDATED",
  WIKI_PAGE_ICON_UPDATED = "WIKI_PAGE_ICON_UPDATED",
  /** @deprecated Superseded by FAVORITE_UPDATED (one type for all favorites) */
  WIKI_PAGE_FAVORITE_ADDED = "WIKI_PAGE_FAVORITE_ADDED",
  /** @deprecated Superseded by FAVORITE_UPDATED (one type for all favorites) */
  WIKI_PAGE_FAVORITE_REMOVED = "WIKI_PAGE_FAVORITE_REMOVED",
  WIKI_PAGE_VISITED = "WIKI_PAGE_VISITED",
  WIKI_CITIZEN_MENTIONS_SWEPT = "WIKI_CITIZEN_MENTIONS_SWEPT",
  TRASHED_WIKI_PAGES_PURGED = "TRASHED_WIKI_PAGES_PURGED",
  ORPHANED_WIKI_TAGS_PURGED = "ORPHANED_WIKI_TAGS_PURGED",
  MANUFACTURER_CREATED = "MANUFACTURER_CREATED",
  SERIES_CREATED = "SERIES_CREATED",
  ENTITY_LOG_CONFIRMED = "ENTITY_LOG_CONFIRMED",
  CAREER_FLOW_UPDATED = "CAREER_FLOW_UPDATED",
  CAREER_FLOW_CREATED = "CAREER_FLOW_CREATED",
  CAREER_FLOW_DUPLICATED = "CAREER_FLOW_DUPLICATED",
  CAREER_FLOW_RENAMED = "CAREER_FLOW_RENAMED",
  CAREER_FLOWS_REORDERED = "CAREER_FLOWS_REORDERED",
  CAREER_FLOW_DELETED = "CAREER_FLOW_DELETED",
  CAREER_FLOW_RESTORED = "CAREER_FLOW_RESTORED",
  CAREER_FLOW_ROLE_ACCESS_UPDATED = "CAREER_FLOW_ROLE_ACCESS_UPDATED",
  /** @deprecated Superseded by SETTING_UPDATED (the Human Resources roles moved to the Setting table) */
  IAM_SETTING_UPDATED = "IAM_SETTING_UPDATED",
  /** @deprecated Superseded by SETTING_UPDATED (the aUEC conversion rate moved to the Setting table) */
  SILC_SETTING_UPDATED = "SILC_SETTING_UPDATED",
  /** @deprecated Superseded by SILC_ALL_EXPIRED_V2 (adds the negative balances that were booked to 0) */
  SILC_ALL_EXPIRED = "SILC_ALL_EXPIRED",
  SILC_ALL_EXPIRED_V2 = "SILC_ALL_EXPIRED_V2",
  SILC_BALANCES_REFRESHED = "SILC_BALANCES_REFRESHED",
  ROLE_SALARIES_DISBURSED = "ROLE_SALARIES_DISBURSED",
  /** @deprecated Superseded by SETTING_UPDATED (the notification switches moved to the Setting table) */
  NOTIFICATION_SETTINGS_UPDATED = "NOTIFICATION_SETTINGS_UPDATED",
  ON_SITE_NOTIFICATIONS_CREATED = "ON_SITE_NOTIFICATIONS_CREATED",
  ON_SITE_NOTIFICATIONS_READ = "ON_SITE_NOTIFICATIONS_READ",
  ON_SITE_NOTIFICATIONS_ALL_READ = "ON_SITE_NOTIFICATIONS_ALL_READ",
  ON_SITE_NOTIFICATION_UNREAD = "ON_SITE_NOTIFICATION_UNREAD",
  ON_SITE_NOTIFICATION_ARCHIVED = "ON_SITE_NOTIFICATION_ARCHIVED",
  ON_SITE_NOTIFICATIONS_READ_ARCHIVED = "ON_SITE_NOTIFICATIONS_READ_ARCHIVED",
  ON_SITE_NOTIFICATION_UNARCHIVED = "ON_SITE_NOTIFICATION_UNARCHIVED",
  IRRELEVANT_ON_SITE_NOTIFICATIONS_ARCHIVED = "IRRELEVANT_ON_SITE_NOTIFICATIONS_ARCHIVED",
  /** @deprecated Superseded by WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2 (adds each deleted subscription) */
  WEB_PUSH_SUBSCRIPTIONS_PRUNED = "WEB_PUSH_SUBSCRIPTIONS_PRUNED",
  WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2 = "WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2",
  /** @deprecated Superseded by READ_MARKERS_CREATED (the changelog entries became a subject of the read markers) */
  CHANGELOG_ENTRIES_SEEN = "CHANGELOG_ENTRIES_SEEN",
  UNUSED_UPLOADS_DELETED = "UNUSED_UPLOADS_DELETED",
  /** @deprecated Superseded by UPLOAD_DELETED_V2 (the uploader can be unknown) */
  UPLOAD_DELETED = "UPLOAD_DELETED",
  UPLOAD_DELETED_V2 = "UPLOAD_DELETED_V2",
  EVENT_IMPORTED_FROM_DISCORD = "EVENT_IMPORTED_FROM_DISCORD",
  EVENT_UPDATED_FROM_DISCORD = "EVENT_UPDATED_FROM_DISCORD",
  EVENT_DELETED_FROM_DISCORD = "EVENT_DELETED_FROM_DISCORD",
  EVENT_PARTICIPANTS_SYNCED = "EVENT_PARTICIPANTS_SYNCED",
  EVENT_CREATED_IN_APP = "EVENT_CREATED_IN_APP",
  EVENT_UPDATED_IN_APP = "EVENT_UPDATED_IN_APP",
  EVENT_DELETED_IN_APP = "EVENT_DELETED_IN_APP",
  /** @deprecated Superseded by ACCESS_GRANTS_REPLACED (the grants of all item kinds) */
  EVENT_VISIBILITY_UPDATED = "EVENT_VISIBILITY_UPDATED",
  EVENT_PUBLISHED_TO_DISCORD = "EVENT_PUBLISHED_TO_DISCORD",
  EVENT_UNPUBLISHED_FROM_DISCORD = "EVENT_UNPUBLISHED_FROM_DISCORD",
  EVENT_DISCORD_PUBLICATION_CLEARED = "EVENT_DISCORD_PUBLICATION_CLEARED",
  EVENT_PARTICIPATION_SIGNED_UP = "EVENT_PARTICIPATION_SIGNED_UP",
  EVENT_PARTICIPATION_COMMENT_UPDATED = "EVENT_PARTICIPATION_COMMENT_UPDATED",
  EVENT_PARTICIPATION_CANCELLED = "EVENT_PARTICIPATION_CANCELLED",
  EVENT_PARTICIPANT_ADDED_BY_MANAGER = "EVENT_PARTICIPANT_ADDED_BY_MANAGER",
  EVENT_PARTICIPANT_REMOVED_BY_MANAGER = "EVENT_PARTICIPANT_REMOVED_BY_MANAGER",
  EVENT_PARTICIPANT_INVITED = "EVENT_PARTICIPANT_INVITED",
  EVENT_INVITATION_ACCEPTED = "EVENT_INVITATION_ACCEPTED",
  EVENT_INVITATION_DECLINED = "EVENT_INVITATION_DECLINED",
  EVENT_INVITATION_WITHDRAWN = "EVENT_INVITATION_WITHDRAWN",
  EVENT_APPLICATION_REQUIREMENT_CHANGED = "EVENT_APPLICATION_REQUIREMENT_CHANGED",
  EVENT_APPLICATION_CREATED = "EVENT_APPLICATION_CREATED",
  EVENT_APPLICATION_APPROVED = "EVENT_APPLICATION_APPROVED",
  EVENT_APPLICATION_DECLINED = "EVENT_APPLICATION_DECLINED",
  EVENT_APPLICATION_WITHDRAWN = "EVENT_APPLICATION_WITHDRAWN",
  CITIZENS_PER_ROLE_COUNTED = "CITIZENS_PER_ROLE_COUNTED",
  SHIPS_PER_VARIANT_COUNTED = "SHIPS_PER_VARIANT_COUNTED",
  UNIQUE_LOGINS_COUNTED = "UNIQUE_LOGINS_COUNTED",
  MCP_USAGE_COUNTED = "MCP_USAGE_COUNTED",
  FLEET_VALUE_MEASURED = "FLEET_VALUE_MEASURED",
  /** @deprecated Superseded by FAVORITE_UPDATED (one type for all favorites) */
  APP_FAVORITE_ADDED = "APP_FAVORITE_ADDED",
  /** @deprecated Superseded by FAVORITE_UPDATED (one type for all favorites) */
  APP_FAVORITE_REMOVED = "APP_FAVORITE_REMOVED",
  CITIZEN_PROFILE_UPDATED = "CITIZEN_PROFILE_UPDATED",
  BIRTHDAY_GREETINGS_SENT = "BIRTHDAY_GREETINGS_SENT",
  NEW_YEAR_GREETINGS_SENT = "NEW_YEAR_GREETINGS_SENT",
  ONBOARDING_TASK_COMPLETED = "ONBOARDING_TASK_COMPLETED",
  /** @deprecated Superseded by REMOTE_CONTROL_PROGRAM_FEED_ENTRIES_UPLOADED (the Remote Control Program counts the uploads for each runtime connection). The old Log Analyzer upload wrote this type. */
  LOG_ANALYZER_ENTRIES_UPLOADED = "LOG_ANALYZER_ENTRIES_UPLOADED",
  /** @deprecated Superseded by SETTING_UPDATED (the seasonal theme switches moved to the Setting table) */
  SEASONAL_THEME_SETTINGS_UPDATED = "SEASONAL_THEME_SETTINGS_UPDATED",
  /** @deprecated Superseded by SETTING_UPDATED (the calendar type switches moved to the Setting table) */
  CALENDAR_ENTRY_TYPE_SETTINGS_UPDATED = "CALENDAR_ENTRY_TYPE_SETTINGS_UPDATED",
  ASSUME_USER_STARTED = "ASSUME_USER_STARTED",
  ASSUME_USER_ENDED = "ASSUME_USER_ENDED",
  READ_MARKER_CREATED = "READ_MARKER_CREATED",
  CITIZEN_WELCOMED = "CITIZEN_WELCOMED",
  /** @deprecated Superseded by OAUTH_GRANT_CREATED_V2 (adds the settings of the consent) */
  OAUTH_GRANT_CREATED = "OAUTH_GRANT_CREATED",
  OAUTH_GRANT_REVOKED = "OAUTH_GRANT_REVOKED",
  OAUTH_GRANT_ADMIN_MODE_UPDATED = "OAUTH_GRANT_ADMIN_MODE_UPDATED",
  /** @deprecated Superseded by MCP_TOOL_SETTING_UPDATED_V2 (the setting moved from the user to the grant) */
  MCP_TOOL_SETTING_UPDATED = "MCP_TOOL_SETTING_UPDATED",
  /** @deprecated Superseded by OAUTH_RECORDS_PURGED_V2 (one count for all short-lived records) */
  OAUTH_RECORDS_PURGED = "OAUTH_RECORDS_PURGED",
  OAUTH_RECORDS_PURGED_V2 = "OAUTH_RECORDS_PURGED_V2",
  MANUAL_NOTIFICATION_CREATED = "MANUAL_NOTIFICATION_CREATED",
  /** @deprecated Superseded by OAUTH_GRANT_CREATED_V3 (adds the disabled tool groups) */
  OAUTH_GRANT_CREATED_V2 = "OAUTH_GRANT_CREATED_V2",
  OAUTH_GRANT_CREATED_V3 = "OAUTH_GRANT_CREATED_V3",
  OAUTH_GRANT_RENAMED = "OAUTH_GRANT_RENAMED",
  /** @deprecated Superseded by SETTING_UPDATED (the tool switches of a grant moved to the Setting table) */
  MCP_TOOL_SETTING_UPDATED_V2 = "MCP_TOOL_SETTING_UPDATED_V2",
  READ_MARKERS_CREATED = "READ_MARKERS_CREATED",
  ROLE_TAG_CREATED = "ROLE_TAG_CREATED",
  ROLE_TAG_UPDATED = "ROLE_TAG_UPDATED",
  ROLE_TAG_DELETED = "ROLE_TAG_DELETED",
  ROLE_TAG_ASSIGNMENTS_UPDATED = "ROLE_TAG_ASSIGNMENTS_UPDATED",
  /** @deprecated Superseded by REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V2 (a grant can have more than one role) */
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED",
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED",
  REMOTE_CONTROL_PROGRAM_FEED_ENTRIES_UPLOADED = "REMOTE_CONTROL_PROGRAM_FEED_ENTRIES_UPLOADED",
  /** @deprecated Superseded by REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3 (adds the event of the grantee kind "event_participants") */
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V2 = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V2",
  /** @deprecated Superseded by REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4 (adds the actions of a grant for actions) */
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3 = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3",
  REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED = "REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED",
  /** @deprecated Superseded by REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5 (adds the exceptions of the grant) */
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4 = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4",
  /** @deprecated Superseded by SETTING_UPDATED (the inbox switch moved to the Setting table) */
  INBOX_AUTO_OPEN_SETTING_UPDATED = "INBOX_AUTO_OPEN_SETTING_UPDATED",
  GAME_PATCH_CREATED = "GAME_PATCH_CREATED",
  GAME_PATCH_UPDATED = "GAME_PATCH_UPDATED",
  GAME_PATCH_DELETED = "GAME_PATCH_DELETED",
  EXTERNAL_APP_CREATED = "EXTERNAL_APP_CREATED",
  EXTERNAL_APP_UPDATED = "EXTERNAL_APP_UPDATED",
  EXTERNAL_APP_DELETED = "EXTERNAL_APP_DELETED",
  SETTING_UPDATED = "SETTING_UPDATED",
  FAVORITE_UPDATED = "FAVORITE_UPDATED",
  GAME_MFD_DASHBOARD_CREATED = "GAME_MFD_DASHBOARD_CREATED",
  GAME_MFD_DASHBOARD_UPDATED = "GAME_MFD_DASHBOARD_UPDATED",
  GAME_MFD_DASHBOARD_DUPLICATED = "GAME_MFD_DASHBOARD_DUPLICATED",
  GAME_MFD_DASHBOARD_DELETED = "GAME_MFD_DASHBOARD_DELETED",
  /** @deprecated Superseded by REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2 (adds the exceptions of the grant) */
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED",
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5 = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5",
  REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2 = "REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2",
  // The read accesses, see `READ_AUDIT_EVENT_TYPES`
  /** @deprecated Superseded by USER_READ (the tool get_user replaced get_current_user) */
  CURRENT_USER_READ = "CURRENT_USER_READ",
  USER_READ = "USER_READ",
  USERS_LISTED = "USERS_LISTED",
  CITIZEN_READ = "CITIZEN_READ",
  ORGANIZATION_READ = "ORGANIZATION_READ",
  CITIZEN_NOTES_LISTED = "CITIZEN_NOTES_LISTED",
  CITIZENS_LISTED = "CITIZENS_LISTED",
  CITIZENS_AND_ORGANIZATIONS_SEARCHED = "CITIZENS_AND_ORGANIZATIONS_SEARCHED",
  ROLE_READ = "ROLE_READ",
  ROLES_LISTED = "ROLES_LISTED",
  ROLE_TAGS_LISTED = "ROLE_TAGS_LISTED",
  PERMISSION_CATALOG_READ = "PERMISSION_CATALOG_READ",
  PENALTY_ENTRIES_LISTED = "PENALTY_ENTRIES_LISTED",
  OWN_SHIPS_LISTED = "OWN_SHIPS_LISTED",
  ORGANIZATION_FLEET_LISTED = "ORGANIZATION_FLEET_LISTED",
  SHIP_VARIANTS_SEARCHED = "SHIP_VARIANTS_SEARCHED",
  SHIP_VARIANT_READ = "SHIP_VARIANT_READ",
  SHIP_MANUFACTURERS_LISTED = "SHIP_MANUFACTURERS_LISTED",
  WIKI_PAGE_READ = "WIKI_PAGE_READ",
  WIKI_PAGES_LISTED = "WIKI_PAGES_LISTED",
  WIKI_SEARCHED = "WIKI_SEARCHED",
  EVENT_READ = "EVENT_READ",
  EVENTS_LISTED = "EVENTS_LISTED",
  EVENT_LINEUP_READ = "EVENT_LINEUP_READ",
  TASK_READ = "TASK_READ",
  TASKS_LISTED = "TASKS_LISTED",
  MANUAL_NOTIFICATIONS_LISTED = "MANUAL_NOTIFICATIONS_LISTED",
  OWN_NOTIFICATIONS_LISTED = "OWN_NOTIFICATIONS_LISTED",
  CHANGELOG_ENTRIES_LISTED = "CHANGELOG_ENTRIES_LISTED",
  AUDIT_EVENTS_LISTED = "AUDIT_EVENTS_LISTED",
  STATISTICS_LISTED = "STATISTICS_LISTED",
  STATISTIC_READ = "STATISTIC_READ",
  GAME_PATCHES_LISTED = "GAME_PATCHES_LISTED",
  EXTERNAL_APPS_LISTED = "EXTERNAL_APPS_LISTED",
  GAME_MFD_DASHBOARDS_LISTED = "GAME_MFD_DASHBOARDS_LISTED",
  GAME_MFD_DASHBOARD_READ = "GAME_MFD_DASHBOARD_READ",
  GAME_MFD_CATALOG_READ = "GAME_MFD_CATALOG_READ",
  CONTENT_SEARCHED = "CONTENT_SEARCHED",
}

/** A type alias for the same reason as `WikiPageAuditScope` */
type AuditJsonValue =
  | string
  | number
  | boolean
  | null
  | AuditJsonValue[]
  | { [key: string]: AuditJsonValue };

/**
 * The payload of all read accesses. `arguments` holds the query parameters
 * after the validation, with the default values. The result of the read stays
 * out of the log.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- See `WikiPageAuditScope`
type ReadAuditEventData = {
  arguments: Record<string, AuditJsonValue>;
};

/**
 * Wiki page audit payloads carry the owning event's id so event wiki rows
 * stay attributable after the event (and its pages) are cascade-deleted.
 * Absent for the pages of the global wiki and of the event templates.
 *
 * A type alias, not an interface: Prisma accepts a payload as a JSON value
 * only if its type has an implicit index signature, and an interface has none.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- See above
type WikiPageAuditScope = {
  eventId?: string;
};

/**
 * A grant in the system log (see `toAuditAccessGrants()`). The id of the
 * grantee kind is set, the others are null.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- See `WikiPageAuditScope`
export type AuditAccessGrant = {
  granteeKind: AccessGranteeKind;
  citizenId: string | null;
  roleId: string | null;
  positionId: string | null;
  level: AccessLevel;
};

/**
 * The settings of an external app in the system log. The log is immutable: a
 * new feature or a changed field needs a new version of the event types.
 */
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- See `WikiPageAuditScope`
export type AuditExternalApp = {
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  tags: string[];
  isFeatured: boolean;
  isPublished: boolean;
  /** The upload of the screenshot */
  imageId: string | null;
  /** Null: the feature is off */
  iframe: {
    allow: string | null;
    sandbox: string | null;
    /** Null: the app gets no token */
    token: { audience: string; permissionResources: string[] } | null;
    /** In the order of the tabs. The start page has an empty slug. */
    pages: {
      slug: string;
      title: string;
      url: string;
      isInCreateMenu: boolean;
    }[];
  } | null;
};

export interface AuditEventDataByType {
  [AuditEventType.USER_LOGIN]: {
    userId: string;
  };

  [AuditEventType.USER_LOGIN_V2]: {
    userId: string;
    userEmail?: string | null;
    userName?: string | null;
  };

  [AuditEventType.USER_LOGIN_V3]: {
    userId: string;
    userEmail?: string | null;
    userName?: string | null;
    /** Null when Discord gave no status */
    discordTwoFactorEnabled: boolean | null;
  };

  [AuditEventType.USER_LOGOUT]: {
    sessionId: string;
    userId: string;
  };

  [AuditEventType.USER_SESSION_DELETED]: {
    sessionId: string;
    userId: string;
  };

  [AuditEventType.EXPIRED_AUTHENTICATION_RECORDS_PURGED]: {
    sessionCount: number;
    verificationTokenCount: number;
    emailConfirmationTokenCount: number;
  };

  [AuditEventType.USER_FIRST_VISIT_OF_THE_DAY]: {
    userId: string;
  };

  [AuditEventType.USER_FIRST_VISIT_OF_THE_DAY_V2]: {
    userId: string;
    userEmail?: string | null;
    userName?: string | null;
  };

  [AuditEventType.SHIP_CREATED]: {
    shipId: string;
    ownerId: string;
    variantId: string;
  };

  [AuditEventType.SHIP_UPDATED]: {
    shipId: string;
    ownerId: string;
    previousName: string | null;
    newName: string | null;
  };

  [AuditEventType.SHIP_DELETED]: {
    shipId: string;
    ownerId: string;
    name: string | null;
    variantId: string;
  };

  [AuditEventType.SHIP_CREATED_V2]: {
    shipId: string;
    /** Citizen id, unlike the user id of the V1 type */
    ownerId: string;
    variantId: string;
  };

  [AuditEventType.SHIP_UPDATED_V2]: {
    shipId: string;
    /** Citizen id, unlike the user id of the V1 type */
    ownerId: string;
    previousName: string | null;
    newName: string | null;
  };

  [AuditEventType.SHIP_DELETED_V2]: {
    shipId: string;
    /** Citizen id, unlike the user id of the V1 type */
    ownerId: string;
    name: string | null;
    variantId: string;
  };

  [AuditEventType.SHIP_CREATED_V3]: {
    shipId: string;
    /** Citizen id */
    ownerId: string;
    variantId: string;
    /** A value of the `ShipAcquisitionSource` enum of the database */
    acquisitionSource: string;
    note: string | null;
  };

  [AuditEventType.SHIP_UPDATED_V3]: {
    shipId: string;
    /** Citizen id */
    ownerId: string;
    previousName: string | null;
    newName: string | null;
    /** A value of the `ShipAcquisitionSource` enum of the database */
    previousAcquisitionSource: string | null;
    newAcquisitionSource: string | null;
    previousNote: string | null;
    newNote: string | null;
  };

  [AuditEventType.VARIANT_CREATED]: {
    variantId: string;
    seriesId: string;
    name: string;
    status: string | null;
  };

  [AuditEventType.VARIANT_CREATED_V2]: {
    variantId: string;
    seriesId: string;
    name: string;
    status: string | null;
    links: { serviceName: string; url: string }[];
  };

  [AuditEventType.VARIANT_CREATED_V3]: {
    variantId: string;
    seriesId: string;
    name: string;
    status: string | null;
    links: { serviceName: string; url: string }[];
    wikiPageId: string | null;
  };

  [AuditEventType.VARIANT_CREATED_V4]: {
    variantId: string;
    seriesId: string;
    name: string;
    status: string | null;
    links: { serviceName: string; url: string }[];
    wikiPageId: string | null;
    storePriceUsdCents: number | null;
    inGamePriceAuec: number | null;
  };

  [AuditEventType.VARIANT_UPDATED]: {
    variantId: string;
    seriesId: string;
    previousName: string;
    newName: string;
    previousStatus: string | null;
    newStatus: string | null;
  };

  [AuditEventType.VARIANT_UPDATED_V2]: {
    variantId: string;
    seriesId: string;
    previousName: string;
    newName: string;
    previousStatus: string | null;
    newStatus: string | null;
    previousLinks: { serviceName: string; url: string }[];
    newLinks: { serviceName: string; url: string }[];
  };

  [AuditEventType.VARIANT_UPDATED_V3]: {
    variantId: string;
    seriesId: string;
    previousName: string;
    newName: string;
    previousStatus: string | null;
    newStatus: string | null;
    previousLinks: { serviceName: string; url: string }[];
    newLinks: { serviceName: string; url: string }[];
    previousWikiPageId: string | null;
    newWikiPageId: string | null;
  };

  [AuditEventType.VARIANT_UPDATED_V4]: {
    variantId: string;
    seriesId: string;
    previousName: string;
    newName: string;
    previousStatus: string | null;
    newStatus: string | null;
    previousLinks: { serviceName: string; url: string }[];
    newLinks: { serviceName: string; url: string }[];
    previousWikiPageId: string | null;
    newWikiPageId: string | null;
    previousStorePriceUsdCents: number | null;
    newStorePriceUsdCents: number | null;
    previousInGamePriceAuec: number | null;
    newInGamePriceAuec: number | null;
  };

  [AuditEventType.VARIANT_DELETED]: {
    variantId: string;
    seriesId: string;
    name: string;
  };

  [AuditEventType.SERIES_UPDATED]: {
    seriesId: string;
    manufacturerId: string;
    previousName: string;
    newName: string;
  };

  [AuditEventType.SERIES_DELETED]: {
    seriesId: string;
    manufacturerId: string;
    name: string;
  };

  [AuditEventType.MANUFACTURER_UPDATED]: {
    manufacturerId: string;
    previousName: string;
    newName: string;
    previousImageId: string | null;
    newImageId: string | null;
  };

  [AuditEventType.MANUFACTURER_DELETED]: {
    manufacturerId: string;
    name: string;
  };

  [AuditEventType.WEB_PUSH_SUBSCRIBED]: {
    subscriptionId: string;
    citizenId: string;
  };

  [AuditEventType.WEB_PUSH_UNSUBSCRIBED]: {
    citizenId: string;
    count: number;
  };

  [AuditEventType.WEB_PUSH_SUBSCRIPTION_DELETED]: {
    subscriptionId: string;
    citizenId: string;
  };

  [AuditEventType.ROLE_CREATED]: {
    roleId: string;
    name: string;
  };

  [AuditEventType.ROLE_UPDATED]: {
    roleId: string;
    previousName: string;
    newName: string;
    previousMaxAgeDays: number | null;
    newMaxAgeDays: number | null;
  };

  [AuditEventType.ROLE_UPDATED_V2]: {
    roleId: string;
    previousName: string;
    newName: string;
    previousMaxAgeDays: number | null;
    newMaxAgeDays: number | null;
    previousAssignAfterInactiveDays: number | null;
    newAssignAfterInactiveDays: number | null;
  };

  [AuditEventType.ROLE_UPDATED_V3]: {
    roleId: string;
    previousName: string;
    newName: string;
    previousMaxAgeDays: number | null;
    newMaxAgeDays: number | null;
    previousAssignAfterInactiveDays: number | null;
    newAssignAfterInactiveDays: number | null;
    previousDescription: string | null;
    newDescription: string | null;
  };

  [AuditEventType.ROLE_UPDATED_V4]: {
    roleId: string;
    previousName: string;
    newName: string;
    previousMaxAgeDays: number | null;
    newMaxAgeDays: number | null;
    previousAssignAfterInactiveDays: number | null;
    newAssignAfterInactiveDays: number | null;
    previousDescription: string | null;
    newDescription: string | null;
    previousMaxLevel: number | null;
    newMaxLevel: number | null;
  };

  [AuditEventType.ROLE_DELETED]: {
    roleId: string;
    name: string;
  };

  [AuditEventType.ROLE_PERMISSIONS_UPDATED]: {
    roleId: string;
  };

  [AuditEventType.ROLE_PERMISSION_TOGGLED]: {
    roleId: string;
    permissionString: string;
    enabled: boolean;
  };

  [AuditEventType.ROLE_INHERITANCE_UPDATED]: {
    roleId: string;
  };

  [AuditEventType.ROLE_INHERITANCE_TOGGLED]: {
    roleId: string;
    inheritedRoleId: string;
    enabled: boolean;
  };

  [AuditEventType.ROLE_INHERITING_ROLES_UPDATED]: {
    roleId: string;
  };

  [AuditEventType.ROLE_ASSIGNMENTS_UPDATED]: {
    citizenId: string;
    changes: {
      roleId: string;
      enabled: boolean;
    }[];
  };

  [AuditEventType.ROLE_ASSIGNMENT_DELETED]: {
    citizenId: string;
    roleId: string;
  };

  [AuditEventType.ROLE_ASSIGNMENT_LEVEL_INCREASED]: {
    citizenId: string;
    roleId: string;
  };

  [AuditEventType.ROLE_ASSIGNMENT_LEVEL_DECREASED]: {
    citizenId: string;
    roleId: string;
  };

  [AuditEventType.ROLE_AUTO_ASSIGNED]: {
    citizenId: string;
    citizenHandle: string | null;
    roleId: string;
    roleName: string;
  };

  [AuditEventType.ROLE_AUTO_REMOVED]: {
    citizenId: string;
    citizenHandle: string | null;
    roleId: string;
    roleName: string;
  };

  [AuditEventType.SILC_TRANSACTION_CREATED]: {
    transactionIds: string[];
    receiverIds: string[];
    value: number;
    description?: string;
  };

  [AuditEventType.SILC_TRANSACTION_UPDATED]: {
    transactionId: string;
    previousValue: number;
    newValue: number;
    previousDescription: string | null;
    newDescription: string | null;
    receiverId: string;
  };

  [AuditEventType.SILC_TRANSACTION_DELETED]: {
    transactionId: string;
    receiverId: string;
    value: number;
    description: string | null;
  };

  [AuditEventType.SALARY_CONFIG_UPDATED]: {
    roleIds: string[];
  };

  [AuditEventType.PENALTY_ENTRY_CREATED]: {
    penaltyEntryId: string;
    citizenId: string;
    points: number;
    reason: string | null;
    expiresAt: Date | null;
  };

  [AuditEventType.PENALTY_ENTRY_DELETED]: {
    penaltyEntryId: string;
    citizenId: string;
    points: number;
    reason: string | null;
  };

  [AuditEventType.PROFIT_CYCLE_CREATED]: {
    cycleId: string;
    title: string;
    collectionEndedAt: Date;
  };

  [AuditEventType.PROFIT_CYCLE_COLLECTION_ENDED]: {
    cycleId: string;
  };

  [AuditEventType.PROFIT_CYCLE_PAYOUT_STARTED]: {
    cycleId: string;
  };

  [AuditEventType.PROFIT_CYCLE_PAYOUT_ENDED]: {
    cycleId: string;
  };

  [AuditEventType.PROFIT_CYCLE_PARTICIPANT_UPDATED]: {
    cycleId: string;
    changes: {
      citizenId: string;
      attribute: string;
      enabled: boolean;
    }[];
  };

  [AuditEventType.PROFIT_DISTRIBUTION_MY_ACCEPTED_TOGGLED]: {
    cycleId: string;
    citizenId: string;
    value: boolean;
  };

  [AuditEventType.PROFIT_DISTRIBUTION_MY_CEDED_TOGGLED]: {
    cycleId: string;
    citizenId: string;
    value: boolean;
  };

  [AuditEventType.TASK_CREATED]: {
    taskIds: string[];
    visibility: string;
    rewardType: string;
  };

  [AuditEventType.TASK_COMPLETED]: {
    taskId: string;
    completionistIds: string[];
    rewardType: string;
  };

  [AuditEventType.TASK_COMPLETED_V2]: {
    taskId: string;
    taskCompletionId: string;
    completionistIds: string[];
    rewardType: string;
    /** The number of the completions of the task, with this completion */
    completionCount: number;
    repeatable: number;
  };

  [AuditEventType.TASK_COMPLETION_DELETED]: {
    taskId: string;
    taskCompletionId: string;
    completionistIds: string[];
    deletedSilcTransactionIds: string[];
  };

  [AuditEventType.TASK_DELETED]: {
    taskId: string;
    title: string;
  };

  [AuditEventType.TASK_CANCELLED]: {
    taskId: string;
    title: string;
  };

  [AuditEventType.TASK_ASSIGNMENTS_UPDATED]: {
    taskId: string;
  };

  [AuditEventType.TASK_TITLE_UPDATED]: {
    taskId: string;
    previousTitle: string;
    newTitle: string;
  };

  [AuditEventType.TASK_DESCRIPTION_UPDATED]: {
    taskId: string;
    previousDescription: string | null;
    newDescription: string;
  };

  [AuditEventType.TASK_EXPIRES_AT_UPDATED]: {
    taskId: string;
    previousExpiresAt: Date | null;
    newExpiresAt: Date | null;
  };

  [AuditEventType.TASK_REPEATABLE_UPDATED]: {
    taskId: string;
    previousRepeatable: number;
    newRepeatable: number;
  };

  [AuditEventType.TASK_REQUIRED_ROLES_UPDATED]: {
    taskId: string;
  };

  [AuditEventType.TASK_REWARD_TEXT_UPDATED]: {
    taskId: string;
    previousValue: string | null;
    newValue: string;
  };

  [AuditEventType.TASK_REWARD_SILC_UPDATED]: {
    taskId: string;
    previousValue: number | null;
    newValue: number;
  };

  [AuditEventType.TASK_REWARD_NEW_SILC_UPDATED]: {
    taskId: string;
    previousValue: number | null;
    newValue: number;
  };

  [AuditEventType.TASK_SELF_ASSIGNMENT_CREATED]: {
    taskId: string;
    citizenId: string;
  };

  [AuditEventType.TASK_SELF_ASSIGNMENT_DELETED]: {
    taskId: string;
    citizenId: string;
  };

  [AuditEventType.EVENT_POSITION_CREATED]: {
    eventId: string;
    positionId: string;
    name: string;
    variantIds: string[];
    parentPositionId?: string;
  };

  [AuditEventType.EVENT_POSITION_CREATED_V2]: {
    eventId: string;
    positionId: string;
    name: string;
    variantIds: string[];
    roleIds: string[];
    roleMatch: EventPositionRoleMatch;
    parentPositionId?: string;
  };

  [AuditEventType.EVENT_POSITION_UPDATED]: {
    eventId: string;
    positionId: string;
    previousName: string;
    newName: string;
  };

  [AuditEventType.EVENT_POSITION_UPDATED_V2]: {
    eventId: string;
    positionId: string;
    previousName: string;
    newName: string;
    previousFontSize: string | null;
    newFontSize: string | null;
    previousBackgroundColor: string | null;
    newBackgroundColor: string | null;
    previousTextColor: string | null;
    newTextColor: string | null;
  };

  [AuditEventType.EVENT_POSITION_UPDATED_V3]: {
    eventId: string;
    positionId: string;
    previousName: string;
    newName: string;
    previousFontSize: string | null;
    newFontSize: string | null;
    previousBackgroundColor: string | null;
    newBackgroundColor: string | null;
    previousTextColor: string | null;
    newTextColor: string | null;
    previousShowLiveStatus: boolean;
    newShowLiveStatus: boolean;
  };

  [AuditEventType.EVENT_POSITION_DELETED]: {
    eventId: string;
    positionId: string;
    name: string;
  };

  [AuditEventType.EVENT_MANAGERS_ASSIGNED]: {
    eventId: string;
    managerIds: string[];
  };

  [AuditEventType.EVENT_MANAGER_REMOVED]: {
    eventId: string;
    managerId: string;
  };

  [AuditEventType.EVENT_LINEUP_STATUS_CHANGED]: {
    eventId: string;
    enabled: boolean;
  };

  /** The counts are 0 when the switch changed to true */
  [AuditEventType.EVENT_PARTICIPATION_STATUS_CHANGED]: {
    eventId: string;
    enabled: boolean;
    cancelledParticipantCount: number;
    clearedPositionCount: number;
    deletedApplicationCount: number;
  };

  [AuditEventType.EVENT_BRIEFING_UPDATE_ANNOUNCED]: {
    eventId: string;
  };

  [AuditEventType.EVENT_LINEUP_ORDER_CHANGED]: {
    eventId: string;
  };

  [AuditEventType.EVENT_POSITION_CITIZEN_ASSIGNED]: {
    eventId: string;
    positionId: string;
    citizenId: string;
  };

  [AuditEventType.EVENT_POSITION_CITIZEN_REMOVED]: {
    eventId: string;
    positionId: string;
    previousCitizenId: string;
  };

  [AuditEventType.EVENT_POSITION_NAME_UPDATED]: {
    eventId: string;
    positionId: string;
    previousName: string;
    newName: string;
  };

  [AuditEventType.EVENT_POSITION_APPLICATION_CREATED]: {
    eventId: string;
    positionId: string;
    citizenId: string;
    applicationId: string;
  };

  [AuditEventType.EVENT_POSITION_APPLICATION_DELETED]: {
    eventId: string;
    positionId: string;
    citizenId: string;
    applicationId: string;
  };

  [AuditEventType.EVENT_LINEUP_COPIED]: {
    sourceEventId: string;
    targetEventId: string;
  };

  [AuditEventType.EVENT_POSITION_COPIED]: {
    sourceEventId: string;
    sourcePositionId: string;
    targetEventId: string;
    targetPositionId: string;
    placement: "after" | "inside";
    positionCount: number;
  };

  [AuditEventType.EVENT_TEMPLATE_POSITION_CREATED]: {
    templateId: string;
    positionId: string;
    name: string;
    variantIds: string[];
    parentPositionId?: string;
  };

  [AuditEventType.EVENT_TEMPLATE_POSITION_CREATED_V2]: {
    templateId: string;
    positionId: string;
    name: string;
    variantIds: string[];
    roleIds: string[];
    roleMatch: EventPositionRoleMatch;
    parentPositionId?: string;
  };

  [AuditEventType.EVENT_TEMPLATE_POSITION_UPDATED]: {
    templateId: string;
    positionId: string;
    previousName: string;
    newName: string;
    previousFontSize: string | null;
    newFontSize: string | null;
    previousBackgroundColor: string | null;
    newBackgroundColor: string | null;
    previousTextColor: string | null;
    newTextColor: string | null;
  };

  [AuditEventType.EVENT_TEMPLATE_POSITION_UPDATED_V2]: {
    templateId: string;
    positionId: string;
    previousName: string;
    newName: string;
    previousFontSize: string | null;
    newFontSize: string | null;
    previousBackgroundColor: string | null;
    newBackgroundColor: string | null;
    previousTextColor: string | null;
    newTextColor: string | null;
    previousShowLiveStatus: boolean;
    newShowLiveStatus: boolean;
  };

  [AuditEventType.EVENT_TEMPLATE_POSITION_NAME_UPDATED]: {
    templateId: string;
    positionId: string;
    previousName: string;
    newName: string;
  };

  [AuditEventType.EVENT_TEMPLATE_POSITION_DELETED]: {
    templateId: string;
    positionId: string;
    name: string;
  };

  [AuditEventType.EVENT_TEMPLATE_LINEUP_ORDER_CHANGED]: {
    templateId: string;
  };

  [AuditEventType.EVENT_TEMPLATE_POSITION_COPIED]: {
    /** Exactly one of the two source ids is set, likewise for the target */
    sourceEventId: string | null;
    sourceTemplateId: string | null;
    sourcePositionId: string;
    targetEventId: string | null;
    targetTemplateId: string | null;
    targetPositionId: string;
    placement: "after" | "inside";
    positionCount: number;
  };

  [AuditEventType.EVENT_TEMPLATE_CREATED]: {
    templateId: string;
    name: string;
  };

  [AuditEventType.EVENT_TEMPLATE_UPDATED]: {
    templateId: string;
    previousName: string;
    name: string;
    visibility: string;
    visibilityRoleIds: string[];
    coverImageChanged: boolean;
  };

  [AuditEventType.EVENT_TEMPLATE_UPDATED_V2]: {
    templateId: string;
    previousName: string;
    name: string;
    visibility: string;
    visibilityRoleIds: string[];
    coverImageChanged: boolean;
    participationEnabled: boolean;
  };

  [AuditEventType.EVENT_TEMPLATE_UPDATED_V3]: {
    templateId: string;
    previousName: string;
    name: string;
    visibility: string;
    visibilityRoleIds: string[];
    coverImageChanged: boolean;
    participationEnabled: boolean;
    applicationRequired: boolean;
  };

  [AuditEventType.EVENT_TEMPLATE_DUPLICATED]: {
    templateId: string;
    name: string;
    sourceTemplateId: string;
    sourceName: string;
    positionCount: number;
    pageCount: number;
  };

  [AuditEventType.EVENT_TEMPLATE_CREATED_FROM_EVENT]: {
    templateId: string;
    name: string;
    sourceEventId: string;
    sourceEventName: string;
    positionCount: number;
    pageCount: number;
  };

  [AuditEventType.EVENT_TEMPLATE_DELETED]: {
    templateId: string;
    name: string;
  };

  [AuditEventType.EVENT_TEMPLATE_RESTORED]: {
    templateId: string;
    name: string;
  };

  [AuditEventType.EVENT_TEMPLATE_ROLE_ACCESS_UPDATED]: {
    templateId: string;
    readRoleIds: string[];
    editRoleIds: string[];
  };

  [AuditEventType.EVENT_TEMPLATE_OWNERSHIP_TRANSFERRED]: {
    templateId: string;
    name: string;
    previousOwnerId: string | null;
    newOwnerId: string;
  };

  [AuditEventType.ACCESS_GRANTS_REPLACED]: WikiPageAuditScope & {
    itemKind: AccessItemKind;
    itemId: string;
    previousGrants: AuditAccessGrant[];
    grants: AuditAccessGrant[];
  };

  [AuditEventType.ACCESS_OWNER_TRANSFERRED]: WikiPageAuditScope & {
    itemKind: AccessItemKind;
    itemId: string;
    previousOwnerId: string | null;
    newOwnerId: string;
  };

  [AuditEventType.EVENT_CREATED_FROM_TEMPLATE]: {
    eventId: string;
    templateId: string;
    templateName: string;
  };

  [AuditEventType.CITIZEN_CREATED]: {
    citizenId: string;
    spectrumId: string;
  };

  [AuditEventType.CITIZEN_DELETED]: {
    citizenId: string;
    spectrumId: string;
  };

  [AuditEventType.ENTITY_LOG_CREATED]: {
    entityId: string;
    logId: string;
    logType: string;
  };

  [AuditEventType.ENTITY_LOG_UPDATED]: {
    entityId: string;
    logId: string;
    logType: string;
  };

  [AuditEventType.ENTITY_LOG_DELETED]: {
    entityId: string;
    logId: string;
    logType: string;
  };

  [AuditEventType.ORGANIZATION_CREATED]: {
    organizationId: string;
    spectrumId: string;
    name: string;
  };

  [AuditEventType.ORGANIZATION_MEMBERSHIP_CREATED]: {
    organizationId: string;
    citizenId: string;
    type: string;
  };

  [AuditEventType.ORGANIZATION_MEMBERSHIP_REMOVED]: {
    organizationId: string;
    citizenId: string;
  };

  [AuditEventType.ORGANIZATION_MEMBERSHIP_CONFIRMED]: {
    historyEntryId: string;
    citizenId: string;
    confirmed: string;
  };

  [AuditEventType.CLASSIFICATION_LEVEL_CREATED]: {
    classificationLevelId: string;
    name: string;
  };

  [AuditEventType.CLASSIFICATION_LEVEL_UPDATED]: {
    classificationLevelId: string;
    previousName: string;
    newName: string;
  };

  [AuditEventType.CLASSIFICATION_LEVEL_DELETED]: {
    classificationLevelId: string;
    name: string;
  };

  [AuditEventType.NOTE_TYPE_CREATED]: {
    noteTypeId: string;
    name: string;
  };

  [AuditEventType.NOTE_TYPE_UPDATED]: {
    noteTypeId: string;
    previousName: string;
    newName: string;
  };

  [AuditEventType.NOTE_TYPE_DELETED]: {
    noteTypeId: string;
    name: string;
  };

  [AuditEventType.UPLOAD_CREATED]: {
    uploadId: string;
    fileName: string;
    mimeType: string;
  };

  [AuditEventType.RESOURCE_IMAGE_ASSIGNED]: {
    resourceType: string;
    resourceId: string;
    resourceAttribute: string;
    imageId: string;
  };

  [AuditEventType.EMAIL_VERIFIED]: {
    userId: string;
  };

  [AuditEventType.EMAIL_CONFIRMATION_REQUESTED]: {
    userId: string;
    email: string;
  };

  [AuditEventType.EMAIL_VERIFIED_VIA_TOKEN]: {
    userId: string;
  };

  [AuditEventType.USER_BANNED]: {
    userId: string;
    reason?: string;
  };

  [AuditEventType.USER_UNBANNED]: {
    userId: string;
  };

  [AuditEventType.USER_LOGIN_BLOCKED]: {
    userId: string;
  };

  [AuditEventType.WIKI_PAGE_CREATED]: WikiPageAuditScope & {
    pageId: string;
    title: string;
    parentId: string | null;
  };

  [AuditEventType.WIKI_PAGE_UPDATED]: {
    pageId: string;
  };

  [AuditEventType.WIKI_PAGE_RENAMED]: WikiPageAuditScope & {
    pageId: string;
    previousTitle: string;
    newTitle: string;
  };

  [AuditEventType.WIKI_PAGE_MOVED]: WikiPageAuditScope & {
    pageId: string;
    previousParentId: string | null;
    newParentId: string | null;
  };

  [AuditEventType.WIKI_PAGE_DUPLICATED]: WikiPageAuditScope & {
    pageId: string;
    sourcePageId: string;
    title: string;
    parentId: string | null;
    /** All created pages, the copied root first */
    duplicatedPageIds: string[];
    mirroredChildren: boolean;
    /** @deprecated No code writes it */
    mirroredPermissions?: boolean;
  };

  /**
   * One event per page created by copy'n'paste or the create form's
   * "copy from"
   */
  [AuditEventType.WIKI_PAGE_COPIED]: WikiPageAuditScope & {
    /** The newly created page — or the replaced one, see below */
    pageId: string;
    sourcePageId: string;
    title: string;
    parentId: string | null;
    /** Root of the copied subtree; equals pageId for the root itself */
    rootPageId: string;
    /**
     * True on the root event of a replace-mode paste: pageId is then an
     * existing page that took over the copied root's content and
     * attributes instead of a newly created one.
     */
    replacedExistingPage?: boolean;
  };

  [AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED]: {
    pageId: string;
    visibility: string;
    editability: string;
    imageUploadability: string;
    attachmentUploadability: string;
    readRoleIds: string[];
    editRoleIds: string[];
    adminRoleIds: string[];
    /** True for events written by an "apply to all child pages" cascade */
    cascaded: boolean;
  };

  [AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED]: {
    pageId: string;
    eventId: string;
    readScope: string;
    readScopePositionId: string | null;
    editScope: string;
    editScopePositionId: string | null;
    imageUploadability?: string;
    attachmentUploadability?: string;
  };

  [AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED]: {
    pageId: string;
    templateId: string;
    readScope: string;
    readScopePositionId: string | null;
    editScope: string;
    editScopePositionId: string | null;
    imageUploadability: string;
    attachmentUploadability: string;
  };

  /**
   * A page of the global wiki and, with `cascaded`, each descendant of an
   * "apply to all child pages" cascade. In the entries from before the
   * contract migration of the access grants, the visibility PUBLIC is the
   * "everyone" View grant of a top-level page.
   */
  [AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED_V2]: {
    pageId: string;
    /** `unchanged` for a setting that a cascade does not change */
    visibility: string;
    editability: string;
    imageUploadability: string;
    attachmentUploadability: string;
    /** All grants of the page after the update */
    grants: AuditAccessGrant[];
    cascaded: boolean;
  };

  /**
   * The audiences of the briefing dialog (`BriefingAudienceKind`). The
   * position of an editing audience "position" is the position of the
   * effective viewing audience.
   */
  [AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED_V2]: {
    pageId: string;
    eventId: string;
    viewAudience: string;
    viewPositionId: string | null;
    editAudience: string;
    editPositionId: string | null;
    imageUploadability: string;
    attachmentUploadability: string;
  };

  /** See WIKI_PAGE_EVENT_SCOPES_UPDATED_V2 */
  [AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2]: {
    pageId: string;
    templateId: string;
    viewAudience: string;
    viewPositionId: string | null;
    editAudience: string;
    editPositionId: string | null;
    imageUploadability: string;
    attachmentUploadability: string;
  };

  /**
   * Entries that grant nothing, because the role can no longer read the page
   * above it
   */
  [AuditEventType.WIKI_PAGE_ROLE_ACCESS_PRUNED]: {
    pageId: string;
    removedRoleIds: string[];
    /** No code writes DUPLICATED */
    trigger: "PERMISSIONS_UPDATED" | "DUPLICATED";
  };

  /**
   * A moved page and its subtree take the permissions of their new place, so
   * every page in it loses its own settings and role lists.
   */
  [AuditEventType.WIKI_PAGE_PERMISSIONS_RESET_BY_MOVE]: WikiPageAuditScope & {
    pageId: string;
    /** The page that was moved; equals pageId for the moved page itself */
    movedPageId: string;
    newParentId: string | null;
  };

  [AuditEventType.WIKI_PAGE_OWNERSHIP_TRANSFERRED]: {
    pageId: string;
    previousOwnerId: string | null;
    newOwnerId: string | null;
    /** True for events written by an "apply to all child pages" cascade */
    cascaded: boolean;
  };

  [AuditEventType.WIKI_PAGE_DELETED]: WikiPageAuditScope & {
    pageId: string;
    title: string;
    subtreePageIds: string[];
  };

  [AuditEventType.WIKI_PAGE_RESTORED]: WikiPageAuditScope & {
    pageId: string;
    title: string;
    restoredPageIds: string[];
  };

  [AuditEventType.WIKI_PAGE_DESTROYED]: WikiPageAuditScope & {
    pageId: string;
    title: string;
    destroyedPageIds: string[];
  };

  [AuditEventType.WIKI_SETTINGS_UPDATED]: {
    /** Key of the former WikiSetting table, e.g. "iframeAllowlist" or "pageLink:support" */
    setting: string;
    value: string | string[] | null;
  };

  [AuditEventType.WIKI_PAGE_REPORTED]: WikiPageAuditScope & {
    reportId: string;
    pageId: string;
    /** Set when the report targets a file attachment on the page */
    uploadId?: string;
  };

  [AuditEventType.WIKI_PAGE_REPORT_RESOLVED]: {
    reportId: string;
    pageId: string;
  };

  [AuditEventType.WIKI_PAGE_SNAPSHOT_RESTORED]: WikiPageAuditScope & {
    pageId: string;
    snapshotId: string;
  };

  [AuditEventType.WIKI_PAGE_CONTENT_IMPORTED]: WikiPageAuditScope & {
    pageId: string;
  };

  [AuditEventType.WIKI_PAGE_SIDEBAR_MODE_UPDATED]: WikiPageAuditScope & {
    pageId: string;
    previousSidebarMode: string;
    newSidebarMode: string;
  };

  [AuditEventType.WIKI_PAGE_TAGS_UPDATED]: WikiPageAuditScope & {
    pageId: string;
    addedTagNames: string[];
    removedTagNames: string[];
  };

  [AuditEventType.WIKI_PAGE_ICON_UPDATED]: WikiPageAuditScope & {
    pageId: string;
    /** The assigned upload, or null when the icon was removed */
    iconId: string | null;
  };

  [AuditEventType.WIKI_PAGE_FAVORITE_ADDED]: WikiPageAuditScope & {
    pageId: string;
    citizenId: string;
  };

  [AuditEventType.WIKI_PAGE_FAVORITE_REMOVED]: WikiPageAuditScope & {
    pageId: string;
    citizenId: string;
  };

  [AuditEventType.WIKI_PAGE_VISITED]: {
    pageId: string;
    citizenId: string;
  };

  [AuditEventType.WIKI_CITIZEN_MENTIONS_SWEPT]: {
    notifiedCount: number;
    suppressedCount: number;
  };

  [AuditEventType.TRASHED_WIKI_PAGES_PURGED]: {
    count: number;
  };

  [AuditEventType.ORPHANED_WIKI_TAGS_PURGED]: {
    count: number;
  };

  [AuditEventType.MANUFACTURER_CREATED]: {
    manufacturerId: string;
    name: string;
  };

  [AuditEventType.SERIES_CREATED]: {
    seriesId: string;
    name: string;
    manufacturerId: string;
  };

  [AuditEventType.ENTITY_LOG_CONFIRMED]: {
    entityId: string;
    logId: string;
    logType: string;
    confirmed: "confirmed" | "false-report";
  };

  [AuditEventType.CAREER_FLOW_UPDATED]: {
    flowId: string;
    nodeCount: number;
    edgeCount: number;
  };

  [AuditEventType.CAREER_FLOW_CREATED]: {
    flowId: string;
    name: string;
    slug: string;
  };

  [AuditEventType.CAREER_FLOW_DUPLICATED]: {
    flowId: string;
    name: string;
    slug: string;
    sourceFlowId: string;
    nodeCount: number;
    edgeCount: number;
  };

  [AuditEventType.CAREER_FLOW_RENAMED]: {
    flowId: string;
    previousName: string;
    name: string;
    previousSlug: string;
    slug: string;
  };

  [AuditEventType.CAREER_FLOWS_REORDERED]: {
    flowIds: string[];
  };

  [AuditEventType.CAREER_FLOW_DELETED]: {
    flowId: string;
    name: string;
    slug: string;
  };

  [AuditEventType.CAREER_FLOW_RESTORED]: {
    flowId: string;
    name: string;
    slug: string;
  };

  [AuditEventType.CAREER_FLOW_ROLE_ACCESS_UPDATED]: {
    flowId: string;
    readRoleIds: string[];
    updateRoleIds: string[];
  };

  /** `value` is the new JSON value of the setting, as a string */
  [AuditEventType.IAM_SETTING_UPDATED]: {
    key: string;
    value: string;
  };

  [AuditEventType.SILC_SETTING_UPDATED]: {
    key: string;
    value: string;
  };

  [AuditEventType.SILC_ALL_EXPIRED]: {
    citizenCount: number;
    /** Sum of the balances that were written off, as a positive number */
    expiredValue: number;
  };

  [AuditEventType.SILC_ALL_EXPIRED_V2]: {
    /** The citizens with a positive balance */
    expiredCitizenCount: number;
    /** Sum of the positive balances that were written off */
    expiredValue: number;
    /** The citizens with a negative balance */
    resetCitizenCount: number;
    /** Sum of the negative balances that were booked to 0, as a positive number */
    resetValue: number;
  };

  [AuditEventType.SILC_BALANCES_REFRESHED]: {
    citizenCount: number;
  };

  [AuditEventType.ROLE_SALARIES_DISBURSED]: {
    roleIds: string[];
    transactionCount: number;
    disbursedValue: number;
  };

  [AuditEventType.NOTIFICATION_SETTINGS_UPDATED]: {
    citizenId: string;
    enabled: { notificationType: string; channel: string }[];
    disabled: { notificationType: string; channel: string }[];
  };

  /** Only a real change of the setting */
  [AuditEventType.INBOX_AUTO_OPEN_SETTING_UPDATED]: {
    citizenId: string;
    enabled: boolean;
  };

  [AuditEventType.ON_SITE_NOTIFICATIONS_CREATED]: {
    count: number;
    notificationTypes: string[];
  };

  [AuditEventType.ON_SITE_NOTIFICATIONS_READ]: {
    citizenId: string;
    count: number;
  };

  [AuditEventType.ON_SITE_NOTIFICATIONS_ALL_READ]: {
    citizenId: string;
    count: number;
  };

  [AuditEventType.ON_SITE_NOTIFICATION_UNREAD]: {
    citizenId: string;
    notificationId: string;
  };

  [AuditEventType.ON_SITE_NOTIFICATION_ARCHIVED]: {
    citizenId: string;
    notificationId: string;
  };

  [AuditEventType.ON_SITE_NOTIFICATIONS_READ_ARCHIVED]: {
    citizenId: string;
    count: number;
  };

  [AuditEventType.ON_SITE_NOTIFICATION_UNARCHIVED]: {
    citizenId: string;
    notificationId: string;
  };

  [AuditEventType.IRRELEVANT_ON_SITE_NOTIFICATIONS_ARCHIVED]: {
    count: number;
  };

  [AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED]: {
    count: number;
    reason: "expired" | "invalid";
  };

  [AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2]: {
    reason: WebPushPruneReason;
    subscriptions: {
      subscriptionId: string;
      citizenId: string;
      /** The raw `User-Agent` header of the subscribe, or null when it is unknown */
      userAgent: string | null;
      /**
       * The HTTP status of the answer of the push service, or null when no
       * push service answered (a ban)
       */
      statusCode: number | null;
    }[];
  };

  [AuditEventType.CHANGELOG_ENTRIES_SEEN]: {
    citizenId: string;
    count: number;
  };

  [AuditEventType.UNUSED_UPLOADS_DELETED]: {
    databaseCount: number;
    bucketCount: number;
  };

  [AuditEventType.UPLOAD_DELETED]: {
    uploadId: string;
    fileName: string;
    mimeType: string;
    /** Who uploaded the file, which is rarely who deleted it. */
    uploadedById: string;
    /**
     * Where the upload was still embedded when it was deleted, as
     * "<kind>: <name>". Empty when it was unused. Capped by the deleting
     * action so one upload on many wiki pages can't bloat the entry.
     */
    locations: string[];
  };

  [AuditEventType.UPLOAD_DELETED_V2]: {
    uploadId: string;
    fileName: string;
    mimeType: string;
    /** User id. NULL when that user was deleted, unlike the V1 type. */
    uploadedById: string | null;
    /** See UPLOAD_DELETED */
    locations: string[];
  };

  [AuditEventType.EVENT_IMPORTED_FROM_DISCORD]: {
    eventId: string;
    discordId: string;
    name: string;
  };

  [AuditEventType.EVENT_UPDATED_FROM_DISCORD]: {
    eventId: string;
    discordId: string;
    name: string;
  };

  [AuditEventType.EVENT_DELETED_FROM_DISCORD]: {
    eventIds: string[];
  };

  [AuditEventType.EVENT_PARTICIPANTS_SYNCED]: {
    eventId: string;
    addedCount: number;
    removedCount: number;
  };

  [AuditEventType.EVENT_CREATED_IN_APP]: {
    eventId: string;
    name: string;
  };

  [AuditEventType.EVENT_UPDATED_IN_APP]: {
    eventId: string;
    changedFields: string[];
  };

  [AuditEventType.EVENT_DELETED_IN_APP]: {
    eventId: string;
    name: string;
  };

  [AuditEventType.EVENT_VISIBILITY_UPDATED]: {
    eventId: string;
    visibility: string;
    roleIds: string[];
  };

  [AuditEventType.EVENT_PUBLISHED_TO_DISCORD]: {
    eventId: string;
    discordScheduledEventId: string;
    /** The Discord channel it points at, or null for an external location */
    discordChannelId: string | null;
  };

  [AuditEventType.EVENT_UNPUBLISHED_FROM_DISCORD]: {
    eventId: string;
    discordScheduledEventId: string;
  };

  /**
   * The guild scheduled event was gone when the app next talked to Discord
   * about it (someone deleted it there), so the app dropped its own publish
   * state and the event can be published again.
   */
  [AuditEventType.EVENT_DISCORD_PUBLICATION_CLEARED]: {
    eventId: string;
    discordScheduledEventId: string;
  };

  [AuditEventType.EVENT_PARTICIPATION_SIGNED_UP]: {
    eventId: string;
    citizenId: string;
  };

  [AuditEventType.EVENT_PARTICIPATION_COMMENT_UPDATED]: {
    eventId: string;
    citizenId: string;
  };

  [AuditEventType.EVENT_PARTICIPATION_CANCELLED]: {
    eventId: string;
    citizenId: string;
  };

  /**
   * The texts of the managers and of the citizens stay out of the immutable
   * log, here and in the events of the invitations and the applications.
   */
  [AuditEventType.EVENT_PARTICIPANT_ADDED_BY_MANAGER]: {
    eventId: string;
    citizenId: string;
  };

  [AuditEventType.EVENT_PARTICIPANT_REMOVED_BY_MANAGER]: {
    eventId: string;
    citizenId: string;
  };

  [AuditEventType.EVENT_PARTICIPANT_INVITED]: {
    eventId: string;
    citizenId: string;
    invitationId: string;
  };

  [AuditEventType.EVENT_INVITATION_ACCEPTED]: {
    eventId: string;
    citizenId: string;
    invitationId: string;
  };

  [AuditEventType.EVENT_INVITATION_DECLINED]: {
    eventId: string;
    citizenId: string;
    invitationId: string;
  };

  [AuditEventType.EVENT_INVITATION_WITHDRAWN]: {
    eventId: string;
    citizenId: string;
    invitationId: string;
  };

  /**
   * The switch to false approves the open applications, which have their own
   * events.
   */
  [AuditEventType.EVENT_APPLICATION_REQUIREMENT_CHANGED]: {
    eventId: string;
    enabled: boolean;
  };

  [AuditEventType.EVENT_APPLICATION_CREATED]: {
    eventId: string;
    citizenId: string;
    applicationId: string;
  };

  [AuditEventType.EVENT_APPLICATION_APPROVED]: {
    eventId: string;
    citizenId: string;
    applicationId: string;
  };

  [AuditEventType.EVENT_APPLICATION_DECLINED]: {
    eventId: string;
    citizenId: string;
    applicationId: string;
  };

  [AuditEventType.EVENT_APPLICATION_WITHDRAWN]: {
    eventId: string;
    citizenId: string;
    applicationId: string;
  };

  [AuditEventType.CITIZENS_PER_ROLE_COUNTED]: {
    roleCount: number;
  };

  [AuditEventType.SHIPS_PER_VARIANT_COUNTED]: {
    variantCount: number;
  };

  [AuditEventType.UNIQUE_LOGINS_COUNTED]: {
    date: string;
    count: number;
  };

  [AuditEventType.MCP_USAGE_COUNTED]: {
    /** The start of the counted day */
    date: string;
    count: number;
  };

  [AuditEventType.FLEET_VALUE_MEASURED]: {
    /** The start of the measured day */
    date: string;
    storeValueUsdCents: number;
    inGameValueUsdCents: number;
    /** The ships without an acquisition source */
    unknownValueUsdCents: number;
    storeValueAuec: number;
    inGameValueAuec: number;
    unknownValueAuec: number;
  };

  [AuditEventType.APP_FAVORITE_ADDED]: {
    /** Namespaced key of the app, see the apps module's `getAppKey` */
    appKey: string;
    citizenId: string;
  };

  [AuditEventType.APP_FAVORITE_REMOVED]: {
    appKey: string;
    citizenId: string;
  };

  /**
   * The time zone and the birthday are personal data of the citizen. Thus
   * the log records only whether they are set, not their values.
   */
  [AuditEventType.CITIZEN_PROFILE_UPDATED]: {
    citizenId: string;
    timezoneSet: boolean;
    birthdaySet: boolean;
  };

  [AuditEventType.BIRTHDAY_GREETINGS_SENT]: {
    citizenCount: number;
  };

  [AuditEventType.NEW_YEAR_GREETINGS_SENT]: {
    citizenCount: number;
  };

  [AuditEventType.ONBOARDING_TASK_COMPLETED]: {
    citizenId: string;
    taskKey: string;
    /** `TOUR` (finished the tour) or `SKIPPED` (marked as done manually) */
    completionMethod: string;
  };

  /**
   * The raw lines and their hashes hold data of other players, thus the log
   * records only the counts. `newEntryCount` counts the entries the server
   * stored; the rest were duplicates it already held.
   *
   * Deprecated: the old Log Analyzer upload wrote this type. The Remote
   * Control Program writes `REMOTE_CONTROL_PROGRAM_FEED_ENTRIES_UPLOADED`.
   * Historical entries stay valid.
   */
  [AuditEventType.LOG_ANALYZER_ENTRIES_UPLOADED]: {
    citizenId: string;
    entryCount: number;
    newEntryCount: number;
  };

  /** Only the events the citizen really changed */
  [AuditEventType.SEASONAL_THEME_SETTINGS_UPDATED]: {
    citizenId: string;
    enabled: string[];
    disabled: string[];
  };

  /** Only the types the citizen really changed */
  [AuditEventType.CALENDAR_ENTRY_TYPE_SETTINGS_UPDATED]: {
    citizenId: string;
    enabled: string[];
    disabled: string[];
  };

  /**
   * The admin is the creator of the event. While the admin assumes a user,
   * the app records all other events for the assumed user, thus these two
   * events are the only link to the admin.
   */
  [AuditEventType.ASSUME_USER_STARTED]: {
    assumedUserId: string;
    assumedUserName: string | null;
  };

  /**
   * Written only when the admin exits. An assume which ends because its
   * cookie expires writes no event.
   */
  [AuditEventType.ASSUME_USER_ENDED]: {
    assumedUserId: string;
    assumedUserName: string | null;
  };

  /** Written only for the first read of an item, not for each visit */
  [AuditEventType.READ_MARKER_CREATED]: {
    citizenId: string;
    subject: ReadMarkerSubject;
    subjectId: string;
  };

  [AuditEventType.CITIZEN_WELCOMED]: {
    citizenId: string;
  };

  /**
   * `clientId` is the URL of the Client ID Metadata Document. The client
   * gives its name itself, thus the name is not trusted.
   */
  [AuditEventType.OAUTH_GRANT_CREATED]: {
    grantId: string;
    clientId: string;
    clientName: string;
  };

  [AuditEventType.OAUTH_GRANT_REVOKED]: {
    grantId: string;
    clientId: string;
  };

  [AuditEventType.OAUTH_GRANT_ADMIN_MODE_UPDATED]: {
    grantId: string;
    clientId: string;
    enabled: boolean;
  };

  [AuditEventType.MCP_TOOL_SETTING_UPDATED]: {
    toolName: string;
    enabled: boolean;
  };

  [AuditEventType.OAUTH_RECORDS_PURGED]: {
    authorizationCodeCount: number;
    refreshTokenCount: number;
    grantCount: number;
    clientMetadataCount: number;
  };

  [AuditEventType.OAUTH_RECORDS_PURGED_V2]: {
    recordCount: number;
    grantCount: number;
  };

  /** The receivers as the sender selected them, before the clearance filter */
  [AuditEventType.MANUAL_NOTIFICATION_CREATED]: {
    manualNotificationId: string;
    title: string;
    receiverCitizenIds: string[];
    receiverRoleIds: string[];
  };

  /**
   * `customName` and `disabledToolNames` are the settings that the user
   * selected on the consent page. The name is not trusted, see
   * OAUTH_GRANT_CREATED.
   */
  [AuditEventType.OAUTH_GRANT_CREATED_V2]: {
    grantId: string;
    clientId: string;
    clientName: string;
    customName: string | null;
    disabledToolNames: string[];
  };

  [AuditEventType.OAUTH_GRANT_CREATED_V3]: AuditEventDataByType[AuditEventType.OAUTH_GRANT_CREATED_V2] & {
    disabledToolGroups: string[];
  };

  /** `customName` is null when the user removed the own name */
  [AuditEventType.OAUTH_GRANT_RENAMED]: {
    grantId: string;
    clientId: string;
    customName: string | null;
  };

  [AuditEventType.MCP_TOOL_SETTING_UPDATED_V2]: {
    grantId: string;
    clientId: string;
    toolName: string;
    enabled: boolean;
  };

  /**
   * The read markers that one request wrote for two or more items, for
   * example the items of the notifications of "mark all as read". A request
   * that marks one item writes `READ_MARKER_CREATED`. Only the first read of
   * each item is in the list. The `subjectId` of a changelog entry is its key.
   */
  [AuditEventType.READ_MARKERS_CREATED]: {
    citizenId: string;
    markers: {
      subject: ReadMarkerSubject;
      subjectId: string;
    }[];
  };

  [AuditEventType.ROLE_TAG_CREATED]: {
    tagId: string;
    name: string;
    description: string | null;
  };

  /** Only a change of the name or of the description writes the event */
  [AuditEventType.ROLE_TAG_UPDATED]: {
    tagId: string;
    previousName: string;
    newName: string;
    previousDescription: string | null;
    newDescription: string | null;
  };

  /** `roleIds`: all roles that had the tag before the delete */
  [AuditEventType.ROLE_TAG_DELETED]: {
    tagId: string;
    name: string;
    roleIds: string[];
  };

  /** Only the links that really changed */
  [AuditEventType.ROLE_TAG_ASSIGNMENTS_UPDATED]: {
    added: {
      roleId: string;
      tagId: string;
    }[];
    removed: {
      roleId: string;
      tagId: string;
    }[];
  };

  /**
   * The owner made a grant. The actor is the owner. The times are the times
   * of the relay. `granteeCitizenId` is set only for the grantee kind
   * "citizen", and `granteeRoleId` only for the grantee kind "role".
   *
   * Deprecated: `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V2` holds all
   * roles of the grant.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED]: {
    grantId: string;
    ownerCitizenId: string;
    granteeKind: GranteeKind;
    granteeCitizenId: string | null;
    granteeRoleId: string | null;
    capabilityIds: CapabilityId[];
    operations: GrantOperation[];
    startsAt: Date;
    /** Null: no end */
    endsAt: Date | null;
  };

  /**
   * The owner made a grant. The actor is the owner. The times are the times
   * of the relay. `granteeCitizenId` is set only for the grantee kind
   * "citizen", and `granteeRoleIds` has values only for the grantee kind
   * "role".
   *
   * Deprecated: `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3` also holds
   * the event of the grantee kind "event_participants".
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V2]: {
    grantId: string;
    ownerCitizenId: string;
    granteeKind: GranteeKind;
    granteeCitizenId: string | null;
    granteeRoleIds: string[];
    capabilityIds: CapabilityId[];
    operations: GrantOperation[];
    startsAt: Date;
    /** Null: no end */
    endsAt: Date | null;
  };

  /**
   * The owner made a grant. The actor is the owner. The times are the times
   * of the relay. `granteeCitizenId` is set only for the grantee kind
   * "citizen", `granteeRoleIds` has values only for the grantee kind "role",
   * and `granteeEventId` is set only for the grantee kind
   * "event_participants". The end of the preset "until the end of the event"
   * is the end of the event at the creation.
   *
   * Deprecated: `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4` also holds
   * the actions of a grant for actions.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3]: {
    grantId: string;
    ownerCitizenId: string;
    granteeKind: GranteeKind;
    granteeCitizenId: string | null;
    granteeRoleIds: string[];
    granteeEventId: string | null;
    capabilityIds: CapabilityId[];
    operations: GrantOperation[];
    startsAt: Date;
    /** Null: no end */
    endsAt: Date | null;
  };

  /**
   * The owner made a grant. The actor is the owner. The times are the times
   * of the relay. `granteeCitizenId` is set only for the grantee kind
   * "citizen", `granteeRoleIds` has values only for the grantee kind "role",
   * and `granteeEventId` is set only for the grantee kind
   * "event_participants". The end of the preset "until the end of the event"
   * is the end of the event at the creation. `actionNames` has values only
   * for a grant for actions (the operation `request`): the game actions that
   * the grantee can request (decision 67).
   *
   * Deprecated: `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5` also holds
   * the exceptions of the grant.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4]: {
    grantId: string;
    ownerCitizenId: string;
    granteeKind: GranteeKind;
    granteeCitizenId: string | null;
    granteeRoleIds: string[];
    granteeEventId: string | null;
    capabilityIds: CapabilityId[];
    operations: GrantOperation[];
    actionNames: GameActionName[];
    startsAt: Date;
    /** Null: no end */
    endsAt: Date | null;
  };

  /**
   * The owner made a grant. The actor is the owner. The times are the times
   * of the relay. `granteeCitizenId` is set only for the grantee kind
   * "citizen", `granteeRoleIds` has values only for the grantee kind "role",
   * and `granteeEventId` is set only for the grantee kind
   * "event_participants". The end of the preset "until the end of the event"
   * is the end of the event at the creation. `actionNames` has values only
   * for a grant for actions (the operation `request`): the game actions that
   * the grantee can request (decision 67). `excludedCitizenIds` are the
   * exceptions: the citizens who get no access from the grant.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5]: {
    grantId: string;
    ownerCitizenId: string;
    granteeKind: GranteeKind;
    granteeCitizenId: string | null;
    granteeRoleIds: string[];
    granteeEventId: string | null;
    excludedCitizenIds: string[];
    capabilityIds: CapabilityId[];
    operations: GrantOperation[];
    actionNames: GameActionName[];
    startsAt: Date;
    /** Null: no end */
    endsAt: Date | null;
  };

  /**
   * The owner changed an active grant. The actor is the owner. The fields have
   * the rules of `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4`. A change
   * never changes the operation, thus the kind of the grant stays.
   *
   * Deprecated: `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2` also holds
   * the exceptions of the grant.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED]: {
    grantId: string;
    ownerCitizenId: string;
    operations: GrantOperation[];
    previousGranteeKind: GranteeKind;
    granteeKind: GranteeKind;
    previousGranteeCitizenId: string | null;
    granteeCitizenId: string | null;
    previousGranteeRoleIds: string[];
    granteeRoleIds: string[];
    previousGranteeEventId: string | null;
    granteeEventId: string | null;
    /** Text: an old grant can have a capability that SAM does not know any more */
    previousCapabilityIds: string[];
    capabilityIds: CapabilityId[];
    /** Text: an old grant can have an action that SAM does not know any more */
    previousActionNames: string[];
    actionNames: GameActionName[];
    previousStartsAt: Date;
    startsAt: Date;
    /** Null: no end */
    previousEndsAt: Date | null;
    endsAt: Date | null;
  };

  /**
   * The owner changed an active grant. The actor is the owner. The fields have
   * the rules of `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5`. A change
   * never changes the operation, thus the kind of the grant stays.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2]: {
    grantId: string;
    ownerCitizenId: string;
    operations: GrantOperation[];
    previousGranteeKind: GranteeKind;
    granteeKind: GranteeKind;
    previousGranteeCitizenId: string | null;
    granteeCitizenId: string | null;
    previousGranteeRoleIds: string[];
    granteeRoleIds: string[];
    previousGranteeEventId: string | null;
    granteeEventId: string | null;
    previousExcludedCitizenIds: string[];
    excludedCitizenIds: string[];
    /** Text: an old grant can have a capability that SAM does not know any more */
    previousCapabilityIds: string[];
    capabilityIds: CapabilityId[];
    /** Text: an old grant can have an action that SAM does not know any more */
    previousActionNames: string[];
    actionNames: GameActionName[];
    previousStartsAt: Date;
    startsAt: Date;
    /** Null: no end */
    previousEndsAt: Date | null;
    endsAt: Date | null;
  };

  /**
   * A grant was revoked. The actor is the user who revoked it: the owner now,
   * an admin later. Thus the owner is in the payload.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED]: {
    grantId: string;
    ownerCitizenId: string;
  };

  /**
   * The counts of the uploads of one capability on one runtime connection in
   * one period. The relay writes one event for each runtime connection and
   * capability, when the connection closes and at the latest each hour. The
   * actor is the owner. The raw lines hold data of other players, thus the
   * log records only the counts. Each entry of the uploads is in exactly one
   * of the three counts.
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_FEED_ENTRIES_UPLOADED]: {
    ownerCitizenId: string;
    runtimeId: string;
    capabilityId: CapabilityId;
    /** The entries that the relay stored as new entries */
    newEntryCount: number;
    /** The entries that the relay already held */
    duplicateEntryCount: number;
    /** The entries that the relay did not accept */
    refusedEntryCount: number;
    /** The times of the relay. The period starts at the connection or at the end of the previous event of the connection. */
    periodStartedAt: Date;
    periodEndedAt: Date;
  };

  /**
   * One action request of the Remote Control Program with its result (see
   * "Action log" of `docs/architecture/remote-control-program/README.md`),
   * also a request that the relay refused or that reached no runtime. The
   * actor is the user of the requester. The times are the times of the app.
   * `runtimeId` is null when the request reached no runtime. `result` is a
   * value of `ActionResult`. `reason` is null for `applied`, else usually a
   * value of `ActionResultReason` (a runtime can send others).
   */
  [AuditEventType.REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED]: {
    actionRequestId: string;
    requestId: string;
    ownerCitizenId: string;
    requesterCitizenId: string;
    requesterKind: ActionRequesterKind;
    runtimeId: string | null;
    capabilityId: CapabilityId;
    capabilityVersion: number;
    actionName: string;
    /** Null: no hold time */
    holdMilliseconds: number | null;
    result: ActionResult;
    reason: string | null;
    requestedAt: Date;
    completedAt: Date;
  };

  [AuditEventType.GAME_PATCH_CREATED]: {
    gamePatchId: string;
    version: string;
    name: string | null;
    releasedAt: Date;
    isWipe: boolean;
  };

  /** Only a real change writes it */
  [AuditEventType.GAME_PATCH_UPDATED]: {
    gamePatchId: string;
    previousVersion: string;
    newVersion: string;
    previousName: string | null;
    newName: string | null;
    previousReleasedAt: Date;
    newReleasedAt: Date;
    previousIsWipe: boolean;
    newIsWipe: boolean;
  };

  [AuditEventType.GAME_PATCH_DELETED]: {
    gamePatchId: string;
    version: string;
    name: string | null;
    releasedAt: Date;
    isWipe: boolean;
  };

  /** Each new app has a View grant for everyone */
  [AuditEventType.EXTERNAL_APP_CREATED]: {
    externalAppId: string;
    externalApp: AuditExternalApp;
  };

  /**
   * Only a real change writes it. A change of the access writes
   * ACCESS_GRANTS_REPLACED.
   */
  [AuditEventType.EXTERNAL_APP_UPDATED]: {
    externalAppId: string;
    previousExternalApp: AuditExternalApp;
    newExternalApp: AuditExternalApp;
  };

  [AuditEventType.EXTERNAL_APP_DELETED]: {
    externalAppId: string;
    externalApp: AuditExternalApp;
    grants: AuditAccessGrant[];
  };

  /**
   * One change of a setting of the registry (`SETTINGS`, `SETTING_FAMILIES`).
   * The values are the values that applied: the default of the key without a
   * row. The owner columns are null for an admin setting. `oauthClientId` is
   * the client of the grant, thus the event keeps it after the grant is
   * purged.
   */
  [AuditEventType.SETTING_UPDATED]: {
    key: string;
    scope: SettingScope;
    citizenId: string | null;
    oauthGrantId: string | null;
    oauthClientId: string | null;
    oldValue: SettingValue;
    newValue: SettingValue;
  };

  /**
   * Only a real change writes it. A wiki page of an event also gives the id
   * of the event, see `WikiPageAuditScope`.
   */
  [AuditEventType.FAVORITE_UPDATED]: WikiPageAuditScope & {
    citizenId: string;
    subject: FavoriteSubject;
    subjectId: string;
    isFavorite: boolean;
  };

  [AuditEventType.GAME_MFD_DASHBOARD_CREATED]: {
    dashboardId: string;
    name: string;
  };

  [AuditEventType.GAME_MFD_DASHBOARD_UPDATED]: {
    dashboardId: string;
    previousName: string;
    name: string;
  };

  [AuditEventType.GAME_MFD_DASHBOARD_DUPLICATED]: {
    dashboardId: string;
    name: string;
    sourceDashboardId: string;
    sourceName: string;
  };

  [AuditEventType.GAME_MFD_DASHBOARD_DELETED]: {
    dashboardId: string;
    name: string;
  };

  [AuditEventType.CURRENT_USER_READ]: ReadAuditEventData;
  [AuditEventType.USER_READ]: ReadAuditEventData;
  [AuditEventType.USERS_LISTED]: ReadAuditEventData;
  [AuditEventType.CITIZEN_READ]: ReadAuditEventData;
  [AuditEventType.ORGANIZATION_READ]: ReadAuditEventData;
  [AuditEventType.CITIZEN_NOTES_LISTED]: ReadAuditEventData;
  [AuditEventType.CITIZENS_LISTED]: ReadAuditEventData;
  [AuditEventType.CITIZENS_AND_ORGANIZATIONS_SEARCHED]: ReadAuditEventData;
  [AuditEventType.ROLE_READ]: ReadAuditEventData;
  [AuditEventType.ROLES_LISTED]: ReadAuditEventData;
  [AuditEventType.ROLE_TAGS_LISTED]: ReadAuditEventData;
  [AuditEventType.PERMISSION_CATALOG_READ]: ReadAuditEventData;
  [AuditEventType.PENALTY_ENTRIES_LISTED]: ReadAuditEventData;
  [AuditEventType.OWN_SHIPS_LISTED]: ReadAuditEventData;
  [AuditEventType.ORGANIZATION_FLEET_LISTED]: ReadAuditEventData;
  [AuditEventType.SHIP_VARIANTS_SEARCHED]: ReadAuditEventData;
  [AuditEventType.SHIP_VARIANT_READ]: ReadAuditEventData;
  [AuditEventType.SHIP_MANUFACTURERS_LISTED]: ReadAuditEventData;
  [AuditEventType.WIKI_PAGE_READ]: ReadAuditEventData;
  [AuditEventType.WIKI_PAGES_LISTED]: ReadAuditEventData;
  [AuditEventType.WIKI_SEARCHED]: ReadAuditEventData;
  [AuditEventType.EVENT_READ]: ReadAuditEventData;
  [AuditEventType.EVENTS_LISTED]: ReadAuditEventData;
  [AuditEventType.EVENT_LINEUP_READ]: ReadAuditEventData;
  [AuditEventType.TASK_READ]: ReadAuditEventData;
  [AuditEventType.TASKS_LISTED]: ReadAuditEventData;
  [AuditEventType.MANUAL_NOTIFICATIONS_LISTED]: ReadAuditEventData;
  [AuditEventType.OWN_NOTIFICATIONS_LISTED]: ReadAuditEventData;
  [AuditEventType.CHANGELOG_ENTRIES_LISTED]: ReadAuditEventData;
  [AuditEventType.AUDIT_EVENTS_LISTED]: ReadAuditEventData;
  [AuditEventType.STATISTICS_LISTED]: ReadAuditEventData;
  [AuditEventType.STATISTIC_READ]: ReadAuditEventData;
  [AuditEventType.GAME_PATCHES_LISTED]: ReadAuditEventData;
  [AuditEventType.EXTERNAL_APPS_LISTED]: ReadAuditEventData;
  [AuditEventType.GAME_MFD_DASHBOARDS_LISTED]: ReadAuditEventData;
  [AuditEventType.GAME_MFD_DASHBOARD_READ]: ReadAuditEventData;
  [AuditEventType.GAME_MFD_CATALOG_READ]: ReadAuditEventData;
  /**
   * The web app writes one for each finished search, with the place of the
   * search in the arguments
   */
  [AuditEventType.CONTENT_SEARCHED]: ReadAuditEventData;
}

/**
 * The payload type is tied to the event type so writers can't emit a payload
 * the system log doesn't know how to render.
 */
export type AuditEventInput =
  | {
      [Key in AuditEventType]: {
        type: Key;
        data: AuditEventDataByType[Key];
        createdById?: string | null;
      };
    }[AuditEventType]
  /**
   * All read types have the same payload. This member accepts an event whose
   * type is a union of the read types (the MCP registry writes such events):
   * TypeScript compares a union of more than 25 types with the members above
   * not one by one.
   */
  | {
      type: ReadAuditEventType;
      data: ReadAuditEventData;
      createdById?: string | null;
    };
