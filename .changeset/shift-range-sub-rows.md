---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Shift-clicking a range of collapsed tree parents or group rows now selects or clears the rows under them, as a plain click does. A range also skips rows that `enableMultiRowSelection: (row) => …` rules out.
