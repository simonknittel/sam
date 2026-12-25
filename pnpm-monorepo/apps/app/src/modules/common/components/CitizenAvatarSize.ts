/** Not in the client component, thus a server component can read the values. */
export enum CitizenAvatarSize {
  /**
   * 1.25 em: it follows the size of the text and stays inside its line
   * height, thus no line gets taller
   */
  Text = "text",
  /** 24 pixels, for table cells and rows with a 32-pixel line */
  Row = "row",
  /** 32 pixels */
  List = "list",
  None = "none",
}

/** With the space to the name after the avatar */
export const AVATAR_SIZE_CLASS_NAMES: Readonly<
  Record<CitizenAvatarSize, string>
> = {
  [CitizenAvatarSize.Text]: "mr-[0.3em] size-[1.25em] align-[-0.25em]",
  [CitizenAvatarSize.Row]: "mr-1.5 size-6 align-middle",
  [CitizenAvatarSize.List]: "mr-2 size-8 align-middle",
  [CitizenAvatarSize.None]: "hidden",
};
