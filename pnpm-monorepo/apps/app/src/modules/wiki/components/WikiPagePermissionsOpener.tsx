"use client";

import {
  createContext,
  useContext,
  type ReactElement,
  type ReactNode,
} from "react";

/** Renders the permissions dialog with the given element as its trigger */
type RenderWikiPagePermissionsDialog = (trigger: ReactElement) => ReactNode;

const WikiPagePermissionsOpenerContext = createContext<
  RenderWikiPagePermissionsDialog | undefined
>(undefined);

interface Props {
  readonly children: ReactNode;
  readonly renderDialog: RenderWikiPagePermissionsDialog;
}

/**
 * Hands the permissions dialog to triggers outside the dialog's own markup —
 * the lock button in the action row and the visibility badge in the metadata
 * line. Both wiki models bring their own dialog and share these two triggers.
 * Each trigger renders the dialog itself, thus the focus goes back to it when
 * the dialog closes.
 */
export const WikiPagePermissionsOpenerProvider = ({
  children,
  renderDialog,
}: Props) => (
  <WikiPagePermissionsOpenerContext value={renderDialog}>
    {children}
  </WikiPagePermissionsOpenerContext>
);

/**
 * Unlike the other wiki contexts this one must not throw when it is
 * missing: a dialog is only rendered for viewers who may change the
 * permissions, while the badge renders for every reader — without a dialog
 * it stays plain text.
 */
export const useWikiPagePermissionsDialog = () =>
  useContext(WikiPagePermissionsOpenerContext);
