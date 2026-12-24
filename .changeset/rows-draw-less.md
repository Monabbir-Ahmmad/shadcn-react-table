---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Large tables do less work. Opening the filter row, the search box or full screen, loading, saving, fetching the next page, and new inline toolbar, pager, `onLoadMore` or row save functions no longer redraw the body rows, and expanding a row redraws only that row and the rows it moves (every row in a table with pinned rows). A table without virtualization renders nothing when it is scrolled, and open detail panels in a virtualized table are not drawn again while the rows scroll; they do follow the selection of their row now. The `"select-top"` and `"select-bottom"` pinning modes stay fast with thousands of selected rows. A custom cell that shows such a value itself, such as whether the table is full screen or saving, should read the state with `table.Subscribe`, or get the value through the `meta` option.
