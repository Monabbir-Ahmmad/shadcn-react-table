---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Inline `renderRowActions` and `renderRowActionMenuItems` callbacks no longer rebuild the row controls each time the parent renders, which closed an open menu, cleared what was typed in them and dropped the focus.
