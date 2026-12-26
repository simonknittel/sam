import { FireworkBurst } from "./FireworkBurst";

/**
 * A negative delay starts a burst in the middle of its cycle, thus the bursts
 * never fire together.
 *
 * The tones stay below full strength, because the bursts lie behind the
 * greeting.
 */
const BURST_CLASS_NAMES = [
  "-top-6 left-[30%] size-24 text-amber-300/50 [animation-delay:-2.4s]",
  "-bottom-8 left-[48%] size-28 text-orange-300/50 [animation-delay:-0.9s]",
  "-top-4 left-[62%] size-20 text-yellow-200/60 [animation-delay:-1.8s]",
  "-right-4 -top-6 size-36 text-amber-300/75 [animation-delay:-0.2s]",
  "right-28 -bottom-4 size-24 text-yellow-200/70 [animation-delay:-1.3s]",
];

export const NewYearBannerDecoration = () => (
  <>
    {BURST_CLASS_NAMES.map((className) => (
      <FireworkBurst key={className} className={className} />
    ))}
  </>
);
