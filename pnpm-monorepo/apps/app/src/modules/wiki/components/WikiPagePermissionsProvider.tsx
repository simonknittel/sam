"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import {
  Collapsible,
  CollapsibleVariant,
} from "@/modules/common/components/Collapsible";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import Modal, { ModalFooter } from "@/modules/common/components/Modal";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import { useState, type ReactNode } from "react";
import {
  FaGlobe,
  FaLock,
  FaPen,
  FaSave,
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
import { WikiPageAccessTable } from "./WikiPageAccessTable";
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
  readonly readRoleIds: string[];
  readonly editRoleIds: string[];
  readonly adminRoleIds: string[];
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

export const WikiPagePermissionsProvider = ({
  children,
  page,
  effectiveOwner,
  readRoleIds,
  editRoleIds,
  adminRoleIds,
  inheritedFrom,
  parentReadRoleIds,
  accessGroups,
  hasDescendants,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const openPermissions = () => setIsOpen(true);
  const isRoot = page.parentId === null;

  const [visibility, setVisibility] = useState<string>(page.visibility);
  const [editability, setEditability] = useState<string>(page.editability);
  const [imageUploadability, setImageUploadability] = useState<string>(
    page.imageUploadability,
  );
  const [attachmentUploadability, setAttachmentUploadability] =
    useState<string>(page.attachmentUploadability);
  const [ownerMode, setOwnerMode] = useState<string>(
    page.ownerId ? "explicit" : "inherit",
  );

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

      <Modal
        isOpen={isOpen}
        onRequestClose={() => setIsOpen(false)}
        className="w-160"
        heading={<h2>Berechtigungen</h2>}
      >
        <form action={formAction}>
          <input type="hidden" name="id" value={page.id} />

          <Collapsible
            variant={CollapsibleVariant.Section}
            heading="Wer hat Zugriff?"
          >
            <WikiPageAccessTable
              groups={accessGroups}
              emptyLabel={NOBODY_LABEL}
            />
          </Collapsible>

          <Collapsible
            className="mt-4"
            variant={CollapsibleVariant.Section}
            heading="Besitzer"
            defaultExpanded
          >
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

            {isRoot ? (
              <input type="hidden" name="ownerMode" value="explicit" />
            ) : (
              <RadioGroup
                label="Besitzer"
                name="ownerMode"
                equalWidth
                value={ownerMode}
                onChange={setOwnerMode}
                items={[
                  {
                    value: "inherit",
                    label: "Geerbt",
                    icon: <FaSitemap />,
                    hint: "Der Besitzer der übergeordneten Seite besitzt auch diese Seite.",
                  },
                  {
                    value: "explicit",
                    label: "Citizen",
                    icon: <FaUser />,
                    hint: "Ein bestimmter Citizen besitzt diese Seite.",
                  },
                ]}
              />
            )}

            {(isRoot || ownerMode === "explicit") && (
              <CitizenInput
                name="newOwnerId"
                defaultValue={page.ownerId ?? undefined}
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
          </Collapsible>

          <Collapsible
            className="mt-4"
            variant={CollapsibleVariant.Section}
            heading="Manager"
            defaultExpanded
          >
            <p className="text-sm text-neutral-400">
              Manager können Berechtigungen ändern sowie Seiten umbenennen,
              verschieben und löschen.
            </p>

            <RolePicker
              mode={ItemPickerMode.Multiple}
              name="adminRole[]"
              defaultValue={adminRoleIds}
              offeredRoleIds={isRoot ? undefined : parentReadRoleIds}
            />

            {hasDescendants && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-neutral-400">
                  Zusätzliche Manager der Unterseiten entfernen
                </span>
                <YesNoCheckbox name="cascadeAdminRoles" value="1" />
              </div>
            )}
          </Collapsible>

          <Collapsible
            className="mt-4"
            variant={CollapsibleVariant.Section}
            heading="Lesen"
            defaultExpanded
          >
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
                  hint: isRoot
                    ? "Nur der Besitzer, die Manager und ausgewählte Rollen."
                    : `Nur der Besitzer, die Manager und ausgewählte Rollen. Zur Auswahl stehen nur Rollen, die auch die übergeordnete Seite lesen dürfen.`,
                },
              ]}
            />

            {visibility === WikiPageVisibility.RESTRICTED && (
              <RolePicker
                mode={ItemPickerMode.Multiple}
                name="readRole[]"
                defaultValue={readRoleIds}
                offeredRoleIds={isRoot ? undefined : parentReadRoleIds}
              />
            )}

            {hasDescendants && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-neutral-400">
                  {CASCADE_LABEL}
                </span>
                <YesNoCheckbox name="cascadeVisibility" value="1" />
              </div>
            )}
          </Collapsible>

          <Collapsible
            className="mt-4"
            variant={CollapsibleVariant.Section}
            heading="Bearbeiten"
            defaultExpanded
          >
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
                  hint: isRoot
                    ? "Nur der Besitzer, die Manager und ausgewählte Rollen."
                    : `Nur der Besitzer, die Manager und ausgewählte Rollen. Zur Auswahl stehen nur Rollen, die auch die übergeordnete Seite lesen dürfen.`,
                },
              ]}
            />

            {editability === WikiPageEditability.RESTRICTED && (
              <RolePicker
                mode={ItemPickerMode.Multiple}
                name="editRole[]"
                defaultValue={editRoleIds}
                offeredRoleIds={isRoot ? undefined : parentReadRoleIds}
              />
            )}

            {hasDescendants && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-neutral-400">
                  {CASCADE_LABEL}
                </span>
                <YesNoCheckbox name="cascadeEditability" value="1" />
              </div>
            )}
          </Collapsible>

          <Collapsible
            className="mt-4"
            variant={CollapsibleVariant.Section}
            heading="Hochladen"
            defaultExpanded
          >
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
                <span className="text-sm text-neutral-400">
                  {CASCADE_LABEL}
                </span>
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
                <span className="text-sm text-neutral-400">
                  {CASCADE_LABEL}
                </span>
                <YesNoCheckbox
                  name="cascadeAttachmentUploadability"
                  value="1"
                />
              </div>
            )}
          </Collapsible>

          <ModalFooter>
            <SubmitButton icon={<FaSave />}>Speichern</SubmitButton>
          </ModalFooter>
        </form>
      </Modal>
    </WikiPagePermissionsOpenerProvider>
  );
};
