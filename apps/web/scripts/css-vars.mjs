// Custom-property checks for the compiled style sheets (build-styles.mjs).

/** Every custom property `css` declares, as `--name`. */
export function declaredVars(css) {
  return new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
}

/**
 * The custom properties `css` reads with a bare `var(--x)`, no fallback,
 * that neither it nor `defined` declares, sorted. Such a declaration is
 * invalid when computed, so the property silently resets (a border radius
 * becomes 0). `allowed` names are skipped.
 */
export function undefinedVars(css, defined, allowed = []) {
  const own = declaredVars(css)
  const read = new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]))
  return [...read]
    .filter((name) => !own.has(name) && !defined.has(name))
    .filter((name) => !allowed.includes(name))
    .sort()
}
