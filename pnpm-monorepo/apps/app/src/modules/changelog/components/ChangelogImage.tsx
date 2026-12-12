import Image, { type StaticImageData } from "next/image";

/**
 * The width of the content column of the changelog. The layout limits the
 * column to `max-w-prose` (65ch). With the usual system fonts, 65ch is at
 * most 664 px. The paddings of the page, the day card, the list and the entry
 * use 125 px of it from the `lg` breakpoint, and 93 px below it (see the
 * changelog layout, Day and DayItemContainer). Below a width of 664 px, the
 * viewport limits the column.
 */
const SIZES =
  "(min-width: 64rem) 539px, (min-width: 664px) 571px, calc(100vw - 93px)";

interface Props {
  readonly src: StaticImageData;
  readonly alt: string;
  /**
   * Set this for an image which is likely above the fold of its quarter page,
   * for example in the first entry. Such an image loads at once. All other
   * images load only when they come near the viewport.
   */
  readonly isAboveTheFold: boolean;
}

/**
 * A screenshot in a changelog entry. Many screenshots are much wider than the
 * content column, thus the browser gets a variant for the width of the column
 * instead of the original.
 */
export const ChangelogImage = ({ src, alt, isAboveTheFold }: Props) => {
  return (
    <Image
      src={src}
      alt={alt}
      sizes={SIZES}
      loading={isAboveTheFold ? "eager" : "lazy"}
    />
  );
};
