import "@workspace/ui/globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { IconLibraryProvider } from "@/components/icon-library-provider"
import { htmlFontClassName, htmlFontStyle } from "@/lib/fonts"
import { SITE_HEADER_HEIGHT } from "@/lib/site"
import { DEFAULT_STYLE, styleClass } from "@/lib/site-styles"
import { buildStyleScript } from "@/lib/style-script"

// Applies the saved shadcn style before first paint (see lib/style-script).
const STYLE_SCRIPT = buildStyleScript(process.env.NEXT_PUBLIC_BASE_PATH ?? "")

/**
 * The site's root layout (home + docs). The style frames have their own,
 * minimal one in `app/(frame)`.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${htmlFontClassName} ${styleClass(DEFAULT_STYLE)}`}
      style={
        {
          ...htmlFontStyle,
          "--site-header-h": `${SITE_HEADER_HEIGHT}px`,
        } as React.CSSProperties
      }
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: STYLE_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          <IconLibraryProvider>{children}</IconLibraryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
