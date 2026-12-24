import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"

import { nextFrame } from "../../../../../test/browser/pointer"
import { DataTable } from "../../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../../core/types"
import { useDataTable } from "../../core/use-data-table"

afterEach(cleanup)

type Row = Record<"a" | "b" | "c" | "d", string>

let table!: DataTableInstance<Row>
const onTable = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Harness(options: Partial<UseDataTableOptions<Row>>) {
  const instance = useDataTable<Row>({
    columns: (["a", "b", "c", "d"] as const).map((id) => ({
      accessorKey: id,
      header: id.toUpperCase(),
      size: 200,
    })),
    data: [{ a: "1", b: "2", c: "3", d: "4" }],
    enableEditing: true,
    createDisplayMode: "row",
    initialState: { columnPinning: { left: ["c", "b"], right: ["a"] } },
    ...options,
  })
  onTable(instance)
  return (
    <div style={{ width: 640 }}>
      <DataTable table={instance} />
    </div>
  )
}

const lefts = (cells: Iterable<Element>) =>
  Array.from(cells, (cell) => Math.round(cell.getBoundingClientRect().left))

describe("inline create row with pinned columns", () => {
  it.each([
    ["semantic", "ltr"],
    ["grid", "ltr"],
    ["semantic", "rtl"],
  ] as const)("lines up with the columns (%s, %s)", async (layoutMode, dir) => {
    render(
      <div dir={dir}>
        <Harness layoutMode={layoutMode} />
      </div>
    )
    act(() => table.beginCreate())
    await nextFrame()

    const createRow = document.querySelector(
      '[data-slot="data-table-create-row"]'
    )!
    const bodyCells = document.querySelectorAll("tbody [data-column-id]")
    const compare = () =>
      expect(lefts(createRow.children)).toEqual(lefts(bodyCells))

    expect(
      Array.from(createRow.querySelectorAll("input"), (el) => el.ariaLabel)
    ).toEqual(["C", "B", "D", "A"])
    compare()

    // Scrolled, the pinned fields stay with their columns, over the others.
    const scroller = document.querySelector<HTMLElement>(
      '[data-slot="data-table-surface"]'
    )!
    scroller.scrollLeft = dir === "rtl" ? -150 : 150
    await nextFrame()
    expect(scroller.scrollLeft).not.toBe(0)
    compare()
    const pinned = screen.getByRole("textbox", { name: "B" })
    const { left, top, width, height } = pinned.getBoundingClientRect()
    const under = document.elementFromPoint(left + width / 2, top + height / 2)
    expect(under).toBe(pinned)
  })
})

describe("inline create row keys", () => {
  it("saves with Enter, and with Escape closes without leaving full screen", async () => {
    const onCreatingRowSave = vi.fn()
    render(
      <Harness
        initialState={{ isFullscreen: true }}
        onCreatingRowSave={onCreatingRowSave}
      />
    )
    act(() => table.beginCreate())
    await userEvent.fill(screen.getByRole("textbox", { name: "B" }), "new")
    await userEvent.keyboard("{Enter}")
    expect(onCreatingRowSave).toHaveBeenCalledTimes(1)
    expect(onCreatingRowSave.mock.calls[0]![0].values).toEqual({ b: "new" })

    await userEvent.keyboard("{Escape}")
    expect(table.getState().isCreating).toBe(false)
    expect(table.getState().isFullscreen).toBe(true)
  })
})
