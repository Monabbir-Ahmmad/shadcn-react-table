---
"@monabbir/shadcn-react-table": minor
---

**Fixed:** Screen readers no longer hear internal ids while something is dragged. A drop zone is named by its id, or by the new optional second argument of `useDataTableDropZone(id, label)`; a row of another table by its position there; another table by its `aria-label`, caption or `title`; and the selection, expand and other built-in columns by what they do.
