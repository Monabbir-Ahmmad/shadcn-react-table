import { act, cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { userEvent } from "vitest/browser"
import { afterEach, describe, expect, it } from "vitest"

import { Button } from "@workspace/ui/components/button"
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command"
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

import { nextFrame } from "../../../../test/browser/pointer"
import { DataTable } from "../core/data-table"
import type { DataTableInstance, UseDataTableOptions } from "../core/types"
import { useDataTable } from "../core/use-data-table"

afterEach(cleanup)

type Row = { id: string; name: string; city: string }
const data: Row[] = [1, 2, 3].map((n) => ({
  id: String(n),
  name: `name-${n}`,
  city: `city-${n}`,
}))

let table!: DataTableInstance<Row>
const keep = (instance: DataTableInstance<Row>) => {
  table = instance
}

function Table(options: Partial<UseDataTableOptions<Row>>) {
  const instance = useDataTable<Row>({
    data,
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "city", header: "City" },
    ],
    getRowId: (row) => row.id,
    ...options,
  })
  keep(instance)
  return <DataTable table={instance} />
}

/** The table on a page, with a button on both sides of it. */
function Page(options: Partial<UseDataTableOptions<Row>>) {
  return (
    <>
      <button type="button" onClick={() => table.setIsFullscreen(true)}>
        open
      </button>
      <Table {...options} />
      <button type="button">after</button>
    </>
  )
}

const paper = () =>
  document.querySelector<HTMLElement>('[data-slot="data-table"]')!
const active = () => document.activeElement as HTMLElement
const isFullscreen = () => table.getState().isFullscreen
const button = (name: string) => screen.getByRole("button", { name })
const cellOf = (text: string) => screen.getByText(text).closest("td")!

async function settle() {
  for (let i = 0; i < 4; i++) await nextFrame()
}

/** Renders the page and opens full screen from the button before the table. */
async function openFromPage(options: Partial<UseDataTableOptions<Row>> = {}) {
  render(<Page {...options} />)
  await settle()
  button("open").focus()
  await userEvent.keyboard("{Enter}")
  await settle()
  expect(isFullscreen()).toBe(true)
}

async function press(keys: string) {
  await userEvent.keyboard(keys)
  await settle()
}

describe("full screen: Tab", () => {
  it.each([
    ["row actions", { enableEditing: true, editDisplayMode: "row" }],
    ["selection", { enableRowSelection: true }],
  ] as const)(
    "stays inside with nothing under a grid with %s",
    async (_, options) => {
      await openFromPage({ ...options, enablePagination: false })
      let wrapped = false
      for (let i = 0; i < 25; i++) {
        const wasInGrid = active().matches("[data-cell-row]")
        await userEvent.keyboard("{Tab}")
        expect(paper().contains(active())).toBe(true)
        if (wasInGrid) wrapped = true
      }
      expect(wrapped).toBe(true)
      for (let i = 0; i < 25; i++) {
        await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
        expect(paper().contains(active())).toBe(true)
      }
    }
  )

  it("wraps from the last control of the last cell", async () => {
    await openFromPage({
      enablePagination: false,
      enableEditing: true,
      editDisplayMode: "row",
    })
    const edit = screen.getAllByRole("button", { name: "Edit" }).at(-1)!
    edit.focus()
    await userEvent.keyboard("{Tab}")
    expect(paper().contains(active())).toBe(true)
    expect(active()).not.toBe(edit)
  })
})

describe("full screen: Escape", () => {
  it("cancels a keyboard drag, then leaves", async () => {
    await openFromPage({ enableRowOrdering: true })
    const handle = document.querySelector<HTMLElement>(
      "tbody [aria-roledescription]"
    )!
    handle.focus()
    await press("[Space]")
    expect(handle.getAttribute("aria-pressed")).toBe("true")
    await press("{Escape}")
    expect(handle.getAttribute("aria-pressed")).not.toBe("true")
    expect(isFullscreen()).toBe(true)
    // From the handle to its cell, then out.
    await press("{Escape}")
    expect(active().matches("[data-cell-row]")).toBe(true)
    expect(isFullscreen()).toBe(true)
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it("cancels the drag of a row that has no handle", async () => {
    await openFromPage({ enableRowOrdering: true, rowDragMode: "row" })
    cellOf("name-1").focus()
    await press("[Space]")
    expect(document.querySelector("tr[data-dragging]")).not.toBeNull()
    await press("{Escape}")
    expect(document.querySelector("tr[data-dragging]")).toBeNull()
    expect(isFullscreen()).toBe(true)
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it("goes from a cell control to its cell", async () => {
    await openFromPage({ enableRowSelection: true })
    const box = screen.getAllByRole("checkbox", { name: "Select row" })[0]!
    box.focus()
    await press("{Escape}")
    expect(active()).toBe(box.closest("td"))
    expect(isFullscreen()).toBe(true)
  })

  it("cancels an edit", async () => {
    await openFromPage({ enableEditing: true, editDisplayMode: "cell" })
    cellOf("name-1").focus()
    await press("{Enter}")
    expect(active().tagName).toBe("INPUT")
    await press("{Escape}")
    expect(table.getState().editingCell).toBeNull()
    expect(isFullscreen()).toBe(true)
  })

  it("closes an open menu", async () => {
    await openFromPage()
    button("Column visibility").focus()
    await press("{Enter}")
    expect(screen.queryByRole("menu")).not.toBeNull()
    await press("{Escape}")
    await expect.poll(() => screen.queryByRole("menu")).toBeNull()
    expect(isFullscreen()).toBe(true)
  })

  it("leaves while a tooltip shows", async () => {
    await openFromPage()
    button("Column visibility").focus()
    await expect
      .poll(() => document.querySelector('[role="tooltip"]'))
      .not.toBeNull()
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it("leaves a key that a custom cell used", async () => {
    await openFromPage({
      enableKeyboardNavigation: false,
      columns: [
        {
          accessorKey: "name",
          header: "Name",
          cell: () => (
            <button type="button" onKeyDown={(event) => event.preventDefault()}>
              custom
            </button>
          ),
        },
      ],
    })
    screen.getAllByRole("button", { name: "custom" })[0]!.focus()
    await press("{Escape}")
    expect(isFullscreen()).toBe(true)
  })

  it.each([
    ["contenteditable", { contentEditable: true }],
    ["role=textbox", { role: "textbox", tabIndex: 0 }],
  ])("is left to a %s editor", async (_, editor) => {
    await openFromPage({
      enableKeyboardNavigation: false,
      columns: [
        {
          accessorKey: "name",
          header: "Name",
          cell: () => (
            <div
              {...editor}
              data-testid="editor"
              suppressContentEditableWarning
            >
              rich text
            </div>
          ),
        },
      ],
    })
    screen.getAllByTestId("editor")[0]!.focus()
    await press("{Escape}")
    expect(isFullscreen()).toBe(true)
  })

  it("leaves the inner of two tables in full screen, then the outer", async () => {
    let inner!: DataTableInstance<Row>
    const keepInner = (instance: DataTableInstance<Row>) => {
      inner = instance
    }
    function Inner() {
      const instance = useDataTable<Row>({
        data,
        columns: [{ accessorKey: "city", header: "Inner city" }],
        getRowId: (row) => row.id,
      })
      keepInner(instance)
      return <DataTable table={instance} />
    }
    const renderDetailPanel = () => <Inner />
    await openFromPage({
      renderDetailPanel,
      initialState: { expanded: { "1": true } },
    })
    act(() => inner.setIsFullscreen(true))
    await settle()
    await press("{Escape}")
    expect(inner.getState().isFullscreen).toBe(false)
    expect(isFullscreen()).toBe(true)
  })
})

describe("full screen: a command list in the table", () => {
  it("does not keep Escape", async () => {
    await openFromPage({
      renderBottomToolbarCustomActions: () => (
        <Command>
          <CommandInput placeholder="Find" />
          <CommandList>
            <CommandItem>First</CommandItem>
          </CommandList>
        </Command>
      ),
    })
    // Its own field does, as any field.
    screen.getByPlaceholderText("Find").focus()
    await press("{Escape}")
    expect(isFullscreen()).toBe(true)
    button("Show filters").focus()
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })
})

describe("full screen: a modal over the table", () => {
  /** An app's dialog whose button turns itself off, which drops the focus. */
  function DeleteDialog() {
    const [isPending, setIsPending] = React.useState(false)
    const [open, setOpen] = React.useState(true)
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Delete?</DialogTitle>
          <Button disabled={isPending} onClick={() => setIsPending(true)}>
            Delete
          </Button>
        </DialogContent>
      </Dialog>
    )
  }

  /** The same by hand, as other libraries do it: Escape closes it from a
   *  listener on the page that leaves the event as it is. */
  function OwnDeleteDialog() {
    const [isPending, setIsPending] = React.useState(false)
    const [open, setOpen] = React.useState(true)
    React.useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") setOpen(false)
      }
      document.addEventListener("keydown", onKeyDown, true)
      return () => document.removeEventListener("keydown", onKeyDown, true)
    }, [])
    if (!open) return null
    return (
      <>
        <div style={{ position: "fixed", inset: 0, zIndex: 50 }} />
        <div
          role="dialog"
          style={{ position: "fixed", inset: "40%", zIndex: 50 }}
        >
          <button disabled={isPending} onClick={() => setIsPending(true)}>
            Delete
          </button>
          <button>Close</button>
        </div>
      </>
    )
  }

  const dialogs = [
    ["shadcn", DeleteDialog],
    ["another", OwnDeleteDialog],
  ] as const

  async function openDialog(AppDialog: () => React.ReactNode) {
    render(
      <>
        <Table initialState={{ isFullscreen: true }} />
        <AppDialog />
      </>
    )
    await settle()
    button("Delete").focus()
    await press("{Enter}")
    expect(active()).toBe(document.body)
  }

  it.each(dialogs)("keeps Tab, with the focus lost (%s)", async (_, dialog) => {
    await openDialog(dialog)
    // From where the focus was, to the button after it.
    await press("{Tab}")
    expect(active()).toBe(button("Close"))
  })

  it.each(dialogs)("closes on Escape by itself (%s)", async (_, dialog) => {
    await openDialog(dialog)
    await press("{Escape}")
    await expect
      .poll(() => screen.queryByRole("button", { name: "Delete" }))
      .toBeNull()
    expect(isFullscreen()).toBe(true)
    await settle()
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it("is the table's own edit dialog, too", async () => {
    render(
      <Table
        initialState={{ isFullscreen: true }}
        enableEditing
        editDisplayMode="modal"
      />
    )
    act(() => table.beginRowEdit(table.getRow("1")))
    await settle()
    active().blur()
    expect(active()).toBe(document.body)
    await press("{Tab}")
    expect(paper().contains(active())).toBe(false)
    active().blur()
    await press("{Escape}")
    expect(table.getState().editingRowId).toBeNull()
    expect(isFullscreen()).toBe(true)
  })

  it("is not the dialog that the table is in", async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>People</DialogTitle>
          <Table />
        </DialogContent>
      </Dialog>
    )
    await settle()
    act(() => table.setIsFullscreen(true))
    await settle()
    cellOf("name-1").focus()
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })
})

describe("full screen: focus", () => {
  it("goes in when opened from the page, and back when it closes", async () => {
    await openFromPage()
    expect(paper().contains(active())).toBe(true)
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
    expect(active()).toBe(button("open"))
  })

  it("goes back when closed with the table's own button", async () => {
    await openFromPage()
    await userEvent.click(button("Exit full screen"))
    await settle()
    expect(isFullscreen()).toBe(false)
    expect(active()).toBe(button("open"))
  })

  it("stays in the table when opened from it", async () => {
    render(<Page />)
    await settle()
    const toggle = button("Enter full screen")
    toggle.focus()
    await press("{Enter}")
    expect(active()).toBe(toggle)
    cellOf("name-2").focus()
    await press("{Escape}")
    expect(active()).toBe(cellOf("name-2"))
  })

  it("goes in from a menu of the page, whose button is then covered", async () => {
    render(
      <>
        <DropdownMenu>
          <DropdownMenuTrigger>View</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => table.setIsFullscreen(true)}>
              Full screen
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Table />
      </>
    )
    await settle()
    button("View").focus()
    await press("{Enter}")
    await press("{Enter}")
    await expect.poll(() => screen.queryByRole("menu")).toBeNull()
    await settle()
    expect(isFullscreen()).toBe(true)
    expect(paper().contains(active())).toBe(true)
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
    expect(active()).toBe(button("View"))
  })

  it("is left alone when the page loads in full screen", async () => {
    render(
      <React.StrictMode>
        <Page initialState={{ isFullscreen: true }} />
      </React.StrictMode>
    )
    await settle()
    expect(active()).toBe(document.body)
    // The keys still belong to the table.
    await press("{Tab}")
    expect(paper().contains(active())).toBe(true)
    active().blur()
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })
})
