---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Ctrl+C (Cmd+C) on a cell also copies when the browser denies the clipboard, or does not offer it on a page served over http. It copied nothing there, and a denial was an unhandled error. Copying a click-to-copy cell in that case no longer loses the keyboard focus, and now works in full screen and in a dialog.
