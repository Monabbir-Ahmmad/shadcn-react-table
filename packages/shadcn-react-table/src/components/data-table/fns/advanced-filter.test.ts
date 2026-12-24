import { describe, expect, it } from "vitest"

import type { AdvancedFilterOperator, FilterVariant } from "../core/types"
import {
  applyOperator,
  getOperatorsForVariant,
  isActiveRule,
} from "./advanced-filter"

const at = (h: number, m = 0, s = 0) => new Date(2025, 0, 10, h, m, s)

type Case = [
  variant: FilterVariant,
  operator: AdvancedFilterOperator,
  value: string,
  value2: string | undefined,
  matches: unknown[],
  misses: unknown[],
]

const cases: Case[] = [
  // By day, whatever the time.
  ["date", "equals", "2025-01-10", undefined, [at(0), at(15)], [at(24)]],
  ["date", "notEquals", "2025-01-10", undefined, [at(24)], [at(0), at(15)]],
  ["date", "greaterThan", "2025-01-10", undefined, [at(24)], [at(15)]],
  ["date", "lessThan", "2025-01-10", undefined, [at(-1)], [at(0)]],
  [
    "date-range",
    "between",
    "2025-01-01",
    "2025-01-10",
    [at(0), at(23, 59)],
    [at(24)],
  ],
  // To the minute.
  [
    "datetime",
    "equals",
    "2025-01-10T09:30",
    undefined,
    [at(9, 30), at(9, 30, 45)],
    [at(9, 31)],
  ],
  [
    "datetime",
    "greaterThan",
    "2025-01-10T09:30",
    undefined,
    [at(9, 31)],
    [at(9, 30, 45)],
  ],
  [
    "datetime-range",
    "between",
    "2025-01-10T09:30",
    "2025-01-10T10:00",
    [at(9, 30), at(10, 0, 30)],
    [at(9, 29), at(10, 1)],
  ],
  // By time of day.
  ["time", "equals", "09:30", undefined, [at(9, 30), "09:30:00"], ["09:31"]],
  ["time", "notEquals", "09:30", undefined, ["09:31"], ["09:30:00"]],
  ["time", "lessThan", "09:00", undefined, [at(8), "8:15"], [at(15), "10:00"]],
  ["time", "greaterThan", "09:00", undefined, [at(15), "10:00"], [at(8)]],
  [
    "time-range",
    "between",
    "09:00",
    "17:00",
    [at(9), "17:00:30"],
    [at(8, 59), "17:01"],
  ],
  // Not in the dialog, but a rule set in code may use them.
  ["date", "greaterThanOrEqual", "2025-01-10", undefined, [at(0)], [at(-1)]],
  ["date", "lessThanOrEqual", "2025-01-10", undefined, [at(23)], [at(24)]],
]

describe("advanced filter rules on dates and times", () => {
  it.each(cases)(
    "%s %s %s %s",
    (variant, operator, value, value2, matches, misses) => {
      const passes = (cell: unknown) =>
        applyOperator(cell, operator, value, value2, variant)
      // A date is the same cell as a Date, its ISO string or its epoch.
      const forms = (cells: unknown[]) =>
        cells.flatMap((cell) =>
          cell instanceof Date
            ? [cell, cell.toISOString(), cell.getTime()]
            : [cell]
        )
      for (const cell of forms(matches))
        expect([cell, passes(cell)]).toEqual([cell, true])
      for (const cell of forms(misses))
        expect([cell, passes(cell)]).toEqual([cell, false])
    }
  )

  it.each(["date", "datetime", "time"] as const)(
    "a blank %s only passes the negative operators",
    (variant) => {
      const value = variant === "time" ? "09:00" : "2025-01-10"
      const passing = getOperatorsForVariant(variant).filter((operator) =>
        applyOperator(null, operator, value, value, variant)
      )
      expect(passing).toEqual(["notEquals", "isEmpty"])
    }
  )
})

describe("advanced filter rules on numbers", () => {
  it.each<[AdvancedFilterOperator, string, string | undefined, number[]]>([
    ["equals", "10.0", undefined, [10]],
    ["notEquals", "10.0", undefined, [9, 11]],
    ["greaterThan", "9.5", undefined, [10, 11]],
    ["lessThanOrEqual", "10", undefined, [9, 10]],
    ["between", "9.5", "10", [10]],
  ])("%s %s %s", (operator, value, value2, expected) => {
    for (const variant of ["range", "range-slider"] as const) {
      const passing = [9, 10, 11].filter((cell) =>
        applyOperator(cell, operator, value, value2, variant)
      )
      expect(passing).toEqual(expected)
    }
  })
})

describe("isActiveRule", () => {
  it("needs every value the operator compares with", () => {
    expect(isActiveRule({ operator: "contains", value: "" })).toBe(false)
    expect(isActiveRule({ operator: "contains", value: "a" })).toBe(true)
    expect(isActiveRule({ operator: "between", value: "1" })).toBe(false)
    expect(isActiveRule({ operator: "between", value: "1", value2: "2" })).toBe(
      true
    )
    expect(isActiveRule({ operator: "isEmpty", value: undefined })).toBe(true)
    expect(isActiveRule({ operator: "equals", value: false })).toBe(true)
  })
})
