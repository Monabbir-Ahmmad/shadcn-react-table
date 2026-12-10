import { describe, expect, it } from "vitest"

import { DEFAULT_PREFS, migratePrefs } from "./theme-store"

describe("migratePrefs", () => {
  it("fills missing prefs from the defaults", () => {
    expect(migratePrefs({})).toEqual(DEFAULT_PREFS)
    expect(migratePrefs({ accent: "blue" })).toEqual({
      ...DEFAULT_PREFS,
      accent: "blue",
    })
  })

  it("starts at shadcn's default radius and solid menus", () => {
    expect(DEFAULT_PREFS.radius).toBe("default")
    expect(DEFAULT_PREFS.menuColor).toBe("default")
  })

  it.each([
    ["0rem", "default"],
    ["0.3rem", "small"],
    ["0.45rem", "small"],
    ["0.625rem", "medium"],
    ["0.65rem", "medium"],
    ["1rem", "large"],
    ["bogus", "default"],
    ["large", "large"],
  ])("moves a saved %s radius to %s", (radius, name) => {
    expect(migratePrefs({ radius: radius as never }).radius).toBe(name)
  })

  it("locks a saved Lyra radius to none", () => {
    expect(migratePrefs({ style: "lyra", radius: "small" }).radius).toBe("none")
  })

  it("defaults a missing or unknown menu color", () => {
    expect(migratePrefs({}).menuColor).toBe("default")
    expect(migratePrefs({ menuColor: "bogus" as never }).menuColor).toBe(
      "default"
    )
  })

  it("pairs a saved translucent menu with the Subtle accent", () => {
    expect(
      migratePrefs({ menuColor: "default-translucent", menuAccent: "bold" })
        .menuAccent
    ).toBe("subtle")
  })

  it("keeps a known menu color", () => {
    expect(migratePrefs({ menuColor: "inverted-translucent" }).menuColor).toBe(
      "inverted-translucent"
    )
  })

  it("defaults the style to Vega", () => {
    expect(migratePrefs({}).style).toBe("vega")
  })

  it("defaults the body and heading fonts to Raleway", () => {
    expect(DEFAULT_PREFS.font).toBe("raleway")
    expect(DEFAULT_PREFS.heading).toBe("raleway")
  })

  it("keeps a known style", () => {
    expect(migratePrefs({ style: "nova" }).style).toBe("nova")
  })

  it("drops a style it does not know", () => {
    expect(migratePrefs({ style: "bogus" as never }).style).toBe("vega")
  })
})
