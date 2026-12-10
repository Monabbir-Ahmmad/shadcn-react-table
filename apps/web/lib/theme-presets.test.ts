import { describe, expect, it } from "vitest"

import {
  ACCENTS,
  BASE_COLORS,
  fitRadius,
  FONTS,
  fitMenuAccent,
  isInverted,
  isRadiusLocked,
  isTranslucent,
  MENU_ACCENTS,
  MENU_COLORS,
  RADII,
  RADIUS_PRESETS,
  radiusValue,
  themeCss,
  themeVars,
} from "./theme-presets"

describe("themeVars", () => {
  it("sets the accent, radius and font", () => {
    const vars = themeVars(
      {
        accent: ACCENTS[0]!.name,
        base: "neutral",
        font: "geist",
        radius: "0.5rem",
      },
      false
    )
    expect(vars["--primary"]).toBe(ACCENTS[0]!.light.primary)
    expect(vars["--radius"]).toBe("0.5rem")
    expect(vars["--font-sans"]).toBe(
      FONTS.find((f) => f.name === "geist")!.value
    )
    expect(vars["--background"]).toBeDefined()
  })

  it("uses the dark ramp and dark accent in dark mode", () => {
    const prefs = {
      accent: "lime",
      base: "zinc",
      font: "geist",
      radius: "0rem",
    }
    const light = themeVars(prefs, false)
    const dark = themeVars(prefs, true)
    expect(dark["--background"]).not.toBe(light["--background"])
    expect(dark["--primary"]).toBe(
      ACCENTS.find((a) => a.name === "lime")!.dark.primary
    )
  })

  it("falls back to the first preset for unknown names", () => {
    const vars = themeVars(
      { accent: "nope", base: "nope", font: "nope", radius: "0rem" },
      false
    )
    expect(vars["--primary"]).toBe(ACCENTS[0]!.light.primary)
    expect(BASE_COLORS.length).toBeGreaterThan(1)
  })
})

describe("FONTS", () => {
  it("offers the mono font the site loads", () => {
    const mono = FONTS.find((f) => f.name === "mono")
    expect(mono?.value).toBe("var(--font-mono)")
    expect(
      themeVars(
        { accent: "lime", base: "neutral", font: "mono", radius: "0rem" },
        false
      )["--font-sans"]
    ).toBe("var(--font-mono)")
  })
})

describe("RADII", () => {
  it("includes shadcn's default radius", () => {
    expect(RADII).toContain("0.625rem")
    expect(RADII).not.toContain("0.65rem")
  })
})

describe("heading font", () => {
  it("sets --font-heading from its own pick, separate from the body", () => {
    const vars = themeVars(
      {
        accent: "lime",
        base: "neutral",
        font: "geist",
        heading: "serif",
        radius: "0rem",
      },
      false
    )
    expect(vars["--font-sans"]).toBe("var(--font-geist)")
    expect(vars["--font-heading"]).toBe("var(--font-noto-serif)")
  })
})

describe("menu accent", () => {
  const prefs = { accent: "blue", base: "zinc", font: "geist", radius: "0rem" }

  it("subtle keeps the base color's quiet highlight", () => {
    const vars = themeVars({ ...prefs, menuAccent: "subtle" }, false)
    expect(vars["--accent"]).toBe(themeVars(prefs, false)["--accent"])
    expect(vars["--accent"]).not.toBe(vars["--primary"])
  })

  it("bold highlights with the accent color", () => {
    for (const dark of [false, true]) {
      const vars = themeVars({ ...prefs, menuAccent: "bold" }, dark)
      expect(vars["--accent"]).toBe(vars["--primary"])
      expect(vars["--accent-foreground"]).toBe(vars["--primary-foreground"])
    }
  })
})

describe("choices", () => {
  it("has unique names in every list", () => {
    for (const list of [ACCENTS, BASE_COLORS, FONTS, MENU_ACCENTS]) {
      const names = list.map((x) => x.name)
      expect(new Set(names).size).toBe(names.length)
    }
    expect(new Set(RADII).size).toBe(RADII.length)
  })

  it("offers at least nine accents and seven fonts", () => {
    expect(ACCENTS.length).toBeGreaterThanOrEqual(9)
    expect(FONTS.length).toBeGreaterThanOrEqual(7)
  })
})

describe("shadcn radius", () => {
  it.each([
    ["default", "0.625rem"],
    ["none", "0"],
    ["small", "0.45rem"],
    ["medium", "0.625rem"],
    ["large", "0.875rem"],
  ] as const)("maps %s to %s", (name, value) => {
    expect(radiusValue(name)).toBe(value)
  })

  it("lists shadcn's presets in order", () => {
    expect(RADIUS_PRESETS.map((r) => r.name)).toEqual([
      "default",
      "none",
      "small",
      "medium",
      "large",
    ])
  })

  it.each([
    ["lyra", "large", "none"],
    ["sera", "small", "none"],
    ["rhea", "large", "default"],
    ["rhea", "small", "small"],
    ["vega", "large", "large"],
  ] as const)("fits %s + %s to %s", (style, radius, fitted) => {
    expect(fitRadius(style, radius)).toBe(fitted)
  })

  it("locks the radius for Lyra and Sera only", () => {
    expect(isRadiusLocked("lyra")).toBe(true)
    expect(isRadiusLocked("sera")).toBe(true)
    expect(isRadiusLocked("vega")).toBe(false)
    expect(isRadiusLocked("rhea")).toBe(false)
  })
})

describe("menu color", () => {
  it("offers shadcn's four menu colors", () => {
    expect(MENU_COLORS.map((m) => [m.name, m.label])).toEqual([
      ["default", "Default / Solid"],
      ["default-translucent", "Default / Translucent"],
      ["inverted", "Inverted / Solid"],
      ["inverted-translucent", "Inverted / Translucent"],
    ])
  })

  it("treats only the inverted colors as inverted", () => {
    expect(isInverted("inverted")).toBe(true)
    expect(isInverted("inverted-translucent")).toBe(true)
    expect(isInverted("default")).toBe(false)
    expect(isInverted("default-translucent")).toBe(false)
  })
})

describe("translucent menus", () => {
  it("treats only the translucent colors as translucent", () => {
    expect(isTranslucent("default-translucent")).toBe(true)
    expect(isTranslucent("inverted-translucent")).toBe(true)
    expect(isTranslucent("default")).toBe(false)
    expect(isTranslucent("inverted")).toBe(false)
  })

  it.each([
    ["default-translucent", "bold", "subtle"],
    ["inverted-translucent", "bold", "subtle"],
    ["default", "bold", "bold"],
    ["inverted", "subtle", "subtle"],
  ] as const)("fits %s + %s to %s", (color, accent, fitted) => {
    expect(fitMenuAccent(color, accent)).toBe(fitted)
  })
})

describe("themeCss", () => {
  const prefs = {
    accent: ACCENTS[0]!.name,
    base: "neutral",
    font: "geist",
    radius: "0.625rem",
  }

  it("writes the light theme on :root, then the dark theme on .dark", () => {
    const css = themeCss(prefs)
    expect(css.startsWith(":root{")).toBe(true)
    expect(css.indexOf(".dark{")).toBeGreaterThan(css.indexOf(":root{"))
    expect(css).toContain("--radius:0.625rem")
  })

  it("puts each mode's accent in its own block", () => {
    const css = themeCss(prefs)
    const [root, dark] = css.split(".dark{")
    expect(root).toContain(`--primary:${ACCENTS[0]!.light.primary};`)
    expect(dark).toContain(`--primary:${ACCENTS[0]!.dark.primary};`)
  })
})
