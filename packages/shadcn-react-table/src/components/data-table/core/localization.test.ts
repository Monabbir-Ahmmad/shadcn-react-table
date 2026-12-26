import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import {
  defaultLocalization as en,
  type DataTableLocalization,
} from "./localization"

describe("defaultLocalization", () => {
  it("declares its language", () => {
    expect(en.language).toBe("en")
  })

  it("formats numbers for its language", () => {
    expect(en.rowsSelected(1000, 2000)).toBe("1,000 of 2,000 rows selected")
    expect(en.paginationRange(1001, 2000, 12345)).toBe("1,001–2,000 of 12,345")
    expect(en.goToPage(1000)).toBe("Go to page 1,000")
    expect(en.dragRowLabel(1000)).toBe("Row 1,000")
  })

  it("has true/false and drag announcement text", () => {
    expect(en.true).toBe("True")
    expect(en.false).toBe("False")
    expect(en.dragStart("Name")).toBe("Picked up Name.")
    expect(en.dragOver("Name", "Age")).toBe("Name is over Age.")
    expect(en.dragEnd("Name", "Age")).toBe("Name was dropped on Age.")
    expect(en.dragCancel("Name")).toBe(
      "Dragging was cancelled. Name was dropped."
    )
    expect(en.dragInstructions.length).toBeGreaterThan(0)
  })
})

const DEPRECATED = [
  "sortedAscending",
  "sortedDescending",
  "groupedBy",
  "expand",
  "collapse",
  "toggleColumnVisibility",
  "delete",
  "create",
  "required",
] as const

describe("localization keys", () => {
  it("are all read by the table, except the deprecated ones", () => {
    const root = join(import.meta.dirname, "..")
    const source = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
      .map((file) => readFileSync(join(root, file), "utf8"))
      .join("\n")
    const read = new Set(
      [...source.matchAll(/\blocalization\s*\??\.\s*(\w+)/g)].map((m) => m[1])
    )
    // The density button looks its labels up by a key it holds in a map.
    for (const [, key] of source.matchAll(/"(density[A-Z]\w+)"/g)) read.add(key)

    // So do the names of the built-in columns in the drag announcements.
    for (const [, key] of source.matchAll(/_COLUMN_ID, "(\w+)"\]/g))
      read.add(key)

    expect(Object.keys(en).filter((key) => !read.has(key))).toEqual(DEPRECATED)
  })

  it("may leave the deprecated ones out", () => {
    // Compiles only while each of them is optional.
    const rest: Omit<DataTableLocalization, (typeof DEPRECATED)[number]> = en
    const full: DataTableLocalization = rest
    expect(full).toBe(en)
  })
})
