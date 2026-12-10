/**
 * The shadcn styles the docs site can switch between. Each one is a sheet in
 * packages/ui/src/styles whose rules apply under `.style-<name>` on <html>.
 * Vega, the default, is bundled into globals.css; the others are built to public/styles by
 * scripts/build-styles.mjs and linked on demand.
 */
export const STYLES = [
  { name: "vega", label: "Vega" },
  { name: "nova", label: "Nova" },
  { name: "maia", label: "Maia" },
  { name: "lyra", label: "Lyra" },
  { name: "mira", label: "Mira" },
  { name: "luma", label: "Luma" },
  { name: "sera", label: "Sera" },
  { name: "rhea", label: "Rhea" },
] as const

export type StyleName = (typeof STYLES)[number]["name"]

export const DEFAULT_STYLE: StyleName = "vega"

/** The id of the <link> that holds the current non-default style sheet. */
export const STYLE_SHEET_ID = "site-style-sheet"

/**
 * Set on that <link> once its sheet has loaded, by the head script and by
 * live picks alike, so a pick can tell a ready sheet from one still loading.
 */
export const STYLE_SHEET_LOADED = "data-loaded"

const NAMES: readonly string[] = STYLES.map((s) => s.name)

export function isStyleName(x: unknown): x is StyleName {
  return typeof x === "string" && NAMES.includes(x)
}

export const styleClass = (style: StyleName) => `style-${style}`

export function styleSheetHref(style: StyleName, basePath: string): string {
  return `${basePath}/styles/style-${style}.css`
}
