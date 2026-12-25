---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** Closing the advanced filter dialog, or the dialog that edits or creates a row, gives the focus back to the button that opened it, or to the button of the menu it was opened from. It was left nowhere, so a keyboard user started again at the top of the page. A focus that your app moves somewhere else as the dialog closes stays there.
