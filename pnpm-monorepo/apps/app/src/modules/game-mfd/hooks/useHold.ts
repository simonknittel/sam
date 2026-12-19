import {
  useEffect,
  useEffectEvent,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

interface Options {
  readonly durationMilliseconds: number;
  readonly isDisabled: boolean;
  /** Only after the full time without an interruption */
  readonly onComplete: () => void;
}

const isActivationKey = ({ key }: KeyboardEvent) =>
  key === " " || key === "Enter";

/**
 * A press that must last. It ends without an effect when the user releases
 * it, moves the pointer away, or leaves the window.
 */
export const useHold = ({
  durationMilliseconds,
  isDisabled,
  onComplete,
}: Options) => {
  const [isHolding, setIsHolding] = useState(false);
  /** From 0 to 1. Not a CSS animation: reduced motion must not hide it. */
  const [progress, setProgress] = useState(0);

  const stop = () => {
    setIsHolding(false);
    setProgress(0);
  };

  /**
   * Gives false when the hold ended. The next frame can come before the render
   * with the new state, thus it must not complete the hold a second time.
   */
  const handleFrame = useEffectEvent((elapsedMilliseconds: number) => {
    if (isDisabled) {
      stop();
      return false;
    }

    if (elapsedMilliseconds < durationMilliseconds) {
      setProgress(Math.max(elapsedMilliseconds / durationMilliseconds, 0));
      return true;
    }

    stop();
    onComplete();
    return false;
  });

  useEffect(() => {
    if (!isHolding) return;

    const startTime = performance.now();
    const step = (time: number) => {
      if (handleFrame(time - startTime)) frame = requestAnimationFrame(step);
    };
    let frame = requestAnimationFrame(step);

    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [isHolding]);

  const start = () => {
    if (!isDisabled) setIsHolding(true);
  };

  return {
    progress,
    isHolding,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        // Touch captures the pointer, and then no leave event comes
        const { target, pointerId } = event;
        if (target instanceof Element && target.hasPointerCapture(pointerId))
          target.releasePointerCapture(pointerId);
        start();
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onKeyDown: (event: KeyboardEvent) => {
        if (!isActivationKey(event)) return;
        event.preventDefault();
        if (!event.repeat) start();
      },
      onKeyUp: stop,
      onBlur: stop,
      onContextMenu: (event: { readonly preventDefault: () => void }) =>
        event.preventDefault(),
    },
  };
};
