# Tree data

For hierarchical data, provide TanStack Table's `getSubRows` to tell the table where each row's children live. Expansion turns on automatically.

Example (`tree`):

```tsx
function TreeExample() {
  const data = React.useMemo(() => orgData, [])
  const columns = React.useMemo(() => orgColumns, [])
  const table = useDataTable({
    data,
    columns,
    getRowId: (row) => row.id,
    getSubRows: (row) => row.subRows,
    enablePagination: false,
    initialState: { expanded: true },
  })
  return <DataTable table={table} />
}
```

## Usage

Return the children array from each row. Set `initialState.expanded: true` to start fully expanded, and usually disable pagination so the tree isn't split across pages.

```tsx
const table = useDataTable({
  data,
  columns,
  getRowId: (row) => row.id,
  getSubRows: (row) => row.subRows,
  enablePagination: false,
  initialState: {
    expanded: true,
  },
})

return <DataTable table={table} />
```

> **Indentation:** Use `row.depth` inside a cell renderer to indent child rows so the hierarchy reads clearly.

## Chevron inside the first column

By default a tree has an expand column. Set `positionExpandColumn: "inline"` to put each row's chevron inside the first data column instead, after the indentation, with the expand-all button before the column's title. A row with no children leaves the chevron's place empty, so the names line up. A table with a detail panel keeps its expand column. The first data column is the first one that is visible in the column order, so it can change with a column order, the visibility or the grouping; the expand-all button and the room it needs move with it. A pinned column is drawn first, but the tree stays in the column that is first in the order.

Set `enableTreeGuides: true` to draw a vertical guide line for each level of depth. It works with or without the inline chevron.

```tsx
const table = useDataTable({
  data,
  columns,
  getRowId: (row) => row.id,
  getSubRows: (row) => row.subRows,
  positionExpandColumn: "inline",
  enableTreeGuides: true,
  enablePagination: false,
})
```

`getRowCanExpand` decides which rows show a chevron. A row draws again only when its own answer changes, so an inline function is fine.

With the chevron inside the first column and keyboard navigation on, the Right arrow on a tree cell opens a closed row and the Left arrow closes an open one, like a WAI-ARIA tree grid, except that Left on a closed row or a leaf moves to the previous cell, not to the parent row. The keys swap in right-to-left tables. In every other case the arrows move between cells. The chevron holds `aria-expanded`, in every mode. Enter or F2 on a cell that has one other control presses that control, except a field or a control that acts on a key (a menu button, a drag handle), which gets the focus instead; with several controls the focus moves to the first. They toggle the row only when the chevron is the cell's only control.

## From a flat list

APIs often return trees as a flat list with parent ids. Build `subRows` once with `useMemo` and pass `getSubRows` as usual.

Example (`tree-from-flat`):

```tsx
function TreeFromFlatExample() {
  // Build `subRows` from `parentId` once.
  const data = React.useMemo(() => {
    const byId = new Map<string, FlatNode>(
      FLAT_ORG.map((node) => [node.id, { ...node }])
    )
    const roots: FlatNode[] = []
    for (const node of byId.values()) {
      const parent = node.parentId ? byId.get(node.parentId) : undefined
      if (parent) (parent.subRows ??= []).push(node)
      else roots.push(node)
    }
    return roots
  }, [])
  const table = useDataTable<FlatNode>({
    data,
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "title", header: "Title" },
    ],
    getRowId: (row) => row.id,
    getSubRows: (row) => row.subRows,
    enablePagination: false,
    initialState: { expanded: true },
  })
  return <DataTable table={table} />
}
```

## Loading children on expand

Let rows expand before their children exist with TanStack's `getRowCanExpand`, and load the children when the row expands (control `expanded` and watch it in `onExpandedChange`).

Example (`lazy-sub-rows`):

```tsx
function LazySubRowsExample() {
  const [data, setData] = React.useState(ROOT_FOLDERS)
  const [expanded, setExpanded] = React.useState<ExpandedState>({})
  const loading = React.useRef(new Set<string>())

  const table = useDataTable<Folder>({
    data,
    columns: [{ accessorKey: "name", header: "Folder" }],
    getRowId: (row) => row.id,
    getSubRows: (row) => row.subRows,
    // Rows can expand before their children are loaded.
    getRowCanExpand: (row) => row.original.hasChildren,
    enablePagination: false,
    state: { expanded },
    onExpandedChange: (updater) => {
      const next = typeof updater === "function" ? updater(expanded) : updater
      setExpanded(next)
      // Load the children of each newly expanded row that has none yet.
      for (const id of Object.keys(next === true ? {} : next)) {
        const row = table.getRow(id)
        if (row.original.subRows || loading.current.has(id)) continue
        loading.current.add(id)
        void delay(500).then(() => {
          setData((prev) =>
            withChildren(
              prev,
              id,
              [1, 2, 3].map((n) => ({
                id: `${id}-${n}`,
                name: `${row.original.name} ${n}`,
                hasChildren: id.split("-").length < 2,
              }))
            )
          )
        })
      }
    },
  })
  return <DataTable table={table} />
}
```

## Editing tree rows

Editing works at any depth: `onEditingRowSave` gets the row, and you update the matching node in your nested data.

Example (`editing-tree`):

```tsx
function EditingTreeExample() {
  const [data, setData] = React.useState(orgData)
  const table = useDataTable<OrgNode>({
    data,
    columns: [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "title", header: "Title" },
      {
        accessorKey: "headcount",
        header: "Headcount",
        meta: { editVariant: "number", align: "right" },
      },
    ],
    getRowId: (row) => row.id,
    getSubRows: (row) => row.subRows,
    enablePagination: false,
    enableEditing: true,
    editDisplayMode: "row",
    initialState: { expanded: true },
    onEditingRowSave: ({ row, values, exit }) => {
      setData((prev) => updateNode(prev, row.id, values as Partial<OrgNode>))
      exit()
    },
  })
  return <DataTable table={table} />
}
```

## Expand-all toggle

The header of the expand column toggles every row; with the chevron inside the first column, the button sits in that column's header. Hide it with `enableExpandAll: false`.

## Related

- [Detail panel](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/detail-panel): Provide renderDetailPanel to render an expandable panel beneath each row.
- [Grouping & aggregation](https://monabbir-ahmmad.github.io/shadcn-react-table/docs/guides/grouping): Set enableGrouping: true to let users group rows by a column.
