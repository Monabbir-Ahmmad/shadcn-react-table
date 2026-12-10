export function declaredVars(css: string): Set<string>
export function undefinedVars(
  css: string,
  defined: Set<string>,
  allowed?: string[]
): string[]
