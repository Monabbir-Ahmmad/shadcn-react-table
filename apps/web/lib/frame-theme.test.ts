import { describe, expect, it } from "vitest"

import { frameTheme, STYLE_DEFAULT, STYLE_FONTS } from "./frame-theme"
import { STYLES } from "./site-styles"
import { FONTS } from "./theme-presets"

describe("frameTheme", () => {
  const choice = {
    accent: "lime",
    base: "neutral",
    font: STYLE_DEFAULT,
    radius: "default" as const,
    icons: "lucide" as const,
  }

  it("gives each style its own font when the font is the style default", () => {
    expect(frameTheme(choice, "lyra", false).font).toBe("mono")
    expect(frameTheme(choice, "maia", true)).toMatchObject({
      font: "raleway",
      dark: true,
    })
  })

  it("applies a picked font to every style", () => {
    const picked = { ...choice, font: "geist" }
    for (const { name } of STYLES)
      expect(frameTheme(picked, name, false).font).toBe("geist")
  })

  it("sends shadcn's radius presets as CSS lengths", () => {
    expect(frameTheme(choice, "vega", false).radius).toBe("0.625rem")
    expect(
      frameTheme({ ...choice, radius: "large" }, "maia", false).radius
    ).toBe("0.875rem")
    expect(
      frameTheme({ ...choice, radius: "none" }, "nova", false).radius
    ).toBe("0")
  })

  it("keeps Lyra and Sera square whatever the radius pick", () => {
    for (const style of ["lyra", "sera"] as const)
      expect(
        frameTheme({ ...choice, radius: "large" }, style, false).radius
      ).toBe("0")
  })

  it("gives Rhea the default radius for Large", () => {
    expect(
      frameTheme({ ...choice, radius: "large" }, "rhea", false).radius
    ).toBe("0.625rem")
  })

  it("only names fonts the presets know", () => {
    for (const font of Object.values(STYLE_FONTS))
      expect(FONTS.some((f) => f.name === font)).toBe(true)
  })
})
