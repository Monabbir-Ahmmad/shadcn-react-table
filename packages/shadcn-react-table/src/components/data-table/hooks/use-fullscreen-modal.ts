"use client"
"use no memo"

import * as React from "react"

import { NOT_IN_MOTION_COPY } from "../core/motion"
import { isTextEntry } from "../helpers/key-press"
import { CELL, DRAGGING, ROVING } from "./use-grid-navigation"

// Never the controls of what motion leaves on screen for a moment: a leaving
// row's copy, a toolbar glide copy, an inert strip fading out.
export const TABBABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
]
  .map((selector) => selector + NOT_IN_MOTION_COPY)
  .join(", ")

/**
 * A menu, popover or listbox that is open: its trigger says so, also while the
 * focus is still on the trigger. An input that says so may have no popup: the
 * one of cmdk always does, over a list that is part of the page. While it has
 * the focus it owns Escape like any other field.
 */
const OPEN_POPUP =
  '[aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"]:not(input)'

/** The key event of React or of the page. */
type KeyEvent = Pick<
  KeyboardEvent,
  "key" | "shiftKey" | "target" | "defaultPrevented" | "preventDefault"
>

/**
 * Keeps Tab in the paper: from its last Tab stop to its first one, and back
 * with Shift. The focus can be past the last stop, on a cell control that the
 * grid took out of the Tab order.
 */
function trapTab(event: KeyEvent, paper: HTMLElement) {
  const stops = Array.from(
    paper.querySelectorAll<HTMLElement>(TABBABLE)
  ).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0)
  const active = document.activeElement
  const ahead = event.shiftKey
    ? Node.DOCUMENT_POSITION_PRECEDING
    : Node.DOCUMENT_POSITION_FOLLOWING
  const hasNext =
    paper.contains(active) &&
    stops.some((el) => active!.compareDocumentPosition(el) & ahead)
  if (hasNext) return
  event.preventDefault()
  const next = event.shiftKey ? stops[stops.length - 1] : stops[0]
  next?.focus()
}

/** Whether something in the table owns Escape: a drag it cancels, an editor
 *  or an open popup it closes, a cell control it goes back from. */
function ownsEscape(paper: HTMLElement, target: HTMLElement) {
  return (
    isTextEntry(target) ||
    // The cell itself owns nothing: Escape goes from its control to the cell,
    // then out of full screen.
    target.closest(`[${ROVING}], ${CELL} [role="combobox"]`) !== null ||
    paper.querySelector(`${DRAGGING}, ${OPEN_POPUP}`) !== null
  )
}

/** Whether the paper is drawn over an element of the page. A menu or dialog
 *  that is open over the paper is not under it. */
function isCovered(el: HTMLElement, paper: HTMLElement) {
  const { left, top, width, height } = el.getBoundingClientRect()
  if (paper.contains(el) || width === 0 || height === 0) return false
  return paper.contains(
    document.elementFromPoint(left + width / 2, top + height / 2)
  )
}

/**
 * Whether a modal of the page or of the table itself is open over the paper.
 * Its backdrop is on top everywhere; a popover, tooltip or toast only covers a
 * part. (A dialog without a backdrop takes the pointer from the page.)
 */
function isUnderModal(paper: HTMLElement) {
  const { left, top, width, height } = paper.getBoundingClientRect()
  if (width === 0 || height === 0) return false
  return [0.1, 0.5, 0.9].every(
    (at) =>
      !paper.contains(
        document.elementFromPoint(left + width * at, top + height * at)
      )
  )
}

/** The dialog of the page that the table is in, which gets Escape first. */
const dialogOf = (paper: HTMLElement) =>
  paper.parentElement?.closest('[role="dialog"], [role="alertdialog"]') ?? null

/** What can be a popup over the table's dialog, by its role. */
const LAYER_ROLES = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
]

/**
 * What Radix draws as an open layer, which closes on Escape: the content in
 * the wrapper that places a popup, whatever its role (a hover card has none),
 * and a dialog, a menu or a list that says it is open. A tooltip does not say
 * `open`, and neither does a popup that is on its way out.
 */
const OPEN_LAYER = ["[data-radix-popper-content-wrapper] > ", ...LAYER_ROLES]
  .map((layer) => `${layer}[data-state="open"]`)
  .join(", ")

/** The same roles on an element that does not say whether it is open, or says
 *  something of its own in `data-state` (Tippy: `visible`). */
const UNMARKED_LAYER = LAYER_ROLES.map(
  (layer) => `${layer}:not([data-state="open"], [data-state="closed"])`
).join(", ")

/** Whether an element is on top at the middle of its part that is in view: the
 *  middle of a long one can be out of the window. */
function isOnTop(el: Element) {
  const box = el.getBoundingClientRect()
  const { clientWidth, clientHeight } = document.documentElement
  const left = Math.max(box.left, 0)
  const top = Math.max(box.top, 0)
  const width = Math.min(box.right, clientWidth) - left
  const height = Math.min(box.bottom, clientHeight) - top
  if (width <= 0 || height <= 0) return false
  return el.contains(
    document.elementFromPoint(left + width / 2, top + height / 2)
  )
}

/**
 * Whether a popover, menu, list, hover card or dialog is open over the dialog
 * that the table is in. Escape closes it, and not the dialog: the key goes to
 * the layer that opened last. Layers are drawn in the order they open in, so
 * that one is in the dialog (in the table too, when it has no portal) or after
 * it in the document, whatever is drawn over it. What comes before the dialog
 * was open first: the dialog or sheet that it was opened from.
 *
 * An element that only has the role can be a popup of another library: one
 * that comes after the dialog, or is put in it, and is on top. Before the
 * dialog, under the full-screen table or in it, it is no layer, in view or not:
 * a banner or a list of the page or the dialog, or a full-screen table under
 * the dialog.
 *
 * Not told apart: a popup that is put in a container before the dialog, which
 * closes together with full screen, and a banner that the page adds after the
 * dialog, which keeps full screen open.
 */
const hasLayerBeside = (paper: HTMLElement) => {
  const dialog = dialogOf(paper)
  if (!dialog) return false
  const isBefore = (el: Element) =>
    (dialog.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) !==
    0
  return (
    Array.from(document.querySelectorAll(OPEN_LAYER)).some(
      (layer) => !layer.contains(paper) && !isBefore(layer)
    ) ||
    Array.from(document.querySelectorAll(UNMARKED_LAYER)).some(
      (el) =>
        !el.contains(paper) &&
        !paper.contains(el) &&
        !isBefore(el) &&
        isOnTop(el)
    )
  )
}

/** The tables that are in full screen now. */
const fullscreenPapers = new Set<HTMLElement>()

/**
 * Whether a key belongs to a table inside this one that is in full screen
 * itself: one pressed in that table or, as it is the one on top, on the page.
 */
function isOfInnerTable(paper: HTMLElement, target: HTMLElement) {
  for (const inner of fullscreenPapers) {
    if (inner === paper || !paper.contains(inner)) continue
    if (target === document.body || inner.contains(target)) return true
  }
  return false
}

/**
 * Full-screen mode behaves as a modal dialog: the page behind stops
 * scrolling, the focus goes in when it opens and back to where it was when it
 * closes, Tab cycles inside the table and Escape leaves.
 */
export function useFullscreenModal({
  paperRef,
  isFullscreen,
  exit,
  isRowDragging,
}: {
  paperRef: React.RefObject<HTMLElement | null>
  isFullscreen: boolean
  exit: () => void
  /** Whether a row is being dragged by itself (it has no drag handle). */
  isRowDragging: () => boolean
}) {
  // What was open when the key went down: it can close on the key before the
  // key gets to `onKey`.
  const wasUnderModalRef = React.useRef(false)
  const hadPopupRef = React.useRef(false)
  const hadTooltipRef = React.useRef(false)
  const hadLayerBesideRef = React.useRef(false)
  // Whether a layer of the page took the key before the page itself got it.
  const wasTakenRef = React.useRef(false)

  const onKey = (event: KeyEvent) => {
    const paper = paperRef.current
    if (!isFullscreen || !paper || wasUnderModalRef.current) return
    const target = event.target as HTMLElement
    if (isOfInnerTable(paper, target)) return
    if (event.key === "Escape") {
      // A key that something in the page used is not for full screen. One that
      // a layer took first is another matter, while a tooltip shows or the
      // table is in a dialog: the tooltip closes on Escape as the table does,
      // and the dialog closes or stays open by itself. A popup over the two
      // took the key for itself.
      const byLayer =
        wasTakenRef.current &&
        (hadTooltipRef.current ||
          (dialogOf(paper) !== null && !hadLayerBesideRef.current))
      if (event.defaultPrevented && !byLayer) return
      // A popup of the table can be such a layer, and gone by now: the key
      // was its own.
      if (hadPopupRef.current) return
      if (isRowDragging() || ownsEscape(paper, target)) return
      // The key is used, for what the page does with Escape after the table.
      event.preventDefault()
      exit()
    } else if (event.key === "Tab" && !event.defaultPrevented) {
      trapTab(event, paper)
    }
  }
  const onKeyRef = React.useRef(onKey)
  React.useLayoutEffect(() => {
    onKeyRef.current = onKey
  })

  // Not on the first render: a table that starts in full screen leaves the
  // focus of a loading page alone.
  const wasFullscreenRef = React.useRef(isFullscreen)
  React.useEffect(() => {
    const opened = isFullscreen && !wasFullscreenRef.current
    wasFullscreenRef.current = isFullscreen
    const paper = paperRef.current
    if (!isFullscreen || !paper) return
    let returnTo = document.activeElement as HTMLElement | null
    if (opened && !paper.contains(returnTo)) {
      paper.focus({ preventScroll: true })
    }
    const { overflow } = document.body.style
    document.body.style.overflow = "hidden"

    fullscreenPapers.add(paper)
    // Before the modal or the popup itself sees the key.
    const onKeyCapture = (event: KeyboardEvent) => {
      if (event.key !== "Escape" && event.key !== "Tab") return
      wasUnderModalRef.current = isUnderModal(paper)
      hadPopupRef.current = paper.querySelector(OPEN_POPUP) !== null
      hadLayerBesideRef.current = hasLayerBeside(paper)
      hadTooltipRef.current =
        document.querySelector('[role="tooltip"]') !== null
    }
    // After the layers of the page, which listen on the document (a dialog, a
    // popover, a tooltip), and before the key gets to the page's own handlers.
    const onLayersDone = (event: KeyboardEvent) => {
      wasTakenRef.current = event.defaultPrevented
    }
    // With the focus nowhere (the focused control went away, or full screen is
    // how the page loaded) the keys go to the page, not to the paper.
    const onPageKey = (event: KeyboardEvent) => {
      if (event.target === document.body) onKeyRef.current(event)
    }
    // A menu of the page that opened full screen gives the focus back to its
    // button once it has closed: the button is under the paper by then.
    const onFocusIn = () => {
      const el = document.activeElement as HTMLElement | null
      if (!el || !isCovered(el, paper)) return
      if (!returnTo?.isConnected) returnTo = el
      paper.focus({ preventScroll: true })
    }
    document.addEventListener("focusin", onFocusIn)
    window.addEventListener("keydown", onKeyCapture, true)
    document.documentElement.addEventListener("keydown", onLayersDone, true)
    document.addEventListener("keydown", onPageKey)
    return () => {
      fullscreenPapers.delete(paper)
      document.removeEventListener("focusin", onFocusIn)
      window.removeEventListener("keydown", onKeyCapture, true)
      document.documentElement.removeEventListener(
        "keydown",
        onLayersDone,
        true
      )
      document.removeEventListener("keydown", onPageKey)
      document.body.style.overflow = overflow
      const active = document.activeElement
      const isLost = !active || active === document.body || active === paper
      // Opened from outside the table: the focus goes back there, unless it
      // has moved on. Otherwise it stays where it is in the table.
      const isLeftBehind = paper.contains(active) && !paper.contains(returnTo)
      if (
        (isLost || isLeftBehind) &&
        returnTo?.isConnected &&
        returnTo !== document.body
      ) {
        returnTo.focus()
      }
    }
  }, [isFullscreen, paperRef])

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    // Only keys from the table itself: menus and pickers render in portals
    // (React still bubbles their events here), take focus and close themselves
    // on Escape.
    if (paperRef.current?.contains(event.target as Node)) onKey(event)
  }

  return { onKeyDown }
}
