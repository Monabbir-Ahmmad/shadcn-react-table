import { describe, expect, it } from "vitest"

import { declaredVars, undefinedVars } from "./css-vars.mjs"

describe("declaredVars", () => {
  it("collects every custom property a sheet declares", () => {
    const css =
      ":root{--radius:.5rem;--radius-md:calc(var(--radius)*.8)}.a{--b: 1px}"
    expect([...declaredVars(css)].sort()).toEqual([
      "--b",
      "--radius",
      "--radius-md",
    ])
  })
})

describe("undefinedVars", () => {
  it("lists bare var() reads that nothing declares", () => {
    const css = ".a{border-radius:min(var(--radius-md),12px)}"
    expect(undefinedVars(css, new Set(["--radius"]))).toEqual(["--radius-md"])
  })

  it("accepts variables the sheet or the page declares", () => {
    const css = ".a{--c:1px;width:var(--c);color:var(--primary)}"
    expect(undefinedVars(css, new Set(["--primary"]))).toEqual([])
  })

  it("accepts reads with a fallback", () => {
    const css = ".a{padding:calc(var(--spacing,.25rem) * 2)}"
    expect(undefinedVars(css, new Set())).toEqual([])
  })

  it("skips allowed names", () => {
    const css = ".a{max-height:var(--available-height)}"
    expect(undefinedVars(css, new Set(), ["--available-height"])).toEqual([])
  })

  it("lists each name once, sorted", () => {
    const css = ".a{a:var(--z);b:var(--y);c:var(--z)}"
    expect(undefinedVars(css, new Set())).toEqual(["--y", "--z"])
  })
})
