export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Centralized z-index layer hierarchy for MediAdmin AI.
 * Guarantees floating assistants always sit above page content/background
 * and strictly below modals, drawers, and system notifications.
 */
export const FLOATING_Z = {
  pageContent: 'z-10',
  header: 'z-20',
  floatingWidget: 'z-[30]',
  floatingPanel: 'z-[35]',
  voiceFullScreen: 'z-[50]',
  modal: 'z-[60]',
  modalOverlay: 'z-[70]',
  toast: 'z-[80]',
} as const;

/**
 * Centralized safe-area-aware bottom-right anchor coordinates (Tailwind classes).
 * Both Voice Assistant and AI Core Chat share this single coordinate system.
 */
export const DOCK_CLASSES = {
  voiceLauncher:
    'fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-[calc(4.5rem+env(safe-area-inset-right,0px))] sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:right-[calc(5.5rem+env(safe-area-inset-right,0px))]',
  chatLauncher:
    'fixed bottom-[calc(0.875rem+env(safe-area-inset-bottom,0px))] right-[calc(0.875rem+env(safe-area-inset-right,0px))] sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:right-[calc(1.25rem+env(safe-area-inset-right,0px))]',
  expandedPanel:
    'fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] right-[calc(0.75rem+env(safe-area-inset-right,0px))] sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:right-[calc(1.25rem+env(safe-area-inset-right,0px))]',
  toastStack:
    'fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-[calc(0.75rem+env(safe-area-inset-left,0px))] sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:left-[calc(1.25rem+env(safe-area-inset-left,0px))]',
} as const;

export interface SafeLiftResult {
  /** Positive pixel distance to shift the floating element upward from its base position. */
  liftPx: number;
  /** True if the base rect overlapped at least one protected interactive control. */
  overlapping: boolean;
  /** True if lifting inside the viewport still cannot fully clear all protected controls. */
  constrained: boolean;
}

function rectsOverlap(a: RectLike, b: RectLike, padX: number, padY: number): boolean {
  return (
    a.left - padX < b.right &&
    a.right + padX > b.left &&
    a.top - padY < b.bottom &&
    a.bottom + padY > b.top
  );
}

/**
 * Computes the minimal upward pixel lift so a bottom-right floating widget
 * clears overlapping form Submit/Save/Cancel controls while staying inside
 * the viewport below the sticky top header.
 */
export function computeSafeLiftPx(params: {
  viewportHeight: number;
  headerClearance?: number;
  widgetRect: RectLike;
  protectedRects: RectLike[];
  padX?: number;
  padY?: number;
}): SafeLiftResult {
  const {
    viewportHeight,
    headerClearance = 76,
    widgetRect,
    protectedRects,
    padX = 10,
    padY = 16,
  } = params;

  const widgetHeight = Math.max(0, widgetRect.bottom - widgetRect.top);
  if (widgetHeight === 0 || protectedRects.length === 0 || viewportHeight <= 0) {
    return { liftPx: 0, overlapping: false, constrained: false };
  }

  const maxLift = Math.max(0, widgetRect.top - headerClearance);
  let liftPx = 0;
  let overlapping = false;

  // Iteratively push upward above the highest overlapping control (up to 4 passes for stacked buttons).
  for (let pass = 0; pass < 4; pass++) {
    const shifted: RectLike = {
      left: widgetRect.left,
      right: widgetRect.right,
      top: widgetRect.top - liftPx,
      bottom: widgetRect.bottom - liftPx,
    };

    const hits = protectedRects.filter((r) => rectsOverlap(shifted, r, padX, padY));
    if (hits.length === 0) {
      return { liftPx: Math.round(liftPx), overlapping, constrained: false };
    }

    overlapping = true;
    const highestTop = Math.min(...hits.map((r) => r.top));
    const requiredLift = widgetRect.bottom - (highestTop - padY);
    const nextLift = Math.min(maxLift, Math.max(liftPx, requiredLift));

    if (nextLift <= liftPx + 0.5) {
      // Cannot lift further inside viewport bounds; check if still colliding.
      const finalShifted: RectLike = {
        left: widgetRect.left,
        right: widgetRect.right,
        top: widgetRect.top - nextLift,
        bottom: widgetRect.bottom - nextLift,
      };
      const stillHits = protectedRects.some((r) => rectsOverlap(finalShifted, r, padX, padY));
      return { liftPx: Math.round(nextLift), overlapping: true, constrained: stillHits };
    }
    liftPx = nextLift;
  }

  const finalShifted: RectLike = {
    left: widgetRect.left,
    right: widgetRect.right,
    top: widgetRect.top - liftPx,
    bottom: widgetRect.bottom - liftPx,
  };
  const stillHits = protectedRects.some((r) => rectsOverlap(finalShifted, r, padX, padY));
  return { liftPx: Math.round(liftPx), overlapping, constrained: stillHits };
}

/**
 * Checks whether a button inside `<main>` looks like a critical form/action control
 * that a floating assistant must never cover.
 */
export function isProtectedButtonText(text: string): boolean {
  return /\b(submit|save|cancel|confirm|book|update|issue|create|apply|send|delete|approve|reject)\b/i.test(
    text.trim()
  );
}
