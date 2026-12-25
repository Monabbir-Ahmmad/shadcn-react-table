---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A caption drawn with `renderCaption` was not drawn again when the row selection changed, so a count of selected rows in it kept its old value. It now follows the state like the toolbar's render options: it is drawn again when the state changes, but not when only `editingCell`, `editingRowId` or `rowDraft` changes. It is also no longer drawn again each time a virtualized table scrolls. If your caption reads the rows in view from `rowVirtualizerInstanceRef`, keep them in your own state instead, set from `rowVirtualizerOptions.onChange`.
