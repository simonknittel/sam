import { useEffect, useState } from "react";

/**
 * The fullscreen mode of a part of the page. The part covers the app with CSS
 * (`isFullscreen`), and the browser hides its bars. The fullscreen element is
 * the whole document, thus toasts and dialogs stay visible. A browser without
 * the Fullscreen API (Safari on the iPhone) still has the first part.
 */
export const useFullscreen = () => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;

    // For example after the key Escape
    const handleChange = () => {
      if (document.fullscreenElement === null) setIsFullscreen(false);
    };
    document.addEventListener("fullscreenchange", handleChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleChange);
      if (document.fullscreenElement !== null)
        void document.exitFullscreen().catch(() => undefined);
    };
  }, [isFullscreen]);

  const enter = () => {
    setIsFullscreen(true);
    // A refusal of the browser keeps the CSS part
    if (document.fullscreenEnabled)
      void document.documentElement.requestFullscreen().catch(() => undefined);
  };

  return { isFullscreen, enter, exit: () => setIsFullscreen(false) };
};
