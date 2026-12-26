# Part props (slotProps)

Every part of the table — the scroll surface, rows, cells, toolbars, the search box, edit fields and more — accepts extra props through the `slotProps` option. Use it to add classes, styles, `data-*` attributes, ARIA attributes or event handlers without copying the component.

```tsx
const table = useDataTable({
  data,
  columns,
  slotProps: {
    surface: { className: "max-h-[600px]" },
    bodyRow: ({ row }) => ({
      className: row.original.overdue ? "bg-destructive/10" : undefined,
    }),
    bodyCell: { className: "tabular-nums" },
    searchInput: { placeholder: "Search people…" },
  },
})
```

Each part takes either an object of props, or a function that receives the part's context (always including `table`) and returns props.

Example (`slot-props`):

```tsx
function SlotPropsExample() {
  const data = React.useMemo(() => baseUsers, [])
  const columns = useUserColumns()
  const table = useDataTable({
    data,
    columns,
    getRowId: (row) => row.id,
    initialState: { pagination: { pageSize: 10 } },
    slotProps: {
      // Dim inactive people and mark pending ones with a left border.
      bodyRow: ({ row }) => ({
        className:
          row.original.status === "inactive"
            ? "text-muted-foreground"
            : row.original.status === "pending"
              ? "border-l-2 border-l-amber-500"
              : undefined,
      }),
      headCell: { className: "text-[11px] uppercase tracking-wide" },
      surface: { className: "max-h-[480px]" },
    },
  })
  return <DataTable table={table} />
}
```

## How props combine

Your props are merged with the table's own, so you add to the built-in behavior rather than replacing it:

- `className` — combined with the table's classes (conflicting Tailwind classes resolve in your favor).
- `style` — merged; your keys win.
- Event handlers (`onClick`, `onKeyDown`, …) — both run, the table's first.
- `ref` — both refs receive the element.
- Anything else — yours replaces the table's.

## Functions that read the table state

A function for a part of the rows (`bodyRow`, `bodyCell`, `detailPanel`, `editField`, `selectCheckbox`, `skeleton`) runs when its row is drawn. Rows are drawn again when the data, the sorting, the filters, the page or the expanded rows change, so a function can read those from `table.getState()`.

To stay fast, rows are **not** drawn again for state they don't show themselves: whether the table is full screen, its density, whether the filter row, the search box or the advanced filter dialog is open, whether a row is being created, and which **other** rows are selected or being edited. If your function shows such state, keep that state in your own component and write the function inline, so that it uses the value. When the value changes your component renders again, and the new function redraws the rows:

```tsx
const [isFullscreen, setIsFullscreen] = useState(false)

const table = useDataTable({
  data,
  columns,
  state: { isFullscreen },
  onIsFullscreenChange: setIsFullscreen,
  slotProps: {
    // Written here, not kept in a constant.
    bodyRow: () => ({ className: isFullscreen ? "text-base" : undefined }),
  },
})
```

Without React Compiler you can also leave the state in the table: name it in `stateSelector`, and read it with `table.getState()` in an inline function. With React Compiler that does not redraw the rows: it sees that the function uses no value of your component, and keeps the first one.

Rows are not drawn again for loading, saving or the next page being fetched either. `isLoading`, `isSaving` and `isFetchingNextPage` are options that you pass, not table state, so `stateSelector` and `table.Subscribe` never see them. Your component already renders when you change one of them, so a function written inline follows it, if it uses your own value (`isSaving`, not `table.dataTable.isSaving`). With React Compiler, an inline function that takes the value from the `table` it is given (`({ table }) => …`), or hands that `table` to a component that does, is not made again when the value changes, as above, and the rows keep the old value. For such a function, and for one that is kept in a constant or `useMemo`, pass the value through the table's `meta` option (not a column's `meta`) and read it from `table.options.meta`. Rows are drawn again when a value in it changes, with React Compiler too:

```tsx
// Kept outside the component, so it is always the same function.
const slotProps: DataTableSlots<Person> = {
  bodyRow: ({ table }) => ({
    className: (table.options.meta as { isSaving: boolean }).isSaving
      ? "opacity-60"
      : undefined,
  }),
}

const table = useDataTable({
  data,
  columns,
  isSaving,
  meta: { isSaving },
  slotProps,
})
```

### In a cell, row actions or a detail panel

The same holds for what you draw in a row with `cell`, `renderRowActions` or `renderDetailPanel`: it is not drawn again for the state and the options above. `renderRowActions` and `renderDetailPanel` are options like `slotProps`, so both ways above work for them too. A `cell` lives in `columns`, which must stay the same array, so it cannot be written inline: pass it `isLoading`, `isSaving` or `isFetchingNextPage` through `meta`. All three can draw table state inside `table.Subscribe`, which draws only its own part again and needs no `stateSelector`. The `table` that a `cell` is given is typed without `Subscribe`, so take the instance from `useDataTableInstance()` in a component of your own:

```tsx
function FullscreenHint() {
  const table = useDataTableInstance<Person>()
  return (
    <table.Subscribe selector={(state) => state.isFullscreen}>
      {(isFullscreen) => (isFullscreen ? <kbd>Esc</kbd> : null)}
    </table.Subscribe>
  )
}

const columns: DataTableColumnDef<Person>[] = [
  {
    accessorKey: "name",
    header: "Name",
    cell: ({ renderedCellValue }) => (
      <>
        {renderedCellValue} <FullscreenHint />
      </>
    ),
  },
]
```

## Column-level parts

A column can target its own cells through `meta.slotProps`. It supports `headCell`, `filterCell`, `bodyCell`, `footerCell` and `editField`, and is applied after the table-level props:

```tsx
const columns: DataTableColumnDef<Person>[] = [
  {
    accessorKey: "salary",
    header: "Salary",
    meta: {
      slotProps: {
        bodyCell: ({ row }) => ({
          className:
            row.original.salary > 100_000 ? "font-semibold" : undefined,
        }),
        editField: { inputMode: "numeric", min: 0 },
      },
    },
  },
]
```

## Parts

| Part | Type | Default | Description |
| --- | --- | --- | --- |
| `root` | `<div> props · { table }` |  | The outer wrapper (`<DataTable>`'s own props also land here). |
| `surface` | `<div> props · { table }` |  | The scroll container around the table. Bound its height here. |
| `table` | `<table> props · { table }` |  | The `<table>` element. |
| `head` | `<thead> props · { table }` |  | `<thead>`. |
| `headRow` | `<tr> props · { headerGroup, table }` |  | Each header row. |
| `headCell` | `<th> props · { header, column, table }` |  | Each header cell. |
| `filterCell` | `<th> props · { header, column, table }` |  | Each cell of the column filter row. |
| `body` | `<tbody> props · { table }` |  | `<tbody>`. |
| `bodyRow` | `<tr> props · { row, rowIndex, table }` |  | Each body row. |
| `bodyCell` | `<td> props · { cell, row, column, table }` |  | Each body cell. |
| `detailPanel` | `<td> props · { row, table }` |  | The cell holding an expanded row's detail panel. |
| `footer` | `<tfoot> props · { table }` |  | `<tfoot>`. |
| `footerRow` | `<tr> props · { footerGroup, table }` |  | Each footer row. |
| `footerCell` | `<td> props · { header, column, table }` |  | Each footer cell. |
| `topToolbar` | `<div> props · { table }` |  | The toolbar above the table. |
| `bottomToolbar` | `<div> props · { table }` |  | The toolbar below the table. |
| `pagination` | `<div> props · { table }` |  | The pagination controls. |
| `alertBanner` | `<div> props · { table }` |  | The selection banner. |
| `searchInput` | `<input> props · { table }` |  | The global search input. |
| `editField` | `<input> props · { column, row?, table }` |  | Each inline / dialog edit field (the input, or the select's trigger). |
| `editDialog` | `<div> props · { row?, isCreating, table }` |  | The edit / create dialog's content. |
| `skeleton` | `<div> props · { column, rowIndex, table }` |  | Each loading skeleton (bar or square) in a body cell. |
| `selectCheckbox` | `<button> props · { row?, table }` |  | Each row selection checkbox (and the select-all one, without `row`). |

> **The root:** `<DataTable />`'s own props also land on the root, after `slotProps.root` — so `<DataTable table={table} className="…" />` works too.

## Related

- [Theming](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/theming): The data table is style-agnostic.
- [Sticky header & footer](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/sticky): The header row (enableStickyHeader, default true) sticks to the top of the scroll surface.
- [DataTable props](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/api/data-table-props): <DataTable /> is mostly driven by the instance from useDataTable.
