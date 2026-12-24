export interface MeasureColumnWidthOptions {
  /** CSS `font` shorthand read from a rendered cell (e.g. `getComputedStyle(cell).font`). */
  font: string
  /** Total horizontal padding (left + right) of the column's cells in px. */
  padding: number
  /** Extra space after each character of a value, in px. Default 0. */
  letterSpacing?: number
  /** CSS `font` shorthand of the header. Default: `font`. */
  headerFont?: string
  /** Total horizontal padding of the header cell in px. Default: `padding`. */
  headerPadding?: number
  /** Extra space after each character of the header in px. Default:
   *  `letterSpacing`. */
  headerLetterSpacing?: number
  /** Extra space beside the header text for its controls (sort icon, actions
   *  trigger). Default 0. */
  headerExtraWidth?: number
  /** Extra space beside each value, for cells that show more than the value.
   *  Default 0. */
  valueExtraWidth?: number
  /** Extra space before each value, in px, in the order of `values` (such
   *  as the indentation of a tree row). */
  valueInsets?: number[]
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

/** The text as a cell with this CSS `text-transform` shows it. */
export function applyTextTransform(text: string, transform: string): string {
  switch (transform) {
    case "uppercase":
      return text.toUpperCase()
    case "lowercase":
      return text.toLowerCase()
    case "capitalize":
      return text.replace(/(^|\s)\S/g, (start) => start.toUpperCase())
    default:
      return text
  }
}

/**
 * Measure the width a column needs to fit its widest value without wrapping.
 *
 * Canvas text measurement covers every value the caller passes in, also those
 * of rows that virtualization does not render, at the cost of not accounting
 * for custom cell markup: it measures the raw strings. Falls back to a rough
 * character estimate when no canvas is available (non-browser environments).
 */
export function measureColumnWidth(
  values: string[],
  headerText: string,
  options: MeasureColumnWidthOptions
): number {
  const {
    font,
    padding,
    letterSpacing = 0,
    headerFont = font,
    headerPadding = padding,
    headerLetterSpacing = letterSpacing,
    headerExtraWidth = 0,
    valueExtraWidth = 0,
    valueInsets,
    maxWidth = 400,
  } = options
  const ctx = getContext()
  const measure = ctx
    ? (text: string) => ctx.measureText(text).width
    : // ~8px per character is a coarse fallback for non-browser environments.
      (text: string) => text.length * 8
  const setFont = (value: string) => {
    if (ctx) ctx.font = value
  }

  // The cap applies to each value's own width; its inset (a tree row's
  // indentation) comes on top, so a deep row with a short name does not
  // lift the cap for a long name at the top level.
  const capped = (text: string, space: number) =>
    Math.min(maxWidth, measure(text) + space)
  setFont(headerFont)
  let width = capped(
    headerText,
    headerPadding + headerExtraWidth + headerText.length * headerLetterSpacing
  )
  setFont(font)
  values.forEach((value, index) => {
    width = Math.max(
      width,
      capped(value, padding + valueExtraWidth + value.length * letterSpacing) +
        (valueInsets?.[index] ?? 0)
    )
  })
  return Math.ceil(width)
}
