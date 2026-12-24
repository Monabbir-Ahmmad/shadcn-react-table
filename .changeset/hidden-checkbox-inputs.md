---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With row selection on Base UI components, or with the table inside a `<form>`, every row checkbox and row button was a Tab stop and Enter on a checkbox cell did not toggle it. The grid is one Tab stop again, and Enter toggles the checkbox. The Save and Cancel buttons of a row being edited can be reached with Tab.
