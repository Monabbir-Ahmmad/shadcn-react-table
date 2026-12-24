---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A `"select"` cell editor in cell mode can be left without saving: with Escape (the first closes an open list), by picking the current value again, or by closing the list, clicking or tabbing away. It stayed open until another value was saved.
