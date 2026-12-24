---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With `rowDragMode: "row"`, showing the selection banner no longer throws the table down the page before it glides into place, and neither does a group zone below the table with the bottom toolbar. They glide by the height of the strip.
