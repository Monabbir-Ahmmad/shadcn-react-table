/**
 * Whether a key press belongs to an input method (Japanese, Chinese, Korean…)
 * that is still composing: Enter then accepts a candidate and Escape drops
 * the composition, so neither is meant for the field. Safari ends the
 * composition just before that key press and only marks it with key code 229.
 */
export function isComposingKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229
}

/** What Base UI passes to `onOpenChange` next to the new value. Radix passes
 *  nothing. */
export interface OpenChangeDetails {
  reason?: string
  event?: Event
}

/**
 * The key press that opens or closes a popup, for its `onOpenChange`. Radix
 * does not hand it over, but it calls the handler of a controlled popup while
 * the browser is still delivering the key press.
 */
export function getOpenChangeKey(
  details?: OpenChangeDetails
): KeyboardEvent | undefined {
  const event = details?.event ?? window.event
  return event && "key" in event ? (event as KeyboardEvent) : undefined
}

/** Selects the elements a user types or picks a value in: fields, and the
 *  text boxes that editor libraries build from other elements. */
export const TEXT_ENTRY = [
  "input",
  "textarea",
  "select",
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
]

/**
 * Whether an element uses the keys itself, as fields do: the arrows move its
 * caret and Escape is its own. `isContentEditable` is also true inside an
 * editable element.
 */
export const isTextEntry = (el: HTMLElement): boolean =>
  el.isContentEditable || el.matches(TEXT_ENTRY.join(", "))
