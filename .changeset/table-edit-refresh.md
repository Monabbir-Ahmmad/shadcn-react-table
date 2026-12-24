---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** With `editDisplayMode: "table"`, a cell shows new data after a refresh or a save. It kept the value it was first drawn with, and leaving the field saved that old value over the newer one. Text being typed is kept when the data changes under it.
