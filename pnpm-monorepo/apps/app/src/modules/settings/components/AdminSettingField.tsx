"use client";

import type { WikiPageTargetOption } from "@/modules/wiki/utils/getWikiPageTargets";
import {
  SettingInputType,
  type SettingInput,
  type SettingValue,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { NumberSettingField } from "./fields/NumberSettingField";
import { RoleListSettingField } from "./fields/RoleListSettingField";
import { TextListSettingField } from "./fields/TextListSettingField";
import { WikiPageSettingField } from "./fields/WikiPageSettingField";

interface Props {
  readonly settingKey: string;
  readonly input: SettingInput;
  /** Parsed with the schema of the key */
  readonly value: SettingValue;
  /** Only for a field of the type `SettingInputType.WikiPage` */
  readonly wikiPageOptions?: readonly WikiPageTargetOption[];
  /** Only for a field of the type `SettingInputType.Number` */
  readonly extra?: ReactNode;
}

const toList = (value: SettingValue) => (Array.isArray(value) ? value : []);

/** The input of a field of a generic tile, see `AdminSettingTiles` */
export const AdminSettingField = ({
  settingKey,
  input,
  value,
  wikiPageOptions = [],
  extra,
}: Props) => {
  switch (input.type) {
    case SettingInputType.Number:
      return (
        <NumberSettingField
          settingKey={settingKey}
          input={input}
          value={typeof value === "number" ? value : input.minimum}
          extra={extra}
        />
      );

    case SettingInputType.RoleList:
      return (
        <RoleListSettingField
          settingKey={settingKey}
          input={input}
          value={toList(value)}
        />
      );

    case SettingInputType.TextList:
      return (
        <TextListSettingField
          settingKey={settingKey}
          input={input}
          value={toList(value)}
        />
      );

    case SettingInputType.WikiPage:
      return (
        <WikiPageSettingField
          settingKey={settingKey}
          input={input}
          value={typeof value === "string" ? value : null}
          options={wikiPageOptions}
        />
      );

    default:
      throw new Error(
        `Unknown setting input: ${JSON.stringify(input satisfies never)}`,
      );
  }
};
