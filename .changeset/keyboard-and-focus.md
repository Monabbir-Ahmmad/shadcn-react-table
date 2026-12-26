---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Keyboard and focus:

- Full screen holds the focus like a dialog and gives it back when it closes. Escape that closes a popup or cancels a drag no longer leaves full screen as well.
- Closing the advanced filter, edit or create dialog gives the focus back to the button that opened it.
- Arrow keys pressed with Alt, Ctrl or Cmd go to the browser, and the keys in a rich-text editor in a cell move its caret.
- With Base UI components, or in a `<form>`, the grid is one Tab stop again and Enter toggles a row's checkbox.
- Ctrl+C on a cell also copies on a page served over http, or when the browser denies the clipboard.
- In `"pages"` pagination, the focus stays on a page button at the first and last page.
