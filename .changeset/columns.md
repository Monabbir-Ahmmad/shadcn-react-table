---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Column groups, widths and pinned columns:

- Columns pinned to the same side no longer overlap when their content is wider than their `size`.
- The columns in a header group keep their own sizes, and a group no longer widens a narrow column under it.
- The resize handle of a group works from the keyboard, and leaves alone hidden columns and those with `enableResizing: false`. A click or a right-click on a resize handle no longer changes a size.
- Fitted columns are as wide as their values need, their footer included. `defaultColumn.minSize` counts.
- The footer shows when only a column group has one, and leaves no empty row when its column is hidden.
- A `rangeExtractor` in `columnVirtualizerOptions` keeps the pinned columns, and pinned rows make room for a sticky header or footer that shows up later.
