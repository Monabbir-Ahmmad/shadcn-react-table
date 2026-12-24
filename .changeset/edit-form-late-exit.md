---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** The `exit()` of a row save closes only the form it was made for. Called after the user had cancelled and opened another one, it closed that form and threw its changes away. Save is also off while `isSaving` is true, so a double click no longer saves twice. The button keeps the focus meanwhile, to save again or cancel when the save fails, and Escape on it cancels an inline row edit too.
