import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import { dragPointer, nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import { DataTableDndProvider, useDataTableDropZone } from "../core/dnd-scope"
import type { UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(() => {
  cleanup()
  observer?.disconnect()
})

type Row = { id: string; name: string }
const data: Row[] = ["1", "2", "3", "4"].map((id) => ({ id, name: `n${id}` }))

function Table({
  label,
  ...options
}: Partial<UseDataTableOptions<Row>> & { label: string }) {
  const table = useDataTable<Row>({
    columns: [{ accessorKey: "name", header: label }],
    data,
    getRowId: (row) => row.id,
    enablePagination: false,
    enableTopToolbar: false,
    enableRowDragging: true,
    ...options,
  })
  return (
    <section aria-label={label}>
      <DataTable table={table} />
    </section>
  )
}

function Zone({ id, label }: { id: string; label?: string }) {
  const { setNodeRef } = useDataTableDropZone(id, label)
  return (
    <div ref={setNodeRef} className="h-24">
      {`zone ${id}`}
    </div>
  )
}

const region = (name: string) => within(screen.getByRole("region", { name }))
const grip = (label: string, index: number) =>
  region(label).getAllByRole("button", { name: /reorder row/i })[index]!

/** Everything the live region says from here on, in order. */
let observer: MutationObserver | undefined
const listen = () => {
  const said: string[] = []
  observer = new MutationObserver(() => {
    const text = document.querySelector("[id^=DndLiveRegion]")?.textContent
    if (text && text !== said.at(-1)) said.push(text)
  })
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
  })
  return said
}

const dragTo = async (handle: Element, target: Element) => {
  const from = handle.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  await dragPointer(handle, {
    dx: to.left + 20 - (from.left + from.width / 2),
    dy: to.top + to.height / 2 - (from.top + from.height / 2),
  })
  await nextFrame()
}

describe("announcements between tables", () => {
  it("names a drop zone by its id, or by its label", async () => {
    render(
      <DataTableDndProvider>
        <Table label="Left" />
        <Zone id="trash" />
        <Zone id="archive-2" label="Archive" />
      </DataTableDndProvider>
    )
    await nextFrame()
    const said = listen()
    grip("Left", 3).focus()
    for (const key of ["Space", "ArrowDown", "ArrowDown", "Space"]) {
      await userEvent.keyboard(`[${key}]`)
      await nextFrame()
    }
    expect(said.slice(-3)).toEqual([
      "Row 4 is over trash.",
      "Row 4 is over Archive.",
      "Row 4 was dropped on Archive.",
    ])
  })

  it("numbers a row of another table by its place there", async () => {
    // Both tables use the same row ids, in another order.
    render(
      <DataTableDndProvider>
        <Table label="Left" />
        <Table label="Right" data={[...data].reverse()} />
      </DataTableDndProvider>
    )
    await nextFrame()
    const said = listen()
    await dragTo(grip("Left", 1), region("Right").getByText("n4"))
    expect(said.at(-1)).toBe("Row 2 was dropped on Row 1.")
  })

  it.each<{
    name: string
    options: Partial<UseDataTableOptions<Row>>
    end: string
  }>([
    {
      name: "its title",
      options: { title: "Done" },
      end: "Row 1 was dropped on Done.",
    },
    {
      name: "its caption",
      options: { title: "Done", renderCaption: () => "Finished tasks" },
      end: "Row 1 was dropped on Finished tasks.",
    },
  ])("names another table by $name", async ({ options, end }) => {
    render(
      <DataTableDndProvider>
        <Table label="Left" />
        <Table label="Right" data={[]} {...options} />
      </DataTableDndProvider>
    )
    await nextFrame()
    const said = listen()
    await dragTo(grip("Left", 0), region("Right").getByText("Right"))
    expect(said.at(-1)).toBe(end)
  })

  // A row let go on the header of a table is dropped on the table, like one
  // let go on a table without rows.
  it.each([
    { name: "without rows", rows: [] },
    { name: "with rows, on its header", rows: data },
  ])(
    "names a table without a name ($name) by its column headings, never by its drag id",
    async ({ rows }) => {
      render(
        <DataTableDndProvider>
          <Table label="Left" />
          <Table
            label="Right"
            data={rows}
            columns={[
              { accessorKey: "id", header: "Id" },
              { accessorKey: "name", header: "Right" },
            ]}
          />
        </DataTableDndProvider>
      )
      await nextFrame()
      const said = listen()
      await dragTo(grip("Left", 0), region("Right").getByText("Right"))
      expect(said.slice(-2)).toEqual([
        "Row 1 is over Id, Right.",
        "Row 1 was dropped on Id, Right.",
      ])
      expect(said.join()).not.toContain("::")
    }
  )
})
