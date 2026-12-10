// Width of one tree level, in rem: the plain indentation, or the chevron slot
// and its gap when the chevron is inline, so a child's chevron sits under the
// icon of its parent.
export const PLAIN_LEVEL_WIDTH_REM = 1
export const INLINE_LEVEL_WIDTH_REM = 2

/** The space before the content of a tree cell, in rem: the indentation of
 *  the row's depth, and the chevron slot when the chevron is inline. The
 *  column autosize reads it; the tree cell lays out the same space. */
export function getTreeCellInsetRem(depth: number, isExpanderInline: boolean) {
  return isExpanderInline
    ? (depth + 1) * INLINE_LEVEL_WIDTH_REM
    : depth * PLAIN_LEVEL_WIDTH_REM
}
