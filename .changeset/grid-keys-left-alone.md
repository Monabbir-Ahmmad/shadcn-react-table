---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The grid keeps to its own keys. An arrow, Page Up or Page Down pressed with Alt, Ctrl or Cmd goes to the browser again, so Alt+Left goes back a page (Ctrl+Home and Ctrl+End still jump to the first and last cell). The keys pressed in a rich-text or other custom text editor in a cell (`contenteditable` or `role="textbox"`) move its caret instead of the focused cell, Tab goes on to the next field of the row, and Escape in it does not leave full screen.
