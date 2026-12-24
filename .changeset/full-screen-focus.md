---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Full screen now holds the keyboard as a modal dialog should. When it is opened from code or from a button outside the table, the focus moves into the table, and goes back when it closes. Tab stays inside when there is nothing below the rows, and Escape that cancels a drag, goes back from a cell control or closes a popup no longer leaves full screen as well. A dialog that is open over the table keeps its own keys.
