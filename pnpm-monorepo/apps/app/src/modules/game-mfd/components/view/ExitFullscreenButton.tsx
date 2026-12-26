"use client";

import clsx from "clsx";
import { useEffect, useState } from "react";
import { FaCompress } from "react-icons/fa6";

const VISIBLE_MILLISECONDS = 3_000;

interface Props {
  readonly onExit: () => void;
}

/**
 * Hidden until the user moves the mouse, presses a key or taps a place
 * without a key. A tap on a key of the dashboard does not show it, else the
 * next tap could hit it.
 */
export const ExitFullscreenButton = ({ onExit }: Props) => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    let timeout: number | undefined;

    const hideLater = () => {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(
        () => setIsVisible(false),
        VISIBLE_MILLISECONDS,
      );
    };
    const show = (event: Event) => {
      const isTouch =
        event instanceof PointerEvent && event.pointerType !== "mouse";
      const isOnKey =
        event.target instanceof Element && event.target.closest("button, a");
      if (isTouch && isOnKey) return;

      setIsVisible(true);
      hideLater();
    };

    // eslint-disable-next-line react-you-might-not-need-an-effect/no-external-store-subscription -- A timer hides the button: there is no store to read.
    hideLater();
    window.addEventListener("pointermove", show);
    window.addEventListener("pointerdown", show);
    window.addEventListener("keydown", show);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("pointermove", show);
      window.removeEventListener("pointerdown", show);
      window.removeEventListener("keydown", show);
    };
  }, []);

  return (
    <button
      type="button"
      title="Vollbild beenden"
      onClick={onExit}
      className={clsx(
        "absolute top-3 right-3 z-10 grid size-11 cursor-pointer place-items-center border border-neutral-500 bg-black/80 text-lg text-neutral-200 transition-opacity hover:text-white focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white active:bg-neutral-800",
        { "pointer-events-none opacity-0": !isVisible },
      )}
    >
      <FaCompress />
      <span className="sr-only">Vollbild beenden</span>
    </button>
  );
};
