---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** A number editor keeps what you type: `1.05` was saved as `15`, and `-0.5` lost its minus sign, because the text was rewritten while it was typed.
