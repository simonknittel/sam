"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import Note from "@/modules/common/components/Note";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { WikiPageUploadability } from "@sam-monorepo/database/browser";
import {
  BriefingAudienceKind,
  isBriefingAudienceAvailable,
  isBriefingAudienceWithin,
  type BriefingAudience,
} from "@sam-monorepo/domain";
import { useState, type ReactNode } from "react";
import {
  FaGlobe,
  FaPen,
  FaSitemap,
  FaUsers,
  FaUserShield,
} from "react-icons/fa";
import { MdWorkspaces } from "react-icons/md";
import { updateEventWikiPagePermissions } from "../actions/updateEventWikiPagePermissions";
import type { WikiPageTargetOption } from "../utils/getWikiPageTargets";
import type { WikiPageAccessGroup } from "../utils/resolveWikiPageEffectivePermissions";
import {
  WikiPagePermissionsDialog,
  WikiPagePermissionsSection,
} from "./WikiPagePermissionsDialog";
import { WikiPagePermissionsOpenerProvider } from "./WikiPagePermissionsOpener";
import { WikiPageSelect } from "./WikiPageSelect";

interface FlatPosition {
  readonly id: string;
  readonly parentPositionId: string | null;
}

interface Props {
  readonly children: ReactNode;
  readonly pageId: string;
  readonly isRootPage: boolean;
  /**
   * False while the participation of the event is turned off: then the
   * audiences of the participants and of the lineup are not offered
   */
  readonly participationEnabled: boolean;
  /** The own audiences of the page (see `getBriefingAudience()`) */
  readonly viewAudience: BriefingAudience;
  readonly editAudience: BriefingAudience;
  readonly imageUploadability: WikiPageUploadability;
  readonly attachmentUploadability: WikiPageUploadability;
  readonly positionOptions: WikiPageTargetOption[];
  readonly positions: FlatPosition[];
  /** Titles of the pages an INHERIT setting currently takes its value from */
  readonly inheritedFrom: {
    readonly read?: string;
    readonly edit?: string;
    readonly imageUploadability?: string;
    readonly attachmentUploadability?: string;
  };
  /** The effective audiences of the parent: what INHERIT means here */
  readonly parentViewAudience: BriefingAudience | null;
  readonly parentEditAudience: BriefingAudience | null;
  readonly accessGroups: readonly WikiPageAccessGroup[];
}

const MANAGERS_ONLY_LABEL = "Nur die Manager des Events.";

const MANAGERS_ONLY: BriefingAudience = {
  kind: BriefingAudienceKind.Managers,
  positionId: null,
};

/**
 * Rendered only where the viewer may change the audiences: a frozen event has
 * no dialog, so the visibility badge stays plain text there. The manage tier
 * is not configurable — the organizer, the event managers and `event;manage`
 * always manage every page. Editing only offers the audiences inside the
 * viewing audience (and resets to the managers when a narrower viewing
 * audience leaves it outside), like the validation of the server.
 */
export const EventWikiPagePermissionsProvider = ({
  children,
  pageId,
  isRootPage,
  participationEnabled,
  viewAudience: initialViewAudience,
  editAudience: initialEditAudience,
  imageUploadability: initialImageUploadability,
  attachmentUploadability: initialAttachmentUploadability,
  positionOptions,
  positions,
  inheritedFrom,
  parentViewAudience,
  parentEditAudience,
  accessGroups,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const openPermissions = () => setIsOpen(true);
  /**
   * A stored audience that the dialog does not offer shows as its effective
   * meaning: the managers. The root page has nothing to inherit from: its
   * INHERIT also means the managers.
   */
  const isAudienceOffered = (kind: BriefingAudienceKind) =>
    isBriefingAudienceAvailable(kind, participationEnabled) &&
    !(isRootPage && kind === BriefingAudienceKind.Inherit);
  const initialAudience = (audience: BriefingAudience) =>
    isAudienceOffered(audience.kind) ? audience : MANAGERS_ONLY;
  const [viewKind, setViewKind] = useState(
    initialAudience(initialViewAudience).kind,
  );
  const [viewPositionId, setViewPositionId] = useState(
    initialAudience(initialViewAudience).positionId ?? "",
  );
  const [editKind, setEditKind] = useState(
    initialAudience(initialEditAudience).kind,
  );
  /**
   * A stored INHERIT on a root page (the schema default) cannot be offered —
   * the root has nothing to inherit from — so show its effective meaning
   * instead: managers only.
   */
  const initialUploadability = (value: WikiPageUploadability) =>
    isRootPage && value === WikiPageUploadability.INHERIT
      ? WikiPageUploadability.RESTRICTED
      : value;
  const [imageUploadability, setImageUploadability] =
    useState<WikiPageUploadability>(
      initialUploadability(initialImageUploadability),
    );
  const [attachmentUploadability, setAttachmentUploadability] =
    useState<WikiPageUploadability>(
      initialUploadability(initialAttachmentUploadability),
    );
  const { formAction } = useAction(updateEventWikiPagePermissions, {
    onSuccess: () => setIsOpen(false),
  });

  const effectiveView = (
    kind: BriefingAudienceKind,
    positionId: string,
  ): BriefingAudience =>
    kind === BriefingAudienceKind.Inherit
      ? (parentViewAudience ?? MANAGERS_ONLY)
      : { kind, positionId: positionId || null };

  const currentEffectiveView = effectiveView(viewKind, viewPositionId);

  /**
   * An own editing audience "position" always means the position of the
   * viewing audience, so it is valid exactly while viewing is limited to a
   * position. INHERIT resolves to the effective editing audience of the
   * parent, which the rule checks like any other value.
   */
  const isEditChoiceAllowed = (
    kind: BriefingAudienceKind,
    view: BriefingAudience,
  ) => {
    if (kind === BriefingAudienceKind.Position)
      return view.kind === BriefingAudienceKind.Position;
    return isBriefingAudienceWithin(
      kind === BriefingAudienceKind.Inherit
        ? (parentEditAudience ?? MANAGERS_ONLY)
        : { kind, positionId: null },
      view,
      positions,
    );
  };

  const handleViewChange = (
    nextKind: BriefingAudienceKind,
    nextPositionId: string,
  ) => {
    setViewKind(nextKind);
    setViewPositionId(nextPositionId);

    if (!isEditChoiceAllowed(editKind, effectiveView(nextKind, nextPositionId)))
      setEditKind(BriefingAudienceKind.Managers);
  };

  return (
    <WikiPagePermissionsOpenerProvider onOpen={openPermissions}>
      {children}

      <WikiPagePermissionsDialog
        isOpen={isOpen}
        onRequestClose={() => setIsOpen(false)}
        formAction={formAction}
        pageId={pageId}
        accessGroups={accessGroups}
        emptyLabel={MANAGERS_ONLY_LABEL}
      >
        <WikiPagePermissionsSection heading="Manager">
          <p className="text-sm text-neutral-400">
            Der Event-Organisator, die Event-Manager und Rollen mit der
            &quot;Events verwalten&quot;-Berechtigung haben immer vollen Zugriff
            auf alle Seiten dieses Briefings.
          </p>
        </WikiPagePermissionsSection>

        <AudienceSection
          legend="Lesen"
          name="viewAudience"
          audience={viewKind}
          onAudienceChange={(next) => handleViewChange(next, viewPositionId)}
          inheritedFrom={inheritedFrom.read}
          positionHint={
            positionOptions.length > 0
              ? "Alle, die einer Position innerhalb der gewählten Aufstellungs-Gruppe zugewiesen sind."
              : "Das Event hat noch keine passende Aufstellungs-Gruppe."
          }
          isOptionAllowed={isAudienceOffered}
          positionSelect={{
            name: "viewPositionId",
            value: viewPositionId,
            onChange: (next) => handleViewChange(viewKind, next),
            options: positionOptions,
          }}
        >
          {isRootPage && (
            <p className="text-sm text-neutral-400">
              Wer die Startseite lesen darf, sieht den Briefing-Tab des Events.
            </p>
          )}

          {!participationEnabled && (
            <Note
              type="info"
              message="Die Teilnahme an diesem Event ist abgeschaltet. Deshalb stehen „Aufstellung“ und „Teilnehmer“ nicht zur Auswahl, und Seiten, die nur für sie freigegeben sind, können nur die Manager lesen."
            />
          )}
        </AudienceSection>

        <AudienceSection
          legend="Bearbeiten"
          name="editAudience"
          audience={editKind}
          onAudienceChange={setEditKind}
          inheritedFrom={inheritedFrom.edit}
          positionHint="Alle aus der für Lesen gewählten Aufstellungs-Gruppe."
          isOptionAllowed={(kind) =>
            isAudienceOffered(kind) &&
            isEditChoiceAllowed(kind, currentEffectiveView)
          }
        />

        <WikiPagePermissionsSection heading="Hochladen">
          <p className="text-sm text-neutral-400">
            Wer darf beim Bearbeiten Bilder bzw. Dateianhänge hochladen?
          </p>

          <h4 className="font-bold">Bilder</h4>
          <UploadabilityRadioGroup
            name="imageUploadability"
            label="Bilder hochladen"
            value={imageUploadability}
            onChange={setImageUploadability}
            allowInherit={!isRootPage}
            inheritedFrom={inheritedFrom.imageUploadability}
          />

          <h4 className="mt-3 font-bold">Dateianhänge</h4>
          <UploadabilityRadioGroup
            name="attachmentUploadability"
            label="Dateianhänge hochladen"
            value={attachmentUploadability}
            onChange={setAttachmentUploadability}
            allowInherit={!isRootPage}
            inheritedFrom={inheritedFrom.attachmentUploadability}
          />
        </WikiPagePermissionsSection>
      </WikiPagePermissionsDialog>
    </WikiPagePermissionsOpenerProvider>
  );
};

const inheritedHint = (sourceTitle: string | undefined) =>
  sourceTitle
    ? `Wie die übergeordnete Seite, aktuell geerbt von "${sourceTitle}".`
    : "Wie die übergeordnete Seite.";

interface AudienceSectionProps {
  readonly legend: string;
  readonly name: string;
  /** Shown above the options */
  readonly children?: ReactNode;
  readonly audience: BriefingAudienceKind;
  readonly onAudienceChange: (audience: BriefingAudienceKind) => void;
  readonly inheritedFrom?: string;
  readonly positionHint: string;
  /**
   * Drops the options that the root page, the participation switch or, in
   * the edit section, the rule "editing inside viewing" forbids
   */
  readonly isOptionAllowed: (audience: BriefingAudienceKind) => boolean;
  /** Only viewing picks a position; editing follows the one of viewing */
  readonly positionSelect?: {
    readonly name: string;
    readonly value: string;
    readonly onChange: (positionId: string) => void;
    readonly options: WikiPageTargetOption[];
  };
}

const AudienceSection = ({
  legend,
  name,
  children,
  audience,
  onAudienceChange,
  inheritedFrom,
  positionHint,
  isOptionAllowed,
  positionSelect,
}: AudienceSectionProps) => {
  const items = [
    {
      value: BriefingAudienceKind.Inherit,
      label: "Geerbt",
      icon: <FaSitemap />,
      hint: inheritedHint(inheritedFrom),
    },
    {
      value: BriefingAudienceKind.Managers,
      label: "Manager",
      icon: <FaUserShield />,
      hint: "Nur der Organisator und die Manager des Events.",
    },
    {
      value: BriefingAudienceKind.Position,
      label: "Aufstellung",
      icon: <MdWorkspaces />,
      hint: positionHint,
    },
    {
      value: BriefingAudienceKind.Participants,
      label: "Teilnehmer",
      icon: <FaUsers />,
      hint: "Alle, die dem Event zugesagt haben.",
    },
    {
      value: BriefingAudienceKind.All,
      label: "Alle",
      icon: <FaGlobe />,
      hint: "Alle mit Zugriff auf Events.",
    },
  ].filter((item) => isOptionAllowed(item.value));

  return (
    <WikiPagePermissionsSection heading={legend}>
      {children}

      <RadioGroup
        label={legend}
        name={name}
        equalWidth
        value={audience}
        /** RadioGroup is string-typed; the items only carry enum values */
        onChange={(next) => onAudienceChange(next as BriefingAudienceKind)}
        items={items}
      />

      {positionSelect && audience === BriefingAudienceKind.Position && (
        <WikiPageSelect
          name={positionSelect.name}
          value={positionSelect.value}
          onChange={(event) => positionSelect.onChange(event.target.value)}
          required
          className="w-full"
          targets={positionSelect.options}
          emptyOptionLabel="Position wählen …"
        />
      )}
    </WikiPagePermissionsSection>
  );
};

interface UploadabilityRadioGroupProps {
  readonly name: string;
  readonly label: string;
  readonly value: WikiPageUploadability;
  readonly onChange: (value: WikiPageUploadability) => void;
  readonly allowInherit: boolean;
  readonly inheritedFrom?: string;
}

const UploadabilityRadioGroup = ({
  name,
  label,
  value,
  onChange,
  allowInherit,
  inheritedFrom,
}: UploadabilityRadioGroupProps) => {
  return (
    <RadioGroup
      label={label}
      name={name}
      equalWidth
      value={value}
      onChange={(next) => onChange(next as WikiPageUploadability)}
      items={[
        ...(allowInherit
          ? [
              {
                value: WikiPageUploadability.INHERIT,
                label: "Geerbt",
                icon: <FaSitemap />,
                hint: inheritedHint(inheritedFrom),
              },
            ]
          : []),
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
          hint: "Nur die Manager des Events.",
        },
      ]}
    />
  );
};
