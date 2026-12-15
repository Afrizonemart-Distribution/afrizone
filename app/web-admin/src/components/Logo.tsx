import { useId } from 'react'
import './Logo.css'

/**
 * AZM Part Time logo, per the Part Time brand book v0.1.
 *
 * Symbol "The Shift": a disc cut into three strips 1/φ wide with gaps of
 * 1/(2φ⁴); the middle strip is lifted by φ⁻². Colours follow the ground
 * (book §10): on light grounds Field Green dial strips and an Amber Deep
 * shift; on Shift Navy Loom Green and AZM Amber. Under 40px the micro symbol
 * (gap φ⁻⁴) is used (§07).
 *
 * The wordmark is the drawn artwork, never typed (§06): public/brand/
 * wordmark-mask.png is the master lockup's wordmark as an alpha mask, painted
 * in the ground's ink with CSS mask-image. Same artwork as app/mobile and the
 * landing page.
 *
 * The admin console otherwise follows the AZM CRM console design (CLAUDE.md);
 * only the product's own logo and favicon come from the Part Time book.
 */

type Ground = 'light' | 'dark'

const COLOURS: Record<Ground, { dial: string; shift: string }> = {
  light: { dial: '#0B7A47', shift: '#A35F00' },
  dark: { dial: '#2FC27A', shift: '#FBAC34' },
}

/** The symbol. `size` is its height in px. */
export function LogoMark({ size = 32, ground = 'light' }: { size?: number; ground?: Ground }) {
  const id = useId().replace(/:/g, '')
  const micro = size < 40
  const strip = micro ? 56.94 : 61.8
  const cut = micro ? 43.06 : 38.2
  const { dial, shift } = COLOURS[ground]
  return (
    <svg
      className="az-mark"
      width={Math.round((size * 200) / 238.2)}
      height={size}
      viewBox="-100 -138.2 200 238.2"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={`d${id}`}>
          <circle r="100" />
        </clipPath>
        <clipPath id={`u${id}`}>
          <circle cy="-38.2" r="100" />
        </clipPath>
      </defs>
      <g clipPath={`url(#d${id})`}>
        <rect x="-100" y="-100" width={100 - cut} height="200" fill={dial} />
        <rect x={cut} y="-100" width={100 - cut} height="200" fill={dial} />
      </g>
      <g clipPath={`url(#u${id})`}>
        <rect x={-strip / 2} y="-138.2" width={strip} height="200" fill={shift} />
      </g>
    </svg>
  )
}

/**
 * Horizontal lockup (book §08): the symbol is the wordmark's height plus 1.5%,
 * and the gap between them is the symbol's radius. `size` is the wordmark
 * height in px.
 */
export default function Logo({
  size = 24,
  ground = 'dark',
  layout = 'horizontal',
  tagline = false,
  className = '',
}: {
  size?: number
  ground?: Ground
  /** stacked: symbol above the wordmark, gap R (book §08), for splash screens. */
  layout?: 'horizontal' | 'stacked'
  /** "Work that fits your day." set well outside the clear space (§15). */
  tagline?: boolean
  className?: string
}) {
  const markH = Math.round(layout === 'stacked' ? size * 1.2 : size * 1.015)
  const gap = Math.round((markH / 238.2) * 100)
  return (
    <span className={`az-lockup ${layout} ${className}`}>
      <span className={`az-logo ${layout}`} role="img" aria-label="AZM Part Time" style={{ gap }}>
        <LogoMark size={markH} ground={ground} />
        <span className={`az-word ${ground}`} style={{ height: size }} />
      </span>
      {tagline ? (
        <span className={`az-tag ${ground}`} style={{ marginTop: gap * 2 }}>
          Work that fits your day.
        </span>
      ) : null}
    </span>
  )
}
