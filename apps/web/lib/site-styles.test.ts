import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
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

  it("defaults to Vega", () => {
    expect(DEFAULT_STYLE).toBe("vega")
    expect(styleClass(DEFAULT_STYLE)).toBe("style-vega")
  })

  it("bundles the default style, and only it, into globals.css", () => {
    const globals = readFileSync(join(SHEETS, "globals.css"), "utf8")
    const bundled = [...globals.matchAll(/@import "\.\/style-([a-z]+)\.css"/g)]
    expect(bundled.map((m) => m[1])).toEqual([DEFAULT_STYLE])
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
