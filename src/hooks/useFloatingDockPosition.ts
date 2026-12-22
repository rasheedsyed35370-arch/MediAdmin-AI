import { useEffect, useState } from 'react';
import { computeSafeLiftPx, isProtectedButtonText, type RectLike } from '../lib/floatingLayer';

interface UseFloatingDockOptions {
  /** Base width of the floating widget in CSS px on desktop / mobile. */
  desktopWidth: number;
  mobileWidth: number;
  /** Base height of the floating widget in CSS px on desktop / mobile. */
  desktopHeight: number;
  mobileHeight: number;
  /** Base offset from right edge (excluding safe-area inset). */
  desktopRight: number;
  mobileRight: number;
  /** Base offset from bottom edge (excluding safe-area inset). */
  desktopBottom: number;
  mobileBottom: number;
  /** When true, only reacts to external modals and avoids collapsing away the active user conversation. */
  isExpandedPanel?: boolean;
  /** Disabled when widget is not currently mounted in this mode. */
  enabled?: boolean;
}

export interface FloatingDockPositionState {
  /** True when an external modal/drawer/mobile sidebar is open above the workspace. */
  modalOpen: boolean;
  /** Safe upward offset (px) to avoid overlapping inline Submit/Save/Cancel controls or mobile keyboard. */
  liftPx: number;
  /** True when base position collided with a protected form control. */
  overlapping: boolean;
  /** True when even at max safe lift inside viewport, a protected control still intersects. */
  constrained: boolean;
  /** Remaining safe max-height (px) when an expanded panel is lifted upward. */
  panelMaxHeightPx: number;
  /** True when mobile on-screen keyboard appears to be open. */
  keyboardOpen: boolean;
}

function isElementVisible(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function collectProtectedRects(viewportHeight: number, viewportWidth: number): RectLike[] {
  const main = document.querySelector('main');
  if (!main) return [];

  const rects: RectLike[] = [];
  const seen = new Set<Element>();

  const pushRect = (el: Element) => {
    if (seen.has(el) || !isElementVisible(el)) return;
    seen.add(el);
    const r = el.getBoundingClientRect();
    // Skip elements completely outside the viewport
    if (r.bottom <= 0 || r.top >= viewportHeight || r.right <= 0 || r.left >= viewportWidth) {
      return;
    }
    rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  };

  // Explicit opt-in markers, submit buttons, and all buttons inside forms
  main
    .querySelectorAll('button[type="submit"], form button, [data-floating-protect="true"], a[data-floating-protect="true"]')
    .forEach(pushRect);

  // Guard visible footer-style primary action buttons even outside <form>
  main.querySelectorAll('button').forEach((btn) => {
    if (seen.has(btn)) return;
    const text = btn.textContent || '';
    if (text.length > 0 && text.length <= 40 && isProtectedButtonText(text)) {
      const r = btn.getBoundingClientRect();
      // Only guard buttons near the lower 45% of the viewport to avoid unnecessary lifts from top toolbars
      if (r.bottom > viewportHeight * 0.55) {
        pushRect(btn);
      }
    }
  });

  // Always protect the currently focused form control inside <main>
  const active = document.activeElement;
  if (
    active &&
    main.contains(active) &&
    (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')
  ) {
    pushRect(active);
  }

  return rects;
}

function hasExternalModalOpen(): boolean {
  const dialogs = document.querySelectorAll(
    '[role="dialog"][aria-modal="true"]:not([data-assistant-dialog="true"]), [data-modal-overlay="true"]'
  );
  return dialogs.length > 0;
}

/**
 * Centralized floating-widget positioning hook.
 * Automatically suppresses floating widgets when modals/drawers open,
 * respects mobile keyboards via visualViewport, and lifts smoothly above
 * overlapping form Submit/Save/Cancel controls while staying inside viewport bounds.
 */
export function useFloatingDockPosition(options: UseFloatingDockOptions): FloatingDockPositionState {
  const {
    desktopWidth,
    mobileWidth,
    desktopHeight,
    mobileHeight,
    desktopRight,
    mobileRight,
    desktopBottom,
    mobileBottom,
    isExpandedPanel = false,
    enabled = true,
  } = options;

  const [state, setState] = useState<FloatingDockPositionState>({
    modalOpen: false,
    liftPx: 0,
    overlapping: false,
    constrained: false,
    panelMaxHeightPx: 640,
    keyboardOpen: false,
  });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const modalOpen = hasExternalModalOpen();
      const vv = window.visualViewport;
      const viewportWidth = vv ? vv.width : window.innerWidth;
      const viewportHeight = vv ? vv.height : window.innerHeight;
      const keyboardOffset = vv
        ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
        : 0;
      const keyboardOpen = keyboardOffset > 120;

      const isMobile = viewportWidth < 640;
      const rightOffset = isMobile ? mobileRight : desktopRight;
      const bottomOffset = (isMobile ? mobileBottom : desktopBottom) + keyboardOffset;
      const widgetW = Math.min(isMobile ? mobileWidth : desktopWidth, viewportWidth - 24);
      const widgetH = isMobile ? mobileHeight : desktopHeight;

      const headerEl = document.querySelector('header');
      const headerClearance = (headerEl ? headerEl.getBoundingClientRect().bottom : 64) + 12;

      const widgetRect: RectLike = {
        left: Math.max(12, viewportWidth - rightOffset - widgetW),
        right: viewportWidth - rightOffset,
        top: Math.max(headerClearance, viewportHeight - bottomOffset - widgetH),
        bottom: viewportHeight - bottomOffset,
      };

      const protectedRects = modalOpen ? [] : collectProtectedRects(viewportHeight, viewportWidth);

      const liftResult = modalOpen
        ? { liftPx: 0, overlapping: false, constrained: false }
        : computeSafeLiftPx({
            viewportHeight,
            headerClearance,
            widgetRect,
            protectedRects,
            padX: isExpandedPanel ? 8 : 10,
            padY: isExpandedPanel ? 12 : 16,
          });

      // Keep expanded panels comfortably bounded between the header and any overlapping Submit button below
      const totalBottomLift = liftResult.liftPx + keyboardOffset;
      const panelMaxHeightPx = Math.max(
        260,
        Math.round(viewportHeight - headerClearance - (isMobile ? 16 : 24) - totalBottomLift)
      );

      setState((prev) => {
        if (
          prev.modalOpen === modalOpen &&
          prev.liftPx === totalBottomLift &&
          prev.overlapping === liftResult.overlapping &&
          prev.constrained === liftResult.constrained &&
          prev.panelMaxHeightPx === panelMaxHeightPx &&
          prev.keyboardOpen === keyboardOpen
        ) {
          return prev;
        }
        return {
          modalOpen,
          liftPx: totalBottomLift,
          overlapping: liftResult.overlapping,
          constrained: liftResult.constrained,
          panelMaxHeightPx,
          keyboardOpen,
        };
      });
    };

    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measure);
    };

    // Initial check
    scheduleMeasure();

    window.addEventListener('scroll', scheduleMeasure, { passive: true, capture: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    document.addEventListener('focusin', scheduleMeasure);
    document.addEventListener('focusout', scheduleMeasure);

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', scheduleMeasure);
      vv.addEventListener('scroll', scheduleMeasure);
    }

    const observer = new MutationObserver(scheduleMeasure);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal', 'open', 'class', 'hidden', 'data-modal-overlay'],
    });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleMeasure, { capture: true });
      window.removeEventListener('resize', scheduleMeasure);
      document.removeEventListener('focusin', scheduleMeasure);
      document.removeEventListener('focusout', scheduleMeasure);
      if (vv) {
        vv.removeEventListener('resize', scheduleMeasure);
        vv.removeEventListener('scroll', scheduleMeasure);
      }
      observer.disconnect();
    };
  }, [
    desktopWidth,
    mobileWidth,
    desktopHeight,
    mobileHeight,
    desktopRight,
    mobileRight,
    desktopBottom,
    mobileBottom,
    isExpandedPanel,
    enabled,
  ]);

  return state;
}
