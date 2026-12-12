"use client";

import { createContext, use } from "react";

const SettingDraftValueContext = createContext<string | null>(null);

export const SettingDraftValueProvider = SettingDraftValueContext;

/**
 * The value of the input of a field before the save, for an extra of the
 * field (see `AdminSettingTiles`). Null outside of a field with a draft
 * value.
 */
export const useSettingDraftValue = () => use(SettingDraftValueContext);
