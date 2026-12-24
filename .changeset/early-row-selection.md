---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A row shows a selection that was made very early: in a layout effect of your component, by a cell when it mounts, or while the table was hidden with `<Activity>`. The checkbox and the tint stayed off until something else redrew the row.
