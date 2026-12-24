---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With column resizing, or in the grid layouts, the columns inside a header group are drawn at their own sizes. The group's width was split equally between them, so resizing one of them moved the others too. They also get a default size that fits their header and a narrowest width that keeps the header's controls in view, like any other column.
