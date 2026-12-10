import { readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  DEFAULT_STYLE,
  isStyleName,
  STYLES,
  styleClass,
  styleSheetHref,
} from "./site-styles"

const SHEETS = fileURLToPath(
  new URL("../../../packages/ui/src/styles/", import.meta.url)
)

describe("STYLES", () => {
  it("lists exactly the style sheets packages/ui ships", () => {
    const onDisk = readdirSync(SHEETS)
      .map((file) => /^style-([a-z]+)\.css$/.exec(file)?.[1])
      .filter(Boolean)
      .sort()
    expect(STYLES.map((s) => s.name).sort()).toEqual(onDisk)
  })

  it("defaults to Maia, the style globals.css bundles", () => {
    expect(DEFAULT_STYLE).toBe("maia")
    expect(styleClass(DEFAULT_STYLE)).toBe("style-maia")
  })
})

describe("isStyleName", () => {
  it("accepts a known style only", () => {
    expect(isStyleName("nova")).toBe(true)
    expect(isStyleName("default")).toBe(false)
    expect(isStyleName(undefined)).toBe(false)
    expect(isStyleName("__proto__")).toBe(false)
  })
})

describe("styleSheetHref", () => {
  it("prefixes the base path", () => {
    expect(styleSheetHref("nova", "/shadcn-react-table")).toBe(
      "/shadcn-react-table/styles/style-nova.css"
    )
    expect(styleSheetHref("nova", "")).toBe("/styles/style-nova.css")
  })
})
