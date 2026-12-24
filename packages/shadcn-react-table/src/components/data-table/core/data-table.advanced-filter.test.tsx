import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { DataTable } from "./data-table"
import type {
  AdvancedFilterGroup,
  AdvancedFilterRule,
  DataTableInstance,
  UseDataTableOptions,
} from "./types"
import { useDataTable } from "./use-data-table"

// Vitest globals are off, so Testing Library does not auto-unmount.
afterEach(cleanup)

type Item = { id: string; name: string; kind?: string; kids?: Item[] }

const items: Item[] = [
  { id: "1", name: "Ann" },
  { id: "2", name: "Bob" },
]

type Options = Partial<UseDataTableOptions<Item>>

let table!: DataTableInstance<Item>
function Harness({
  onTable,
  ...options
}: Options & { onTable: (table: DataTableInstance<Item>) => void }) {
  const instance = useDataTable<Item>({
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "kind", header: "Kind" },
    ],
    data: items,
    getRowId: (row) => row.id,
    enableAdvancedFilter: true,
    ...options,
  })
  onTable(instance)
  return <DataTable table={instance} />
}

const mount = (options: Options) =>
  render(<Harness {...options} onTable={(t) => (table = t)} />)

const ids = () => table.getRowModel().rows.map((row) => row.id)

const contains = (
  id: string,
  value: string | undefined,
  columnId = "name"
): AdvancedFilterRule => ({ id, columnId, operator: "contains", value })

describe("advanced filter", () => {
  it.each(["and", "or"] as const)(
    "skips an unfinished rule when matching with %s",
    (logic) => {
      mount({
        initialState: {
          advancedFilter: {
            logic,
            rules: [contains("a", "ann"), contains("b", undefined)],
          },
        },
      })
      expect(ids()).toEqual(["1"])
      // The badge counts the rules that filter.
      expect(
        screen.getByRole("button", { name: "Advanced filters" }).textContent
      ).toBe("1")
    }
  )

  it("shows every row, and no badge, when no rule is finished", () => {
    mount({
      initialState: {
        advancedFilter: { logic: "or", rules: [contains("a", "")] },
      },
    })
    expect(ids()).toEqual(["1", "2"])
    expect(
      screen.getByRole("button", { name: "Advanced filters" }).textContent
    ).toBe("")
  })

  it("compares a date column's rules by day", () => {
    mount({
      columns: [
        {
          id: "day",
          header: "Day",
          accessorFn: (row) => new Date(2025, 0, Number(row.id), 15),
          meta: { filterVariant: "date" },
        },
      ],
      initialState: {
        advancedFilter: {
          logic: "and",
          rules: [
            {
              id: "a",
              columnId: "day",
              operator: "equals",
              value: "2025-01-02",
            },
          ],
        },
      },
    })
    expect(ids()).toEqual(["2"])
  })

  it("gives a new rule an id no restored rule has", () => {
    // Ids count up from 1 on each page load, so saved rules hold the next two.
    mount({
      initialState: {
        showAdvancedFilterPanel: true,
        advancedFilter: {
          logic: "and",
          rules: Array.from({ length: 2 }, (_, i) =>
            contains(`cn-adv-rule-${i + 1}`, "ann")
          ),
        },
      },
    })
    const dialog = within(screen.getByRole("dialog"))
    fireEvent.click(dialog.getByRole("button", { name: "Add filter" }))
    const values = () =>
      dialog
        .getAllByRole("textbox")
        .map((input) => (input as HTMLInputElement).value)
    fireEvent.change(dialog.getAllByRole("textbox").at(-1)!, {
      target: { value: "x" },
    })
    expect(values()).toEqual(["ann", "ann", "x"])
  })
})

describe("advanced filter dialog", () => {
  it("names the operator picker for screen readers", () => {
    mount({
      initialState: {
        showAdvancedFilterPanel: true,
        advancedFilter: { logic: "and", rules: [contains("a", "ann")] },
      },
    })
    expect(screen.getByRole("combobox", { name: "Operator" }).textContent).toBe(
      "contains"
    )
  })
})

describe("advanced filter on tree data", () => {
  const tree: Item[] = [
    {
      id: "p",
      name: "ann team",
      kids: [
        { id: "k1", name: "ann", kids: [{ id: "g1", name: "zoe" }] },
        { id: "k2", name: "bob" },
      ],
    },
    { id: "q", name: "bob team", kids: [{ id: "k3", name: "ann" }] },
    { id: "r", name: "cal team", kids: [{ id: "k4", name: "cal" }] },
  ]

  const treeOptions: Options = {
    data: tree,
    getSubRows: (row) => row.kids,
    enableExpanding: true,
  }

  const shape = () => {
    const model = table.getFilteredRowModel()
    return {
      shown: ids(),
      flat: model.flatRows.map((row) => row.id),
      byId: Object.keys(model.rowsById).sort(),
    }
  }

  it.each<[string, Options, string[]]>([
    ["root down", {}, ["p", "k1"]],
    [
      "with filterFromLeafRows",
      { filterFromLeafRows: true },
      ["p", "k1", "q", "k3"],
    ],
    [
      "with maxLeafRowFilterDepth: 0",
      { maxLeafRowFilterDepth: 0 },
      ["p", "k1", "g1", "k2"],
    ],
    [
      "with filterFromLeafRows and maxLeafRowFilterDepth: 1",
      { filterFromLeafRows: true, maxLeafRowFilterDepth: 1 },
      ["p", "k1", "g1", "q", "k3"],
    ],
  ])("keeps the rows a column filter keeps, %s", (_, options, expected) => {
    mount({
      ...treeOptions,
      ...options,
      initialState: {
        expanded: true,
        columnFilters: [{ id: "name", value: "ann" }],
      },
    })
    const byColumnFilter = shape()
    cleanup()
    mount({
      ...treeOptions,
      ...options,
      initialState: {
        expanded: true,
        advancedFilter: { logic: "and", rules: [contains("a", "ann")] },
      },
    })
    expect(shape()).toEqual(byColumnFilter)
    expect(ids()).toEqual(expected)
  })

  it("leaves the unfiltered rows as they were", () => {
    mount({ ...treeOptions, initialState: { expanded: true } })
    const all = ids()
    const group = (value: string): AdvancedFilterGroup => ({
      logic: "and",
      rules: [contains("a", value)],
    })
    cleanup()
    mount({
      ...treeOptions,
      initialState: { expanded: true, advancedFilter: group("ann") },
    })
    expect(table.getPreFilteredRowModel().flatRows).toHaveLength(all.length)
    expect(
      table.getPreFilteredRowModel().rows.map((row) => row.subRows.length)
    ).toEqual([2, 1, 1])
  })

  it("needs a passing sub-row under a parent another filter only kept for it", () => {
    mount({
      ...treeOptions,
      filterFromLeafRows: true,
      data: [
        {
          id: "q",
          name: "bob team",
          kind: "x",
          kids: [{ id: "k3", name: "ann", kind: "y" }],
        },
      ],
      initialState: {
        expanded: true,
        // Only the sub-row passes this, only the parent passes the rule.
        columnFilters: [{ id: "name", value: "ann" }],
        advancedFilter: { logic: "and", rules: [contains("a", "x", "kind")] },
      },
    })
    expect(ids()).toEqual([])
  })
})
