import { useEffect } from "react";

/**
 * Keeps the display on while `isActive` is true. The browser ends the lock
 * when the tab is hidden, thus the hook takes a new one after that. A browser
 * without the API, or one that refuses (low battery), changes nothing.
 */
export const useWakeLock = (isActive: boolean) => {
  useEffect(() => {
    if (!isActive || !("wakeLock" in navigator)) return;

    let isStopped = false;
    let lock: WakeLockSentinel | null = null;

    const request = () => {
      if (document.visibilityState !== "visible") return;

      navigator.wakeLock
        .request("screen")
        .then((newLock) => {
          if (isStopped) void newLock.release();
          else lock = newLock;
        })
        .catch(() => undefined);
    };

    request();
    document.addEventListener("visibilitychange", request);

    return () => {
      isStopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [isActive]);
};
