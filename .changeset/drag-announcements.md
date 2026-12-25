---
"@monabbir/shadcn-react-table": minor
---

**Fixed:** Screen readers no longer hear internal ids while something is dragged. A drop zone is named by its id, or by the new optional second argument of `useDataTableDropZone(id, label)`; a row of another table by its position there; another table by its `aria-label`, caption or `title`, or else by the labels of the columns it shows (`meta.label` or a string `header`), or by their ids when none of them has a label; and the selection, expand and other built-in columns by what they do.
