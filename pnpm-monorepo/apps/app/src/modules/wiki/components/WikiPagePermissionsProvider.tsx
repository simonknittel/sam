"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import { WikiPageOwnerMode } from "@sam-monorepo/domain";
import { useState, type ReactNode } from "react";
import {
  FaGlobe,
  FaLock,
  FaPen,
  FaSitemap,
  FaUser,
  FaUsers,
  FaUserShield,
} from "react-icons/fa";
import { updateWikiPagePermissions } from "../actions/updateWikiPagePermissions";
import type {
  WikiPageAccessCitizen,
  WikiPageAccessGroup,
} from "../utils/resolveWikiPageEffectivePermissions";
import { WikiPageCitizenGrantsField } from "./WikiPageCitizenGrantsField";
import {
  WikiPagePermissionsDialog,
  WikiPagePermissionsSection,
} from "./WikiPagePermissionsDialog";
import { WikiPagePermissionsOpenerProvider } from "./WikiPagePermissionsOpener";

interface Props {
  readonly children: ReactNode;
  readonly page: {
    readonly id: string;
    readonly parentId: string | null;
    readonly ownerId: string | null;
    readonly visibility: WikiPageVisibility;
    readonly editability: WikiPageEditability;
    readonly imageUploadability: WikiPageUploadability;
    readonly attachmentUploadability: WikiPageUploadability;
  };
  /** The owner after inheritance */
  readonly effectiveOwner: WikiPageAccessCitizen | null;
  /** Only the effective owner and `wiki;manage` change the owner */
  readonly canTransferOwner: boolean;
  /** See `WikiPageCitizenGrantsField` */
  readonly canPickCitizens: boolean;
  readonly readRoleIds: string[];
  readonly editRoleIds: string[];
  readonly adminRoleIds: string[];
  readonly readCitizenIds: string[];
  readonly editCitizenIds: string[];
  readonly adminCitizenIds: string[];
  /** Titles of the pages supplying inherited settings, for display */
  readonly inheritedFrom: {
    readonly visibility?: string;
    readonly editability?: string;
    readonly imageUploadability?: string;
    readonly attachmentUploadability?: string;
  };
  /** Roles allowed to read the parent page — read access only narrows */
  readonly parentReadRoleIds: string[];
  readonly accessGroups: readonly WikiPageAccessGroup[];
  readonly hasDescendants: boolean;
}

const CASCADE_LABEL = "Auch auf Unterseiten anwenden";
const NOBODY_LABEL = "Niemand außer den Wiki-Managern.";
const RESTRICTED_HINT =
  "Nur der Besitzer, die Manager sowie ausgewählte Rollen und Citizens.";
const RESTRICTED_CHILD_HINT = `${RESTRICTED_HINT} Rollen und Citizens brauchen dafür auch Lesezugriff auf die übergeordnete Seite.`;

export const WikiPagePermissionsProvider = ({
  children,
  page,
  effectiveOwner,
  canTransferOwner,
  canPickCitizens,
  readRoleIds,
  editRoleIds,
  adminRoleIds,
  readCitizenIds,
  editCitizenIds,
  adminCitizenIds,
  inheritedFrom,
  parentReadRoleIds,
  accessGroups,
  hasDescendants,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const openPermissions = () => setIsOpen(true);
  const isRoot = page.parentId === null;

  /**
   * A top-level page has nothing to inherit from: a stored INHERIT (the
   * default of the schema) acts like RESTRICTED there, thus the dialog shows
   * RESTRICTED
   */
  const initialSetting = <Setting extends string>(
    value: Setting,
    inherit: Setting,
    restricted: Setting,
  ): string => (isRoot && value === inherit ? restricted : value);
  const [visibility, setVisibility] = useState(
    initialSetting(
      page.visibility,
      WikiPageVisibility.INHERIT,
      WikiPageVisibility.RESTRICTED,
    ),
  );
  const [editability, setEditability] = useState(
    initialSetting(
      page.editability,
      WikiPageEditability.INHERIT,
      WikiPageEditability.RESTRICTED,
    ),
  );
  const [imageUploadability, setImageUploadability] = useState(
    initialSetting(
      page.imageUploadability,
      WikiPageUploadability.INHERIT,
      WikiPageUploadability.RESTRICTED,
    ),
  );
  const [attachmentUploadability, setAttachmentUploadability] = useState(
    initialSetting(
      page.attachmentUploadability,
      WikiPageUploadability.INHERIT,
      WikiPageUploadability.RESTRICTED,
    ),
  );
  const [ownerMode, setOwnerMode] = useState<WikiPageOwnerMode>(
    page.ownerId ? WikiPageOwnerMode.Explicit : WikiPageOwnerMode.Inherit,
  );
  const [newOwnerId, setNewOwnerId] = useState(page.ownerId);
  /** The own owner after the save. An inherited owner keeps the grants. */
  const ownOwnerId = !canTransferOwner
    ? page.ownerId
    : isRoot || ownerMode === WikiPageOwnerMode.Explicit
      ? newOwnerId
      : null;

  const { formAction } = useAction(updateWikiPagePermissions, {
    onSuccess: () => setIsOpen(false),
  });

  const inheritedHint = (sourceTitle: string | undefined) =>
    sourceTitle
      ? `Wie die übergeordnete Seite, aktuell geerbt von "${sourceTitle}".`
      : "Wie die übergeordnete Seite.";

  return (
    <WikiPagePermissionsOpenerProvider onOpen={openPermissions}>
      {children}

      <WikiPagePermissionsDialog
        isOpen={isOpen}
        onRequestClose={() => setIsOpen(false)}
        formAction={formAction}
        pageId={page.id}
        accessGroups={accessGroups}
        emptyLabel={NOBODY_LABEL}
      >
        <WikiPagePermissionsSection heading="Besitzer">
          <p className="text-sm text-neutral-400">
            Aktueller Besitzer:{" "}
            {effectiveOwner ? (
              <CitizenLink
                citizen={effectiveOwner}
                avatarSize={CitizenAvatarSize.None}
              />
            ) : (
              "kein Besitzer (nur Wiki-Manager)"
            )}
            {!page.ownerId && effectiveOwner ? " (geerbt)" : ""}. Der Besitzer
            hat immer alle Berechtigungen auf die Seite.
          </p>

          {canTransferOwner && (
            <>
              {isRoot ? (
                <input
                  type="hidden"
                  name="ownerMode"
                  value={WikiPageOwnerMode.Explicit}
                />
              ) : (
                <RadioGroup
                  label="Besitzer"
                  name="ownerMode"
                  equalWidth
                  value={ownerMode}
                  onChange={setOwnerMode}
                  items={[
                    {
                      value: WikiPageOwnerMode.Inherit,
                      label: "Geerbt",
                      icon: <FaSitemap />,
                      hint: "Der Besitzer der übergeordneten Seite besitzt auch diese Seite.",
                    },
                    {
                      value: WikiPageOwnerMode.Explicit,
                      label: "Citizen",
                      icon: <FaUser />,
                      hint: "Ein bestimmter Citizen besitzt diese Seite.",
                    },
                  ]}
                />
              )}

              {(isRoot || ownerMode === WikiPageOwnerMode.Explicit) && (
                <CitizenInput
                  name="newOwnerId"
                  defaultValue={newOwnerId ?? undefined}
                  onChange={setNewOwnerId}
                />
              )}

              {hasDescendants && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-neutral-400">
                    {CASCADE_LABEL}
                  </span>
                  <YesNoCheckbox name="cascadeOwner" value="1" />
                </div>
              )}
            </>
          )}
        </WikiPagePermissionsSection>

        <WikiPagePermissionsSection heading="Manager">
          <p className="text-sm text-neutral-400">
            Manager können Berechtigungen ändern sowie Seiten umbenennen,
            verschieben und löschen.
          </p>

          <RolePicker
            mode={ItemPickerMode.Multiple}
            name="adminRole[]"
            label="Rollen"
            defaultValue={adminRoleIds}
            offeredRoleIds={isRoot ? undefined : parentReadRoleIds}
          />

          <WikiPageCitizenGrantsField
            name="adminCitizen"
            label="Citizens als Manager"
            defaultValue={adminCitizenIds}
            canPick={canPickCitizens}
            ownerId={ownOwnerId}
          />

          {hasDescendants && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-400">
                Zusätzliche Manager der Unterseiten entfernen
              </span>
              <YesNoCheckbox name="cascadeAdminRoles" value="1" />
            </div>
          )}
        </WikiPagePermissionsSection>

        <WikiPagePermissionsSection heading="Lesen">
          <RadioGroup
            label="Lesen"
            name="visibility"
            equalWidth
            value={visibility}
            onChange={setVisibility}
            items={[
              /**
               * Only top-level pages can be public: read access never
               * widens downwards, so on a child page "public" would mean
               * exactly what "inherited" already means.
               */
              ...(isRoot
                ? [
                    {
                      value: WikiPageVisibility.PUBLIC,
                      label: "Öffentlich",
                      icon: <FaGlobe />,
                      hint: "Alle mit Wiki-Zugriff können die Seite lesen.",
                    },
                  ]
                : [
                    {
                      value: WikiPageVisibility.INHERIT,
                      label: "Geerbt",
                      icon: <FaSitemap />,
                      hint: inheritedHint(inheritedFrom.visibility),
                    },
                  ]),
              {
                value: WikiPageVisibility.RESTRICTED,
                label: "Eingeschränkt",
                icon: <FaLock />,
                hint: isRoot ? RESTRICTED_HINT : RESTRICTED_CHILD_HINT,
              },
            ]}
          />

          {visibility === WikiPageVisibility.RESTRICTED && (
            <>
              <RolePicker
                mode={ItemPickerMode.Multiple}
                name="readRole[]"
                label="Rollen"
                defaultValue={readRoleIds}
                offeredRoleIds={isRoot ? undefined : parentReadRoleIds}
              />

              <WikiPageCitizenGrantsField
                name="readCitizen"
                label="Citizens, die lesen dürfen"
                defaultValue={readCitizenIds}
                canPick={canPickCitizens}
                ownerId={ownOwnerId}
              />
            </>
          )}

          {hasDescendants && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-400">{CASCADE_LABEL}</span>
              <YesNoCheckbox name="cascadeVisibility" value="1" />
            </div>
          )}
        </WikiPagePermissionsSection>

        <WikiPagePermissionsSection heading="Bearbeiten">
          <RadioGroup
            label="Bearbeiten"
            name="editability"
            equalWidth
            value={editability}
            onChange={setEditability}
            items={[
              ...(isRoot
                ? []
                : [
                    {
                      value: WikiPageEditability.INHERIT,
                      label: "Geerbt",
                      icon: <FaSitemap />,
                      hint: inheritedHint(inheritedFrom.editability),
                    },
                  ]),
              {
                value: WikiPageEditability.ALL,
                label: "Alle",
                icon: <FaUsers />,
                hint: "Alle mit Lese-Zugriff können die Seite bearbeiten.",
              },
              {
                value: WikiPageEditability.RESTRICTED,
                label: "Eingeschränkt",
                icon: <FaLock />,
                hint: isRoot ? RESTRICTED_HINT : RESTRICTED_CHILD_HINT,
              },
            ]}
          />

          {editability === WikiPageEditability.RESTRICTED && (
            <>
              <RolePicker
                mode={ItemPickerMode.Multiple}
                name="editRole[]"
                label="Rollen"
                defaultValue={editRoleIds}
                offeredRoleIds={isRoot ? undefined : parentReadRoleIds}
              />

              <WikiPageCitizenGrantsField
                name="editCitizen"
                label="Citizens, die bearbeiten dürfen"
                defaultValue={editCitizenIds}
                canPick={canPickCitizens}
                ownerId={ownOwnerId}
              />
            </>
          )}

          {hasDescendants && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-400">{CASCADE_LABEL}</span>
              <YesNoCheckbox name="cascadeEditability" value="1" />
            </div>
          )}
        </WikiPagePermissionsSection>

        <WikiPagePermissionsSection heading="Hochladen">
          <p className="text-sm text-neutral-400">
            Wer darf beim Bearbeiten Bilder bzw. Dateianhänge hochladen?
          </p>

          <h4 className="font-bold">Bilder</h4>

          <RadioGroup
            label="Bilder hochladen"
            name="imageUploadability"
            equalWidth
            value={imageUploadability}
            onChange={setImageUploadability}
            items={[
              ...(isRoot
                ? []
                : [
                    {
                      value: WikiPageUploadability.INHERIT,
                      label: "Geerbt",
                      icon: <FaSitemap />,
                      hint: inheritedHint(inheritedFrom.imageUploadability),
                    },
                  ]),
              {
                value: WikiPageUploadability.EDITORS,
                label: "Bearbeiter",
                icon: <FaPen />,
                hint: "Alle, die die Seite bearbeiten dürfen.",
              },
              {
                value: WikiPageUploadability.RESTRICTED,
                label: "Manager",
                icon: <FaUserShield />,
                hint: "Nur die Manager der Seite.",
              },
            ]}
          />

          {hasDescendants && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-400">{CASCADE_LABEL}</span>
              <YesNoCheckbox name="cascadeImageUploadability" value="1" />
            </div>
          )}

          <h4 className="mt-3 font-bold">Dateianhänge</h4>

          <RadioGroup
            label="Dateianhänge hochladen"
            name="attachmentUploadability"
            equalWidth
            value={attachmentUploadability}
            onChange={setAttachmentUploadability}
            items={[
              ...(isRoot
                ? []
                : [
                    {
                      value: WikiPageUploadability.INHERIT,
                      label: "Geerbt",
                      icon: <FaSitemap />,
                      hint: inheritedHint(
                        inheritedFrom.attachmentUploadability,
                      ),
                    },
                  ]),
              {
                value: WikiPageUploadability.EDITORS,
                label: "Bearbeiter",
                icon: <FaPen />,
                hint: "Alle, die die Seite bearbeiten dürfen.",
              },
              {
                value: WikiPageUploadability.RESTRICTED,
                label: "Manager",
                icon: <FaUserShield />,
                hint: "Nur die Manager der Seite.",
              },
            ]}
          />

          {hasDescendants && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-neutral-400">{CASCADE_LABEL}</span>
              <YesNoCheckbox name="cascadeAttachmentUploadability" value="1" />
            </div>
          )}
        </WikiPagePermissionsSection>
      </WikiPagePermissionsDialog>
    </WikiPagePermissionsOpenerProvider>
  );
};
