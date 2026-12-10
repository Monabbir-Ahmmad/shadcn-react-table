export interface MeasureColumnWidthOptions {
  /** CSS `font` shorthand read from a rendered cell (e.g. `getComputedStyle(cell).font`). */
  font: string
  /** Total horizontal cell padding (left + right) in px. */
  padding: number
  /** Extra space for header affordances (sort icon, actions trigger). Default 0. */
  extraWidth?: number
  /** Extra space before each value, in px, in the order of `values` (such
   *  as the indentation of a tree row). */
  valueInsets?: number[]
  /** Lower bound for the result. Default 0. */
  minWidth?: number
  /** Upper bound, to stop one long value producing an absurd column. Default
   *  400. Each value's inset comes on top of it. */
  maxWidth?: number
}

// A single reused canvas keeps text measurement off the DOM (no reflow) and
// avoids allocating a canvas per call.
let sharedCtx: CanvasRenderingContext2D | null | undefined

function getContext(): CanvasRenderingContext2D | null {
  if (sharedCtx !== undefined) return sharedCtx
  if (typeof document === "undefined") {
    sharedCtx = null
    return null
  }
  sharedCtx = document.createElement("canvas").getContext("2d")
  return sharedCtx
}

/**
 * Measure the width a column needs to fit its widest value without wrapping.
 *
 * Pure + framework-free: canvas text measurement means it covers the full
 * dataset (not just the rows currently rendered under virtualization), at the
 * cost of not accounting for custom cell markup — it measures the raw string
 * values the caller passes in. Falls back to a rough character estimate when no
 * canvas is available (non-browser environments).
 */
export function measureColumnWidth(
  values: string[],
  headerText: string,
  options: MeasureColumnWidthOptions
): number {
  const {
    font,
    padding,
    extraWidth = 0,
    valueInsets,
    minWidth = 0,
    maxWidth = 400,
  } = options
  const ctx = getContext()
  const measure = ctx
    ? (text: string) => ctx.measureText(text).width
    : // ~8px per character is a coarse fallback for non-browser environments.
      (text: string) => text.length * 8
  if (ctx) ctx.font = font

  // The cap applies to each value's own width; its inset (a tree row's
  // indentation) comes on top, so a deep row with a short name does not
  // lift the cap for a long name at the top level.
  const capped = (text: string) =>
    Math.min(maxWidth, measure(text) + padding + extraWidth)
  let width = capped(headerText)
  values.forEach((value, index) => {
    width = Math.max(width, capped(value) + (valueInsets?.[index] ?? 0))
  })
  return Math.max(minWidth, Math.ceil(width))
}
