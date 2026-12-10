import type { StyleName } from "./site-styles"
import type { FrameTheme } from "./style-frame-protocol"
import { fitRadius, radiusValue, type RadiusName } from "./theme-presets"

/**
 * The home page deck's picker values: the font may be STYLE_DEFAULT, and the
 * radius is one of shadcn's presets, like the site's theme customizer.
 */
export type FrameChoice = Omit<FrameTheme, "dark" | "radius"> & {
  radius: RadiusName
}

/** Font picker value meaning "each style uses its own font". */
export const STYLE_DEFAULT = "style"

/** Each style's own font, like shadcn's create page pairs them. */
export const STYLE_FONTS: Partial<Record<StyleName, string>> = {
  vega: "geist",
  nova: "geist",
  maia: "raleway",
  lyra: "mono",
  mira: "geist",
  sera: "serif",
}

/**
 * The theme one style's frame gets: a picked font wins over the style's own,
 * and the radius follows shadcn's rules for the style (Lyra and Sera stay
 * square, Rhea has no Large).
 */
export function frameTheme(
  choice: FrameChoice,
  style: StyleName,
  dark: boolean
): FrameTheme {
  const own = STYLE_FONTS[style] ?? "geist"
  return {
    ...choice,
    font: choice.font === STYLE_DEFAULT ? own : choice.font,
    radius: radiusValue(fitRadius(style, choice.radius)),
    dark,
  }
}
