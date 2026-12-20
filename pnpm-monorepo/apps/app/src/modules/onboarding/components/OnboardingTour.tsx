"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  autoUpdate,
  flip,
  offset,
  shift,
  useFloating,
} from "@floating-ui/react-dom";
import clsx from "clsx";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { FaRegTimesCircle } from "react-icons/fa";
import { useIsLargeViewport } from "../hooks/useIsLargeViewport";
import { useOnboardingTarget } from "../hooks/useOnboardingTarget";
import { useTargetRect } from "../hooks/useTargetRect";
import { getOnboardingTaskByKey, type OnboardingStep } from "../utils/config";
import { useOnboarding, type ActiveOnboardingTour } from "./OnboardingProvider";

export const OnboardingTour = () => {
  const { activeTour } = useOnboarding();
  if (!activeTour) return null;

  /**
   * Keyed by the task so all tour-internal state resets when another tour
   * starts.
   */
  return <OnboardingTourView key={activeTour.taskKey} tour={activeTour} />;
};

interface OnboardingTourViewProps {
  readonly tour: ActiveOnboardingTour;
}

const OnboardingTourView = ({ tour }: OnboardingTourViewProps) => {
  const { eligibleTasks, advanceTour, retreatTour, exitTour } = useOnboarding();
  const pathname = usePathname();
  const router = useRouter();

  const taskConfig = getOnboardingTaskByKey(tour.taskKey);
  const eligibleTask = eligibleTasks.find(
    (taskCandidate) => taskCandidate.key === tour.taskKey,
  );

  const steps =
    taskConfig && eligibleTask
      ? taskConfig.steps.filter((step) =>
          eligibleTask.stepKeys.includes(step.key),
        )
      : [];

  const step = steps.at(tour.stepIndex);

  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- There is no user event: the eligible steps can change during the tour.
    if (!step) exitTour();
  }, [step, exitTour]);

  const requiredRoute = step?.route;
  const isOnRequiredRoute = !requiredRoute || pathname === requiredRoute;

  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The navigation belongs to the step, not to one event: a tour can also start on a different page.
    if (!requiredRoute || pathname === requiredRoute) return;
    router.push(requiredRoute);
  }, [requiredRoute, pathname, router]);

  const { element, hasTimedOut } = useOnboardingTarget(
    step?.targetId,
    isOnRequiredRoute,
  );

  /**
   * When the tour ends, return the focus to the (visible) trigger. The
   * dialog cannot do this: the tour can end on a different page than the
   * page where it started.
   */
  useEffect(() => {
    return () => {
      const triggers = document.querySelectorAll<HTMLElement>(
        'button[title="Erste Schritte"]',
      );
      for (const trigger of triggers) {
        if (trigger.offsetParent !== null) {
          trigger.focus();
          return;
        }
      }
    };
  }, []);

  if (!step) return null;

  const isWaiting =
    !isOnRequiredRoute || (Boolean(step.targetId) && !element && !hasTimedOut);

  return (
    <TourDialog label={step.title} onClose={exitTour}>
      {isWaiting ? (
        <TourWaitingOverlay />
      ) : (
        <OnboardingStepCard
          step={step}
          targetElement={element}
          onExit={exitTour}
        >
          <TourStepControls
            stepNumber={tour.stepIndex + 1}
            stepCount={steps.length}
            onBack={retreatTour}
            onNext={advanceTour}
          />
        </OnboardingStepCard>
      )}
    </TourDialog>
  );
};

interface TourDialogProps {
  readonly label: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** In the top layer, thus also above the mobile flyout */
const TourDialog = ({ label, onClose, children }: TourDialogProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  /**
   * A layout effect, because the dialog must be open before the effect of
   * the step card moves the focus into the dialog.
   */
  useLayoutEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      onClose={onClose}
      className="fixed inset-0 size-full max-h-none max-w-none overflow-visible bg-transparent text-inherit outline-hidden backdrop:bg-transparent"
    >
      {children}
    </dialog>
  );
};

const TourWaitingOverlay = () => {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/70">
      <AsciiSpinner />
    </div>
  );
};

const CUTOUT_PADDING_PIXELS = 8;

/**
 * Share of the viewport height above which a target counts as oversized.
 * For such targets (e.g. a whole table section) the card docks to the
 * bottom of the viewport instead of floating next to the element, which
 * would put it off-screen.
 */
const OVERSIZED_TARGET_VIEWPORT_SHARE = 0.6;

/** Scroll offset which keeps an oversized target below the fixed top bar */
const OVERSIZED_TARGET_SCROLL_OFFSET_PIXELS = 128;

interface OnboardingStepCardProps {
  readonly step: OnboardingStep;
  /** Null renders the centered variant instead of the anchored one */
  readonly targetElement: HTMLElement | null;
  readonly onExit: () => void;
  readonly children: ReactNode;
}

const OnboardingStepCard = ({
  step,
  targetElement,
  onExit,
  children,
}: OnboardingStepCardProps) => {
  const isLargeViewport = useIsLargeViewport();
  const cardRef = useRef<HTMLDivElement | null>(null);

  const targetRect = useTargetRect(targetElement);

  const isOversizedTarget = Boolean(
    targetRect &&
    targetRect.height > window.innerHeight * OVERSIZED_TARGET_VIEWPORT_SHARE,
  );

  const isFloating =
    Boolean(targetElement) && isLargeViewport && !isOversizedTarget;

  const { refs, floatingStyles } = useFloating({
    elements: { reference: targetElement },
    placement: "bottom",
    middleware: [
      offset(CUTOUT_PADDING_PIXELS * 2),
      flip(),
      /**
       * `crossAxis`: the card covers a part of the target when it has no
       * space above and below it. Else its buttons are off-screen.
       */
      shift({ padding: CUTOUT_PADDING_PIXELS, crossAxis: true }),
    ],
    whileElementsMounted: autoUpdate,
  });

  /* eslint-disable react-you-might-not-need-an-effect/no-event-handler -- Scrolling the found target into view is imperative DOM work on an external system, not an event handler. */
  useEffect(() => {
    if (!targetElement) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const behavior = prefersReducedMotion
      ? ("auto" as const)
      : ("smooth" as const);

    const rect = targetElement.getBoundingClientRect();
    if (rect.height > window.innerHeight * OVERSIZED_TARGET_VIEWPORT_SHARE) {
      /**
       * Centering an oversized target would scroll its top (for the org
       * fleet: the metrics) out of view — align the top instead.
       */
      window.scrollBy({
        top: rect.top - OVERSIZED_TARGET_SCROLL_OFFSET_PIXELS,
        behavior,
      });
      return;
    }

    targetElement.scrollIntoView({ block: "center", behavior });
  }, [targetElement]);
  /* eslint-enable react-you-might-not-need-an-effect/no-event-handler */

  useEffect(() => {
    cardRef.current?.focus();
  }, [step.key]);

  return (
    <>
      {targetElement && targetRect ? (
        <div
          className="pointer-events-none absolute rounded-secondary shadow-[0_0_0_9999px_rgba(23,23,23,0.7)] ring-2 ring-amber-500/80"
          style={{
            top: targetRect.top - CUTOUT_PADDING_PIXELS,
            left: targetRect.left - CUTOUT_PADDING_PIXELS,
            width: targetRect.width + CUTOUT_PADDING_PIXELS * 2,
            height: targetRect.height + CUTOUT_PADDING_PIXELS * 2,
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-neutral-900/70" />
      )}

      <div
        ref={(node) => {
          refs.setFloating(node);
          cardRef.current = node;
        }}
        style={isFloating ? floatingStyles : undefined}
        className={clsx(
          "rounded-secondary border border-white/20 bg-black p-4 outline-hidden",
          {
            "w-96 max-w-[calc(100dvw-1rem)]": isFloating,
            /**
             * Wider than the anchored card: centered steps carry
             * screenshots, which need the room to stay readable.
             */
            "absolute top-1/2 left-1/2 max-h-[calc(100dvh-1rem)] w-xl max-w-[calc(100dvw-1rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto":
              !targetElement && isLargeViewport,
            "fixed bottom-2 left-1/2 w-96 max-w-[calc(100dvw-1rem)] -translate-x-1/2":
              Boolean(targetElement) && isLargeViewport && isOversizedTarget,
            "fixed right-2 bottom-2 left-2 max-h-[calc(100dvh-1rem)] overflow-y-auto":
              !isLargeViewport,
          },
        )}
        tabIndex={-1}
      >
        <div className="flex items-start justify-between gap-4">
          <p className="font-mono font-bold text-balance uppercase">
            {step.title}
          </p>

          <button
            type="button"
            title="Tour beenden"
            onClick={onExit}
            className="cursor-pointer text-xl text-brand-red-500 hover:text-brand-red-300 focus-visible:text-brand-red-300 active:text-brand-red-300"
          >
            <FaRegTimesCircle />
          </button>
        </div>

        <div className="mt-2 text-sm">{step.content()}</div>

        {children}
      </div>
    </>
  );
};

interface TourStepControlsProps {
  readonly stepNumber: number;
  readonly stepCount: number;
  readonly onBack: () => void;
  readonly onNext: () => void;
}

const TourStepControls = ({
  stepNumber,
  stepCount,
  onBack,
  onNext,
}: TourStepControlsProps) => {
  const isFirstStep = stepNumber <= 1;
  const isLastStep = stepNumber >= stepCount;

  return (
    <div className="mt-6 flex items-center justify-between gap-4">
      <span className="text-sm text-neutral-500">
        Schritt {stepNumber} von {stepCount}
      </span>

      <div className="flex gap-2">
        {!isFirstStep && (
          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={onBack}
          >
            Zurück
          </Button2>
        )}

        <Button2 type="button" onClick={onNext}>
          {isLastStep ? "Fertig" : "Weiter"}
        </Button2>
      </div>
    </div>
  );
};
