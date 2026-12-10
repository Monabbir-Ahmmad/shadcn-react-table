# Row ordering

Set `enableRowOrdering: true` to add a drag-handle column for drag-and-drop row reordering.

You own the data: the table reports the move via `onRowOrderChange: (activeRowId, overRowId) => void`, and it is up to you to reorder your array. Provide `getRowId` so the ids passed to the callback are stable, and typically set `enablePagination: false` so dragging spans the full list.

Example (`row-ordering`):

```tsx
function RowOrderingExample() {
  const [data, setData] = React.useState(() => makeUsers(12))
  const columns = useUserColumns()
  const table = useDataTable({
    data,
    columns,
    getRowId: (row) => row.id,
    enableRowOrdering: true,
    enablePagination: false,
    onRowOrderChange: (activeId, overId) =>
      setData((prev) => {
        const from = prev.findIndex((r) => r.id === activeId)
        const to = prev.findIndex((r) => r.id === overId)
        if (from === -1 || to === -1) return prev
        const next = [...prev]
        const [moved] = next.splice(from, 1)
        if (moved) next.splice(to, 0, moved)
        return next
      }),
  })
  return <DataTable table={table} />
}
```

```tsx
const [data, setData] = useState(initialData)

const table = useDataTable({
  data,
  columns,
  getRowId: (row) => row.id,
  enableRowOrdering: true,
  enablePagination: false,
  onRowOrderChange: (activeRowId, overRowId) => {
    setData((prev) => {
      const next = [...prev]
      const from = next.findIndex((row) => row.id === activeRowId)
      const to = next.findIndex((row) => row.id === overRowId)
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  },
})

return <DataTable table={table} />
```

## Choosing which rows can be dragged

`enableRowOrdering` also takes a function, like TanStack's `enableRowSelection`. A row it refuses has no handle and cannot be dragged, but other rows can still be dropped on it. The function also decides which rows `enableRowDragging` can drag out. Pass a stable function: a new one on every render draws every row again.

```tsx
enableRowOrdering: (row) => !row.original.locked,
```

## Dragging from the row

With `rowDragMode: "row"` there is no handle column: the row itself is dragged. The other rows stay in place and a preview follows the pointer. The mode also applies to `enableRowDragging`.

- **Mouse:** press on the row and drag. The row shows a grab cursor, also when it is clickable. A press on a button, link or field of the row keeps its own behavior.
- **Touch (experimental):** press and hold the row, then drag. This is tested with synthetic touch events only, not yet on real devices, where a long press can also start a text selection.
- **Keyboard:** Space on a cell picks the row up (Shift+Space and Ctrl+Space do not), but only when `enableKeyboardNavigation` is on. Without it, a table in row mode has no keyboard way to move a row. A screen reader hears the instructions on the cells of each draggable row.

Known limits:

- Do not change `rowDragMode` while a row is being dragged. The drag goes on, but the arrow keys then also move the grid focus.

The mouse also cannot select text in a row, because a press there starts a drag. Mark the content that must stay selectable with `data-no-row-drag`:

```tsx
{
  accessorKey: "notes",
  header: "Notes",
  cell: ({ getValue }) => (
    <span data-no-row-drag>{getValue<string>()}</span>
  ),
}
```

In this mode the row is dropped _onto_ another row, not moved to its place, so `onRowOrderChange` tells you which row it landed on (for example, to put it under that row).

`canDropRow` can refuse a target: the row under the pointer is highlighted only when it may take the drop. A refused drop does not call `onRowOrderChange`: it calls `onRowDropRefused(activeRowId, overRowId)`, where you can say why nothing moved (a toast, for instance). A screen reader hears that the row cannot be dropped there, then that the drag was cancelled. Both rows are as they are in your data, whatever the sorting and the filters. The function runs while a row is dragged (at least when the row under the pointer changes, to draw its highlight), for the screen reader and when the row is dropped, so keep it quick and free of side effects. Its answer must not change during a drag: the highlight is not drawn again until the pointer moves onto another row. It does not apply to a drop on another table or on a drop zone, and without `enableRowOrdering` every drop on a row of the same table is refused.

```tsx
const table = useDataTable({
  data,
  columns,
  getRowId: (row) => row.id,
  enableRowOrdering: true,
  rowDragMode: "row",
  canDropRow: (row, target) => target.original.kind === "folder",
  onRowOrderChange: (activeRowId, overRowId) => {
    // Move the row under `overRowId`.
  },
  onRowDropRefused: () => {
    toast("A row can only be dropped on a folder.")
  },
})
```

## With virtualization

Row ordering works with `enableRowVirtualization`. Drag a row toward the top or bottom edge of the table and it scrolls; the dragged row stays rendered while it moves past the rendered window, so you can drop it anywhere in a long list.

Example (`row-ordering-virtualized`):

```tsx
function VirtualizedRowOrderingExample() {
  const [data, setData] = React.useState(() => makeUsers(1000))
  const columns = useUserColumns()
  const table = useDataTable({
    data,
    columns,
    getRowId: (row) => row.id,
    enableRowOrdering: true,
    enableRowVirtualization: true,
    enablePagination: false,
    onRowOrderChange: (activeId, overId) =>
      setData((prev) => {
        const from = prev.findIndex((r) => r.id === activeId)
        const to = prev.findIndex((r) => r.id === overId)
        if (from === -1 || to === -1) return prev
        const next = [...prev]
        const [moved] = next.splice(from, 1)
        if (moved) next.splice(to, 0, moved)
        return next
      }),
  })
  return <DataTable table={table} />
}
```

```tsx
const table = useDataTable({
  data,
  columns,
  getRowId: (row) => row.id,
  enableRowOrdering: true,
  enableRowVirtualization: true,
  enablePagination: false,
  onRowOrderChange, // as above
})
```

> **Custom range extractor:** A `rangeExtractor` passed in `rowVirtualizerOptions` still picks the rendered rows; the table adds the dragged row to its result.

## Related

- [useDataTable options](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/api/use-data-table): useDataTable(options) accepts everything TanStack's TableOptions accepts (controlled state, on*Change, manual* flags, getRowId, getSubRows, initialState, …; column pinning in state/initialState keeps the left/right shape) plus the data-table options below.
- [Table instance](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/api/table-instance): useDataTable returns the standard TanStack table instance with three additions: the table's UI state in table.getState() (density, editing, filter modes…), methods to change it on table itself, and the resolved options and DOM refs on table.dataTable.
- [Row selection](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/row-selection): Set enableRowSelection: true to add a leading checkbox column.
