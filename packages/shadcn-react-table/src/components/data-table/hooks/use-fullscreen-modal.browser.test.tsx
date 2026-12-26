import { act, cleanup, render, screen } from "@testing-library/react"
import * as React from "react"
import { createPortal } from "react-dom"
import { userEvent } from "vitest/browser"
import { afterEach, describe, expect, it, onTestFinished } from "vitest"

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
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { Sheet, SheetContent, SheetTitle } from "@workspace/ui/components/sheet"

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

const tooltips = () =>
  Array.from(document.querySelectorAll('[role="tooltip"]'), (el) =>
    el.textContent?.trim()
  )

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
const renderInner = () => <Inner />

const innerPaper = () =>
  document.querySelectorAll<HTMLElement>('[data-slot="data-table"]')[1]!
const areFullscreen = () => ({
  inner: inner.getState().isFullscreen,
  outer: isFullscreen(),
})

/** Two tables in full screen: the inner one is in a detail panel of the
 *  outer one, and opened last. */
async function openTwo() {
  await openFromPage({
    renderDetailPanel: renderInner,
    initialState: { expanded: { "1": true } },
  })
  act(() => inner.setIsFullscreen(true))
  await settle()
}

/** The content of a popover where it is written, and not in a portal:
 *  shadcn's draws its own in one, as the only child of it. */
function InPlaceContent(props: React.ComponentProps<typeof PopoverContent>) {
  const portal = PopoverContent(props) as React.ReactElement<{
    children: React.ReactNode
  }>
  return portal.props.children
}

/** A button with a popup that it does not say is open. */
function Hint() {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <button type="button" onClick={() => setOpen(true)}>
          Hint
        </button>
      </PopoverAnchor>
      <PopoverContent onOpenAutoFocus={(event) => event.preventDefault()}>
        Hint body
      </PopoverContent>
    </Popover>
  )
}

/** The same with a role of its own in place of a dialog's: a question to
 *  answer, or no more than the frame of a list to pick from. `inPlace`: drawn
 *  where its button is, and not in a portal. */
function Popup({
  inPlace,
  ...content
}: React.ComponentProps<typeof PopoverContent> & { inPlace?: boolean }) {
  const [open, setOpen] = React.useState(false)
  const Content = inPlace ? InPlaceContent : PopoverContent
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <button type="button" onClick={() => setOpen(true)}>
          More
        </button>
      </PopoverAnchor>
      <Content
        onOpenAutoFocus={(event) => event.preventDefault()}
        {...content}
      />
    </Popover>
  )
}

/** A menu by hand, as other libraries draw one: it has the role and does not
 *  say that it is open, or says it with a word of its own. `inDialog`: put in
 *  the dialog that the table is in, which leaves the pointer to it. */
function OwnMenu({ state, inDialog }: { state?: string; inDialog?: boolean }) {
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open])
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        More
      </button>
      {open &&
        createPortal(
          <div
            role="menu"
            data-state={state}
            style={{
              position: "fixed",
              inset: "45%",
              zIndex: 60,
              pointerEvents: "auto",
            }}
          >
            Own menu
          </div>,
          inDialog
            ? document.querySelector(
                '[role="dialog"]:not([data-slot="data-table"])'
              )!
            : document.body
        )}
    </>
  )
}

/** A popup of the page that stays open, whatever is pressed or focused next. */
function Pinned() {
  return (
    <Popover defaultOpen>
      <PopoverAnchor />
      <PopoverContent
        onOpenAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        Still here
      </PopoverContent>
    </Popover>
  )
}

/** A panel beside the table that leaves the rest in use, and the focus where
 *  it is. */
function Panel() {
  const [open, setOpen] = React.useState(false)
  return (
    <Sheet modal={false} open={open} onOpenChange={setOpen}>
      <button type="button" onClick={() => setOpen(true)}>
        Details
      </button>
      <SheetContent
        side="left"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <SheetTitle>Row details</SheetTitle>
      </SheetContent>
    </Sheet>
  )
}

/** A menu that stays open while the focus is somewhere else. */
function ViewMenu() {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger>View</DropdownMenuTrigger>
      <DropdownMenuContent
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DropdownMenuItem>Compact</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A notice of the page that calls itself a dialog, and is no popup. `over`:
 *  drawn over everything else, where it takes the pointer from a modal dialog
 *  too. */
function Banner({ hidden, over }: { hidden?: boolean; over?: boolean }) {
  return (
    <div
      role="dialog"
      aria-label="Cookies"
      hidden={hidden}
      style={{
        position: "fixed",
        left: 0,
        bottom: 0,
        ...(over && { zIndex: 100, pointerEvents: "auto" }),
      }}
    >
      We use cookies <button type="button">Accept</button>
    </div>
  )
}

/** Draws a notice of the page over the middle of an element, on top of
 *  everything else: as a toast lands on a popup. */
function drawOver(el: Element) {
  const { left, top, width, height } = el.getBoundingClientRect()
  const notice = document.createElement("div")
  notice.textContent = "Saved"
  Object.assign(notice.style, {
    position: "fixed",
    left: `${left + width / 4}px`,
    top: `${top + height / 4}px`,
    width: `${width / 2}px`,
    height: `${height / 2}px`,
    zIndex: "100",
    pointerEvents: "auto",
  })
  document.body.append(notice)
  onTestFinished(() => notice.remove())
}

/** The list of cmdk, which is a listbox wherever it is drawn. */
function Commands() {
  return (
    <Command>
      <CommandList>
        <CommandItem>First command</CommandItem>
      </CommandList>
    </Command>
  )
}

/** A table of the page in full screen, with `children` in its toolbar. */
function PageTable({ children }: { children: React.ReactNode }) {
  const instance = useDataTable<Row>({
    data,
    columns: [{ accessorKey: "city", header: "City" }],
    getRowId: (row) => row.id,
    initialState: { isFullscreen: true },
    renderTopToolbarCustomActions: () => children,
  })
  return <DataTable table={instance} />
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

  it("goes into the inner of two tables, with the focus on the page", async () => {
    await openTwo()
    active().blur()
    expect(active()).toBe(document.body)
    await press("{Tab}")
    expect(innerPaper().contains(active())).toBe(true)
    // On its first Tab stop, as in one table.
    expect(active()).not.toBe(innerPaper())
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
    await openTwo()
    await press("{Escape}")
    expect(inner.getState().isFullscreen).toBe(false)
    expect(isFullscreen()).toBe(true)
  })

  it("leaves the inner of two tables first, with the focus on the page", async () => {
    await openTwo()
    active().blur()
    expect(active()).toBe(document.body)
    await press("{Escape}")
    expect(areFullscreen()).toEqual({ inner: false, outer: true })
    await press("{Escape}")
    expect(areFullscreen()).toEqual({ inner: false, outer: false })
  })

  it("answers the keys of the page again once the inner table has left", async () => {
    await openTwo()
    await press("{Escape}")
    expect(areFullscreen()).toEqual({ inner: false, outer: true })
    active().blur()
    expect(active()).toBe(document.body)
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it("leaves the inner of two tables only, while a tooltip shows", async () => {
    await openTwo()
    const toggle = Array.from(innerPaper().querySelectorAll("button")).find(
      (el) => el.getAttribute("aria-label") === "Exit full screen"
    )!
    toggle.focus()
    await expect.poll(tooltips).toEqual(["Exit full screen"])
    await press("{Escape}")
    expect(areFullscreen()).toEqual({ inner: false, outer: true })
  })

  it("closes a popup that left the focus on its button", async () => {
    await openFromPage({
      renderTopToolbarCustomActions: () => (
        <Popover>
          <PopoverTrigger>About</PopoverTrigger>
          <PopoverContent onOpenAutoFocus={(event) => event.preventDefault()}>
            About these rows
          </PopoverContent>
        </Popover>
      ),
    })
    button("About").focus()
    await press("{Enter}")
    expect(screen.queryByText("About these rows")).not.toBeNull()
    expect(active()).toBe(button("About"))
    await press("{Escape}")
    await expect.poll(() => screen.queryByText("About these rows")).toBeNull()
    expect(isFullscreen()).toBe(true)
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it("closes a popup whose button does not say that it is open", async () => {
    await openFromPage({ renderTopToolbarCustomActions: () => <Hint /> })
    button("Hint").focus()
    await press("{Enter}")
    expect(active()).toBe(button("Hint"))
    await press("{Escape}")
    await expect.poll(() => screen.queryByText("Hint body")).toBeNull()
    expect(isFullscreen()).toBe(true)
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it("closes a popup of the page, with the focus on the page", async () => {
    render(
      <>
        <Popover defaultOpen>
          <PopoverTrigger>Inbox</PopoverTrigger>
          <PopoverContent onOpenAutoFocus={(event) => event.preventDefault()}>
            Nothing new
          </PopoverContent>
        </Popover>
        <Table initialState={{ isFullscreen: true }} />
      </>
    )
    await settle()
    expect(active()).toBe(document.body)
    await press("{Escape}")
    await expect.poll(() => screen.queryByText("Nothing new")).toBeNull()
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
    // The dialog put the focus on a button of the toolbar when it opened: the
    // tooltip of that one takes a moment to go.
    await expect.poll(tooltips).toEqual([])
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })
})

describe.each([
  ["dialog", Dialog, DialogContent, DialogTitle],
  ["sheet", Sheet, SheetContent, SheetTitle],
] as const)("full screen: a table in a %s", (_, Layer, Content, Title) => {
  /** What the dialog was told to do: `false` is to close. */
  let changes: boolean[] = []
  const onOpenChange = (open: boolean) => {
    changes.push(open)
  }

  /** Whether the dialog around the table takes the pointer from the page
   *  under it: one that is not modal leaves the page in use. */
  const Modal = React.createContext(true)

  /** The app's dialog around the table. `keepsOpen`: Escape does not close
   *  it. */
  function Around({
    keepsOpen = false,
    children,
  }: {
    keepsOpen?: boolean
    children: React.ReactNode
  }) {
    const modal = React.useContext(Modal)
    const [open, setOpen] = React.useState(true)
    return (
      <Layer
        open={open}
        modal={modal}
        onOpenChange={(next) => {
          onOpenChange(next)
          setOpen(next)
        }}
      >
        <Content
          onEscapeKeyDown={
            keepsOpen ? (event) => event.preventDefault() : undefined
          }
        >
          <Title>People</Title>
          {children}
        </Content>
      </Layer>
    )
  }

  /** The table's state is kept above the dialog: it is still there when the
   *  dialog has closed. */
  function StateAbove() {
    const instance = useDataTable<Row>({
      data,
      columns: [{ accessorKey: "name", header: "Name" }],
      getRowId: (row) => row.id,
    })
    keep(instance)
    return (
      <Around>
        <DataTable table={instance} />
      </Around>
    )
  }

  const pages = {
    "a dialog that closes on Escape": (
      <Around>
        <Table />
      </Around>
    ),
    "a dialog that stays open on Escape": (
      <Around keepsOpen>
        <Table />
      </Around>
    ),
    "a dialog that the table's state outlives": <StateAbove />,
  }
  type PageName = keyof typeof pages
  const names = Object.keys(pages) as PageName[]

  /** Full screen in the dialog, with the focus on a cell or, for a tooltip, on
   *  a button of the toolbar. */
  async function openIn(name: PageName, { tooltip }: { tooltip: boolean }) {
    changes = []
    render(pages[name])
    await settle()
    act(() => table.setIsFullscreen(true))
    await settle()
    if (tooltip) button("Exit full screen").focus()
    else cellOf("name-1").focus()
    // Not the tooltip of the button that the dialog put the focus on.
    await expect.poll(tooltips).toEqual(tooltip ? ["Exit full screen"] : [])
  }

  it.each(names)("leaves on Escape (%s)", async (name) => {
    await openIn(name, { tooltip: false })
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
    // The dialog does with the key as it does without the table.
    expect(changes).toEqual(
      name === "a dialog that stays open on Escape" ? [] : [false]
    )
  })

  it("closes a popup first, whose button does not say that it is open", async () => {
    changes = []
    render(
      <Around>
        <Table renderTopToolbarCustomActions={() => <Hint />} />
      </Around>
    )
    await settle()
    act(() => table.setIsFullscreen(true))
    await settle()
    button("Hint").focus()
    await press("{Enter}")
    expect(screen.queryByText("Hint body")).not.toBeNull()
    await expect.poll(tooltips).toEqual([])
    await press("{Escape}")
    await expect.poll(() => screen.queryByText("Hint body")).toBeNull()
    expect(isFullscreen()).toBe(true)
    expect(changes).toEqual([])
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
  })

  it.each(names)("leaves while a tooltip shows (%s)", async (name) => {
    await openIn(name, { tooltip: true })
    await press("{Escape}")
    expect(isFullscreen()).toBe(false)
    // The tooltip is what closes on the key, not the dialog.
    expect(changes).toEqual([])
    expect(screen.queryByText("People")).not.toBeNull()
  })

  /** The dialog with the table, and what else is in it. */
  const tableIn = (
    keepsOpen: boolean,
    more?: React.ReactNode,
    options?: Partial<UseDataTableOptions<Row>>
  ) => (
    <Around keepsOpen={keepsOpen}>
      {more}
      <Table {...options} />
    </Around>
  )

  /** Pages with a dialog, a menu or a list that is not open over the table's
   *  dialog: a part of the page or of the dialog, or what the dialog was
   *  opened from. */
  const bystanders: Record<string, (keepsOpen: boolean) => React.ReactNode> = {
    "a banner on the page": (keepsOpen) => (
      <>
        <Banner />
        {tableIn(keepsOpen)}
      </>
    ),
    "a hidden banner on the page": (keepsOpen) => (
      <>
        <Banner hidden />
        {tableIn(keepsOpen)}
      </>
    ),
    "a navigation list on the page": (keepsOpen) => (
      <>
        <ul role="menu">
          <li role="menuitem">Home</li>
        </ul>
        {tableIn(keepsOpen)}
      </>
    ),
    "a command list on the page": (keepsOpen) => (
      <>
        <Commands />
        {tableIn(keepsOpen)}
      </>
    ),
    "a command list next to the table": (keepsOpen) =>
      tableIn(keepsOpen, <Commands />),
    "another dialog under it": (keepsOpen) => (
      <Dialog open>
        <DialogContent>
          <DialogTitle>Team</DialogTitle>
          {tableIn(keepsOpen)}
        </DialogContent>
      </Dialog>
    ),
    "a sheet under it": (keepsOpen) => (
      <Sheet open>
        <SheetContent>
          <SheetTitle>Team</SheetTitle>
          {tableIn(keepsOpen)}
        </SheetContent>
      </Sheet>
    ),
    "a table in full screen under it": (keepsOpen) => (
      <PageTable>{tableIn(keepsOpen)}</PageTable>
    ),
  }

  describe.each([
    ["closes", false],
    ["stays open", true],
  ] as const)("that %s on Escape", (_, keepsOpen) => {
    /** Full screen in the dialog of a page. */
    async function openOn(page: React.ReactNode) {
      changes = []
      render(page)
      await settle()
      act(() => table.setIsFullscreen(true))
      await settle()
    }

    it.each(Object.keys(bystanders))(
      "leaves on Escape, with %s",
      async (name) => {
        await openOn(bystanders[name]!(keepsOpen))
        cellOf("name-1").focus()
        await expect.poll(tooltips).toEqual([])
        await press("{Escape}")
        expect(isFullscreen()).toBe(false)
        // The dialog does with the key as it does without the table.
        expect(changes).toEqual(keepsOpen ? [] : [false])
      }
    )

    it("leaves on Escape, with a command list in the table", async () => {
      await openOn(
        tableIn(keepsOpen, null, {
          renderTopToolbarCustomActions: () => <Commands />,
        })
      )
      // Not on a cell, which a small dialog scrolls to: the list stays in
      // view, on top of everything else.
      paper().focus()
      await expect.poll(tooltips).toEqual([])
      await press("{Escape}")
      expect(isFullscreen()).toBe(false)
      expect(changes).toEqual(keepsOpen ? [] : [false])
    })

    /** The first Escape closes what is open over the dialog and nothing
     *  else, the next one leaves. */
    async function closesFirst(text: string) {
      expect(screen.queryByText(text)).not.toBeNull()
      await expect.poll(tooltips).toEqual([])
      await press("{Escape}")
      await expect.poll(() => screen.queryByText(text)).toBeNull()
      expect(isFullscreen()).toBe(true)
      expect(changes).toEqual([])
      await press("{Escape}")
      expect(isFullscreen()).toBe(false)
      expect(changes).toEqual(keepsOpen ? [] : [false])
    }

    it.each<[string, string, React.ComponentProps<typeof PopoverContent>]>([
      [
        "a question",
        "Delete the rows?",
        {
          role: "alertdialog",
          "aria-label": "Delete",
          children: "Delete the rows?",
        },
      ],
      [
        "a list to pick from",
        "First command",
        { role: "presentation", children: <Commands /> },
      ],
    ])(
      "closes %s first, that is open beside its button",
      async (_, text, content) => {
        await openOn(
          tableIn(keepsOpen, null, {
            renderTopToolbarCustomActions: () => <Popup {...content} />,
          })
        )
        button("More").focus()
        await press("{Enter}")
        expect(active()).toBe(button("More"))
        await closesFirst(text)
      }
    )

    it("closes a popup first, that is longer than the window", async () => {
      await openOn(
        tableIn(keepsOpen, null, {
          renderTopToolbarCustomActions: () => (
            <Popup style={{ height: window.innerHeight * 3 }}>Long list</Popup>
          ),
        })
      )
      button("More").focus()
      await press("{Enter}")
      expect(active()).toBe(button("More"))
      await closesFirst("Long list")
    })

    it("closes a menu of the dialog first, that is open beside the table", async () => {
      changes = []
      render(tableIn(keepsOpen, <ViewMenu />))
      await settle()
      // Before full screen, which covers the button of the menu.
      button("View").focus()
      await press("{Enter}")
      act(() => table.setIsFullscreen(true))
      await settle()
      cellOf("name-1").focus()
      await closesFirst("Compact")
    })

    it("closes a panel first, that is open beside the table and is not modal", async () => {
      await openOn(
        tableIn(keepsOpen, null, {
          renderTopToolbarCustomActions: () => <Panel />,
        })
      )
      button("Details").focus()
      await press("{Enter}")
      expect(active()).toBe(button("Details"))
      await closesFirst("Row details")
    })

    /** Escape on a cell leaves, and the dialog does with the key as it does
     *  without the table. */
    async function leaves() {
      cellOf("name-1").focus()
      await expect.poll(tooltips).toEqual([])
      await press("{Escape}")
      expect(isFullscreen()).toBe(false)
      expect(changes).toEqual(keepsOpen ? [] : [false])
    }

    // The page shows beside a dialog that is not modal, and stays in use:
    // what is in view there is no more open over the dialog than before.
    it.each([
      "a banner on the page",
      "a navigation list on the page",
      "a command list on the page",
      "a table in full screen under it",
    ])(
      "leaves on Escape, with %s, when the dialog is not modal",
      async (name) => {
        await openOn(
          <Modal value={false}>{bystanders[name]!(keepsOpen)}</Modal>
        )
        await leaves()
      }
    )

    it("leaves on Escape, with a sheet under it, when neither is modal", async () => {
      const team = (more?: React.ReactNode) => (
        <Modal value={false}>
          <Sheet open modal={false}>
            <SheetContent side="left">
              <SheetTitle>Team</SheetTitle>
              {more}
            </SheetContent>
          </Sheet>
        </Modal>
      )
      changes = []
      // The dialog after the sheet: two that open together take the focus
      // from each other, and close on that.
      const { rerender } = render(team())
      await settle()
      rerender(team(tableIn(keepsOpen)))
      await settle()
      act(() => table.setIsFullscreen(true))
      await settle()
      await leaves()
      expect(screen.queryByText("Team")).not.toBeNull()
    })

    describe.each([
      ["modal", true],
      ["not modal", false],
    ] as const)("and is %s", (_, modal) => {
      /** Full screen in the dialog of a page, with `more` in the toolbar of
       *  the table. */
      const openWith = (more: React.ReactNode, page?: React.ReactNode) =>
        openOn(
          <Modal value={modal}>
            {page}
            {tableIn(keepsOpen, null, {
              renderTopToolbarCustomActions: () => more,
            })}
          </Modal>
        )

      /** Opens the popup of the toolbar, which leaves the focus on its
       *  button. */
      async function openPopup() {
        button("More").focus()
        await press("{Enter}")
        expect(active()).toBe(button("More"))
      }

      it("leaves on Escape, with a banner that is drawn over it", async () => {
        await openWith(null, <Banner over />)
        await leaves()
      })

      it("leaves on Escape, with a popup of the page that was open first", async () => {
        await openWith(null, <Pinned />)
        await leaves()
        // The key was the dialog's.
        expect(screen.queryByText("Still here")).not.toBeNull()
      })

      if (keepsOpen) {
        // A dialog that closes on Escape takes the menu along with it.
        it.each<[string, React.ComponentProps<typeof OwnMenu>]>([
          ["that does not say it is open", {}],
          ["that says it in its own way", { state: "visible" }],
          ["that is put in the dialog", { inDialog: true }],
        ])("closes a menu first, %s", async (_, props) => {
          await openWith(<OwnMenu {...props} />)
          await openPopup()
          await closesFirst("Own menu")
        })
        // The popups below take the key, whatever the dialog would do with it.
        return
      }

      it("closes a popup first, with a banner that is drawn over the dialog", async () => {
        await openWith(<Popup>More rows</Popup>, <Banner over />)
        await openPopup()
        await closesFirst("More rows")
      })

      it("closes a popup first, that a notice is drawn over", async () => {
        await openWith(<Popup>More rows</Popup>)
        await openPopup()
        const popup = screen.getByText("More rows")
        // Where it stays: a sheet slides in, and the popup moves along with
        // its button.
        await expect.poll(() => document.getAnimations().length).toBe(0)
        await expect
          .poll(() => {
            const { left, right } = popup.getBoundingClientRect()
            const at = button("More").getBoundingClientRect()
            return left <= at.right && right >= at.left
          })
          .toBe(true)
        drawOver(popup)
        await closesFirst("More rows")
      })

      it("closes a card first, that has no role", async () => {
        await openWith(<Popup role={undefined}>About the owner</Popup>)
        await openPopup()
        expect(screen.getByText("About the owner").hasAttribute("role")).toBe(
          false
        )
        await closesFirst("About the owner")
      })

      it("closes a popup first, that is drawn in the table", async () => {
        await openWith(<Popup inPlace>What the colours mean</Popup>)
        await openPopup()
        expect(
          paper().contains(screen.getByText("What the colours mean"))
        ).toBe(true)
        await closesFirst("What the colours mean")
      })
    })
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
