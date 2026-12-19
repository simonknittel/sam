import { useEffect, useEffectEvent } from "react";

/**
 * Keeps the user on the page while the draft has changes. A close or a reload
 * of the tab shows the question of the browser. A click on a link of the app
 * calls `onLeave` with its path: the Next.js router has no event for it.
 */
export const useUnsavedChangesGuard = (
  hasChanges: boolean,
  onLeave: (path: string) => void,
) => {
  const handleLeave = useEffectEvent(onLeave);

  useEffect(() => {
    if (!hasChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) =>
      event.preventDefault();

    const handleClick = (event: MouseEvent) => {
      const opensNewTab =
        event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey;
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (opensNewTab || !link || link.target === "_blank") return;

      const url = new URL(link.href);
      // For example the link that skips to the content
      const staysOnPage =
        url.pathname === location.pathname && url.search === location.search;
      if (url.origin !== location.origin || staysOnPage) return;

      event.preventDefault();
      event.stopPropagation();
      handleLeave(`${url.pathname}${url.search}${url.hash}`);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    // Before the handler of the link
    window.addEventListener("click", handleClick, { capture: true });

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("click", handleClick, { capture: true });
    };
  }, [hasChanges]);
};
