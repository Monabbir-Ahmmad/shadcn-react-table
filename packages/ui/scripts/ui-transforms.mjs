// Pure transforms behind `pnpm --filter @workspace/ui ui:add` and `ui:check`.
// They fit shadcn's radix-base registry source (apps/v4/registry/bases/radix)
// to this package: the `cn-*` hook classes stay, so the docs site can switch
// styles; imports point at @workspace/ui; icon placeholders become lucide.

const UI_PREFIX = "@/registry/bases/radix/ui/"
const PLACEHOLDER = "@/app/(create)/components/icon-placeholder"

// Hook classes with no style of their own: never a finding.
export const MARKERS = new Set([
  "cn-menu-target",
  "cn-menu-translucent",
  "cn-logical-sides",
  "cn-rtl-flip",
  "cn-font-heading",
])

const HOOK_CLASS = /(?<![\w-])cn-[a-z0-9]+(?:-[a-z0-9]+)*/g
const RULE = /\.(cn-[a-z0-9]+(?:-[a-z0-9]+)*)/g

/** Every module specifier a file imports or re-exports from. */
function specifiers(text) {
  const found = new Set()
  for (const match of text.matchAll(
    /(?:^|\n)\s*(?:import|export)\s[\w\s{},*$]*?\sfrom\s+["']([^"']+)["']|(?:^|\n)\s*import\s+["']([^"']+)["']/g
  )) {
    found.add(match[1] ?? match[2])
  }
  return [...found]
}

/** Reads the attributes of one `<IconPlaceholder …/>` tag body. */
function parseAttributes(body, file) {
  const fail = () => {
    throw new Error(`${file}: cannot read an IconPlaceholder`)
  }
  const attributes = []
  let i = 0
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i++
    if (i >= body.length) break
    if (body[i] === "{") {
      const start = i
      let depth = 0
      for (; i < body.length; i++) {
        if (body[i] === "{") depth++
        else if (body[i] === "}" && --depth === 0) break
      }
      i++
      const raw = body.slice(start, i)
      if (!/^\{\s*\.\.\./.test(raw)) fail()
      attributes.push({ name: null, raw })
      continue
    }
    const name = /^[A-Za-z_][\w:-]*/.exec(body.slice(i))?.[0]
    if (!name) fail()
    i += name.length
    if (body[i] !== "=") {
      attributes.push({ name, raw: name })
      continue
    }
    i++
    const start = i
    if (body[i] === '"' || body[i] === "'") {
      const quote = body[i]
      i = body.indexOf(quote, i + 1) + 1
      if (i === 0) fail()
    } else if (body[i] === "{") {
      let depth = 0
      for (; i < body.length; i++) {
        if (body[i] === "{") depth++
        else if (body[i] === "}" && --depth === 0) break
      }
      i++
    } else {
      fail()
    }
    const value = body.slice(start, i)
    attributes.push({ name, raw: `${name}=${value}`, value })
  }
  return attributes
}

const LIBRARY_KEYS = new Set([
  "lucide",
  "tabler",
  "hugeicons",
  "phosphor",
  "remixicon",
])

/** Replaces each placeholder with its lucide icon, keeping other props. */
function replacePlaceholders(text, file) {
  const icons = new Set()
  let out = ""
  let at = 0
  for (;;) {
    const start = text.indexOf("<IconPlaceholder", at)
    if (start === -1) break
    // The tag ends at the first `/>` outside braces and quotes.
    let i = start + "<IconPlaceholder".length
    let depth = 0
    let quote = null
    for (; i < text.length; i++) {
      const c = text[i]
      if (quote) {
        if (c === quote) quote = null
      } else if (c === '"' || c === "'") quote = c
      else if (c === "{") depth++
      else if (c === "}") depth--
      else if (depth === 0 && c === "/" && text[i + 1] === ">") break
      else if (depth === 0 && c === ">") {
        throw new Error(`${file}: an IconPlaceholder with children`)
      }
    }
    const attributes = parseAttributes(
      text.slice(start + "<IconPlaceholder".length, i),
      file
    )
    let lucide = null
    const rest = []
    for (const attribute of attributes) {
      if (attribute.name === "lucide") lucide = attribute.value.slice(1, -1)
      else if (!LIBRARY_KEYS.has(attribute.name)) rest.push(attribute.raw)
    }
    if (!lucide) throw new Error(`${file}: an IconPlaceholder lacks "lucide"`)
    icons.add(lucide)
    out += text.slice(at, start) + `<${[lucide, ...rest].join(" ")} />`
    at = i + 2
  }
  return { text: out + text.slice(at), icons }
}

/**
 * Fits one registry component to this package. Returns the new text, the
 * registry components it imports and the lucide icons it uses.
 */
export function fitComponent(text, file) {
  const components = new Set()
  for (const specifier of specifiers(text)) {
    if (specifier.startsWith(UI_PREFIX)) {
      components.add(specifier.slice(UI_PREFIX.length))
    } else if (specifier !== PLACEHOLDER && specifier.startsWith("@/")) {
      throw new Error(`${file}: unknown import "${specifier}"`)
    }
  }
  let out = text
    .replaceAll(`"${UI_PREFIX}`, '"@workspace/ui/components/')
    .replace(/from\s+(["'])cn\1/g, 'from "@workspace/ui/lib/utils"')
  const replaced = replacePlaceholders(out, file)
  out = replaced.text
  const icons = [...replaced.icons].sort()
  const placeholderImport =
    /import\s*\{\s*IconPlaceholder\s*\}\s*from\s*["']@\/app\/\(create\)\/components\/icon-placeholder["']\n?/
  if (placeholderImport.test(out)) {
    const line = icons.length
      ? `import { ${icons.join(", ")} } from "lucide-react"\n`
      : ""
    out = out.replace(placeholderImport, line)
  } else if (icons.length) {
    throw new Error(`${file}: IconPlaceholder used without its import`)
  }
  if (out.includes("IconPlaceholder") || out.includes("@/registry")) {
    throw new Error(`${file}: an IconPlaceholder or @/registry text is left`)
  }
  return { text: out, components: [...components].sort(), icons }
}

/** The hook classes a component carries: sorted, unique, no markers. */
export function hookClasses(text) {
  const found = new Set(text.match(HOOK_CLASS) ?? [])
  return [...found].filter((name) => !MARKERS.has(name)).sort()
}

/** Every `.cn-*` rule a style sheet defines. */
export function sheetRules(css) {
  return new Set([...css.matchAll(RULE)].map((match) => match[1]))
}
