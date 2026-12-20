"use client";

import { Link } from "@/modules/common/components/Link";
import type { ReactNode } from "react";
import { FaCheck, FaXmark } from "react-icons/fa6";
import {
  GRANT_KINDS_TEXT,
  HISTORY_UPLOADED_DATA_TEXT,
  PRIVATE_HISTORY_TEXT,
  SELECT_LOG_FOLDER_TEXT,
} from "../../utils/remoteControlProgramTexts";
import { BetaBadge } from "./BetaBadge";
import { SharingPopoverSection } from "./SharingPopoverSection";
import {
  BROWSER_RUNTIME_LOCATION,
  getSharingPopoverLocationLabel,
  SHARING_POPOVER_RUNTIME_TAB_LABELS,
  SHARING_POPOVER_TAB_LABELS,
  SharingPopoverRuntimeTab,
  SharingPopoverTab,
  type SharingPopoverLocation,
} from "./SharingPopoverTab";
import {
  SharingPopoverTopic,
  SharingPopoverTopicList,
} from "./SharingPopoverTopic";

interface Part {
  readonly name: string;
  readonly description: string;
}

interface ConsumerPart extends Part {
  readonly href: string;
  readonly isBeta: boolean;
}

interface RuntimePart {
  /** The sub-tab of the runtime */
  readonly tab: SharingPopoverRuntimeTab;
  readonly description: string;
}

enum ConnectorSupport {
  Available = "available",
  Beta = "beta",
  NotPossible = "not_possible",
}

interface ConnectorPart extends Part {
  readonly support: Readonly<
    Record<SharingPopoverRuntimeTab, ConnectorSupport>
  >;
}

const RUNTIMES: readonly RuntimePart[] = [
  {
    tab: SharingPopoverRuntimeTab.DesktopCompanion,
    description: "Eine Desktop-App für Windows",
  },
  {
    tab: SharingPopoverRuntimeTab.Browser,
    description: "Läuft, solange ein Tab mit SAM geöffnet ist",
  },
];

const CONNECTORS: readonly ConnectorPart[] = [
  {
    name: "Game Logs",
    description: "Liest die Log-Dateien von Star Citizen",
    support: {
      [SharingPopoverRuntimeTab.DesktopCompanion]: ConnectorSupport.Beta,
      [SharingPopoverRuntimeTab.Browser]: ConnectorSupport.Available,
    },
  },
  {
    name: "Game Telemetry",
    description:
      "Liest Live-Daten wie Gesundheit und Standort direkt aus dem laufenden Spiel",
    support: {
      [SharingPopoverRuntimeTab.DesktopCompanion]: ConnectorSupport.Beta,
      [SharingPopoverRuntimeTab.Browser]: ConnectorSupport.NotPossible,
    },
  },
];

const CONSUMERS: readonly ConsumerPart[] = [
  {
    name: "Log Analyzer",
    description: "zeigt die Game Logs",
    href: "/app/tools/log-analyzer",
    isBeta: false,
  },
  {
    name: "aUEC Wallet",
    description: "zeigt den Verlauf des Kontostands",
    href: "/app/auec-wallet",
    isBeta: false,
  },
  {
    name: "Event-Aufstellung",
    description: "zeigt den Live-Status der Teilnehmer",
    href: "/app/events",
    isBeta: true,
  },
  {
    name: "Game Telemetry Inspector",
    description: "zeigt alle Daten der Game Telemetry und löst Aktionen aus",
    href: "/app/game-telemetry-inspector",
    isBeta: true,
  },
  {
    name: "Game MFD",
    description:
      "zeigt deine eigenen Live-Daten wie in einem Cockpit und löst Aktionen aus",
    href: "/app/game-mfd",
    isBeta: true,
  },
];

interface Props {
  readonly onOpenLocation: (location: SharingPopoverLocation) => void;
}

/** What the Remote Control Program is, and what its parts do */
export const StartSection = ({ onOpenLocation }: Props) => {
  const renderTabLink = (location: SharingPopoverLocation) => (
    <TabLink location={location} onOpenLocation={onOpenLocation} />
  );

  return (
    <SharingPopoverSection
      heading={SHARING_POPOVER_TAB_LABELS[SharingPopoverTab.Start]}
    >
      <p className="text-sm text-neutral-400">
        Das Remote Control Program dient als zentrale Schnittstelle, um deine
        Daten aus Star Citizen mit dem SAM und anderen Membern zu teilen.
      </p>

      <div className="flex flex-col gap-2 rounded-secondary border border-white/10 p-3">
        <h4 className="font-bold">Quick Start</h4>

        <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-neutral-400">
          <li>
            Öffne {renderTabLink(BROWSER_RUNTIME_LOCATION)}.{" "}
            {SELECT_LOG_FOLDER_TEXT}
          </li>
          <li>Wähle aus, welche Daten hochgeladen werden sollen.</li>
          <li>
            Lege unter {renderTabLink({ tab: SharingPopoverTab.Grants })} fest,
            wer deine Daten sehen darf.
          </li>
        </ol>
      </div>

      <SharingPopoverTopicList>
        <SharingPopoverTopic title="Runtimes und Connectors">
          <p>
            Eine Runtime liest auf deinem Rechner Daten aus Star Citizen und
            lädt sie zu SAM hoch. Connectors sind ihre Datenquellen. Was davon
            hochgeladen wird, entscheidest du selbst. Alles andere bleibt auf
            deinem Rechner.
          </p>
          <SupportMatrix onOpenLocation={onOpenLocation} />
        </SharingPopoverTopic>

        <SharingPopoverTopic title="Consumer Apps">
          <p>Diese Apps zeigen die Daten an, die du und andere teilen.</p>
          <ConsumerList consumers={CONSUMERS} />
        </SharingPopoverTopic>

        <SharingPopoverTopic title="Freigaben">
          <p>
            Eine Freigabe legt fest, wer deine Daten sehen darf: ein bestimmter
            Citizen, alle mit bestimmten Rollen, die Teilnehmer eines Events
            oder alle, die das Remote Control Program nutzen. Unter{" "}
            {renderTabLink({ tab: SharingPopoverTab.Grants })} kannst du sie
            erstellen und jederzeit widerrufen. {GRANT_KINDS_TEXT} Eine
            Live-Freigabe und eine Aktionsfreigabe kannst du auch zeitlich
            begrenzen.
          </p>
        </SharingPopoverTopic>

        <SharingPopoverTopic title="Ältere Daten">
          <p>
            {PRIVATE_HISTORY_TEXT} Eine Verlaufsfreigabe gilt, bis du sie
            widerrufst, auch für die Daten von vor der Freigabe.{" "}
            {HISTORY_UPLOADED_DATA_TEXT}
          </p>
        </SharingPopoverTopic>
      </SharingPopoverTopicList>
    </SharingPopoverSection>
  );
};

interface TabLinkProps {
  readonly location: SharingPopoverLocation;
  readonly onOpenLocation: (location: SharingPopoverLocation) => void;
  /** The name of the tab and the sub-tab by default */
  readonly children?: ReactNode;
}

const TabLink = ({ location, onOpenLocation, children }: TabLinkProps) => {
  return (
    <button
      type="button"
      onClick={() => onOpenLocation(location)}
      className="cursor-pointer text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
    >
      {children ?? getSharingPopoverLocationLabel(location)}
    </button>
  );
};

interface SupportMatrixProps {
  readonly onOpenLocation: (location: SharingPopoverLocation) => void;
}

/** Which runtime supports which connector */
const SupportMatrix = ({ onOpenLocation }: SupportMatrixProps) => {
  return (
    <table className="mt-1 w-full table-fixed border-collapse text-left">
      <caption className="sr-only">
        Welche Runtime welchen Connector unterstützt
      </caption>

      <thead>
        <tr className="border-b border-white/10 align-top">
          <td className="w-2/5" />

          {RUNTIMES.map((runtime) => (
            <th key={runtime.tab} scope="col" className="px-2 pb-2 font-normal">
              <TabLink
                location={{
                  tab: SharingPopoverTab.Runtimes,
                  runtimeTab: runtime.tab,
                }}
                onOpenLocation={onOpenLocation}
              >
                {SHARING_POPOVER_RUNTIME_TAB_LABELS[runtime.tab]}
              </TabLink>

              <span className="block text-xs text-neutral-500">
                {runtime.description}
              </span>
            </th>
          ))}
        </tr>
      </thead>

      <tbody>
        {CONNECTORS.map((connector) => (
          <tr
            key={connector.name}
            className="border-b border-white/10 align-top last:border-b-0"
          >
            <th scope="row" className="py-2 pr-2 font-normal">
              <span className="text-neutral-200">{connector.name}</span>
              <span className="block text-xs text-neutral-500">
                {connector.description}
              </span>
            </th>

            {RUNTIMES.map((runtime) => (
              <td key={runtime.tab} className="px-2 py-2">
                <span className="flex h-5 items-center">
                  <SupportLabel support={connector.support[runtime.tab]} />
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

interface SupportLabelProps {
  readonly support: ConnectorSupport;
}

const SupportLabel = ({ support }: SupportLabelProps) => {
  switch (support) {
    case ConnectorSupport.Available:
      return (
        <span className="flex items-center gap-1 text-xs text-neutral-300">
          <FaCheck aria-hidden className="text-green-500" />
          Unterstützt
        </span>
      );

    case ConnectorSupport.Beta:
      return <BetaBadge />;

    case ConnectorSupport.NotPossible:
      return (
        <span className="flex items-center gap-1 text-xs text-neutral-500">
          <FaXmark aria-hidden className="text-red-500" />
          Nicht möglich
        </span>
      );

    default:
      throw new Error(`Unknown support: ${support satisfies never}`);
  }
};

interface ConsumerListProps {
  readonly consumers: readonly ConsumerPart[];
}

const ConsumerList = ({ consumers }: ConsumerListProps) => {
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5">
      {consumers.map((consumer) => (
        <li key={consumer.name}>
          <Link
            href={consumer.href}
            className="text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
          >
            {consumer.name}
          </Link>
          : {consumer.description} {consumer.isBeta && <BetaBadge />}
        </li>
      ))}
    </ul>
  );
};
