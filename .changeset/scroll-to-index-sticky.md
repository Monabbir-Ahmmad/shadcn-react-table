---
"@monabbir/shadcn-react-table": patch
---

**Changed:** `scrollToIndex` on the row virtualizer shows the whole row. It left out the header, so a row scrolled to from above ended below the visible area, and rows could stop behind a sticky footer or pinned rows. This also works in a table that was hidden, such as one in an inactive tab. The table now fills in `scrollMargin`, `scrollPaddingStart` and `scrollPaddingEnd`; values you set in `rowVirtualizerOptions` still win. The `start` and `end` of the virtual items now count from the top of the scrolled content, header included.
