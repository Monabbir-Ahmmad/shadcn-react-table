import {
  DEFAULT_STYLE,
  isStyleName,
  STYLES,
  styleSheetHref,
} from "@/lib/site-styles"
import { StyleFrameClient } from "@/components/home/customize/style-frame-client"

export const dynamicParams = false

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ""

export function generateStaticParams() {
  return STYLES.map((s) => ({ style: s.name }))
}

export const metadata = { robots: { index: false } }

export default async function StyleFramePage({
  params,
}: {
  params: Promise<{ style: string }>
}) {
  const { style } = await params
  if (!isStyleName(style)) return null
  return (
    <>
      {/* The default style is bundled; any other style links its sheet. React hoists the
          link into <head>, where it blocks paint until it has loaded. */}
      {style !== DEFAULT_STYLE && (
        <link
          rel="stylesheet"
          href={styleSheetHref(style, BASE_PATH)}
          precedence="default"
        />
      )}
      <StyleFrameClient style={style} />
    </>
  )
}
