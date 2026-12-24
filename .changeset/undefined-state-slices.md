---
"@monabbir/shadcn-react-table": patch
---

**Fixed:** An `undefined` value in `state` or `initialState` now means "not given", so the table keeps that part of its state itself. `initialState: { columnPinning: undefined }` crashed, and `state: { density: undefined }` or `state: { columnPinning: undefined }` froze it. A slice that you controlled and then set to `undefined` still goes back to its initial value. In the same way, an `undefined` handler such as `onSortingChange` no longer switches sorting off.
