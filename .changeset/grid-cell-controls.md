---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With keyboard navigation on, the row actions menu and the row drag handle could not be used from the keyboard, and only the first control of a cell could be reached. Enter or F2 on a cell that holds a menu button, a drag handle or several controls now moves focus onto the first control, where its own keys work (Enter opens the menu, Space picks the row up). Tab and Shift + Tab move between the controls of the cell, and Escape goes back to the cell. A cell with a single plain control (a checkbox, a link, an edit button) is still activated straight from the cell. Enter no longer presses the first of several buttons, such as a Delete button. A key that a control handles itself, and the arrow keys of a row being dragged, no longer move the grid.
