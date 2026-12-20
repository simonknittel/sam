import { useId, useRef, useState } from "react";

/** A button that shows and hides a `ShareGrantForm` */
export const useShareGrantFormToggle = () => {
  const [isOpen, setIsOpen] = useState(false);
  const formId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  return {
    isOpen,
    formId,
    toggleProps: {
      ref: toggleRef,
      type: "button",
      "aria-expanded": isOpen,
      "aria-controls": isOpen ? formId : undefined,
      onClick: () => setIsOpen((wasOpen) => !wasOpen),
    },
    /** The focus goes back to the button, because the form disappears */
    closeForm: () => {
      setIsOpen(false);
      toggleRef.current?.focus();
    },
  } as const;
};
