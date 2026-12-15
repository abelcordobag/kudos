'use client'

import { useEffect, useState } from 'react'

// Theme tokens (globals.css), so the burst uses the design's palette.
const COLORS = ['var(--k-accent)', 'var(--k-mark)', 'var(--k-gold)', 'var(--k-silver)', 'var(--k-bronze)', 'var(--k-accent-hover)']
const PIECES = 40
const DURATION_MS = 1800

type Piece = { id: number; left: number; delay: number; drift: number; spin: number; color: string; size: number }

const makePieces = (burst: number): Piece[] =>
  Array.from({ length: PIECES }, (_, i) => ({
    id: burst * PIECES + i,
    left: Math.random() * 100,
    delay: Math.random() * 250,
    drift: (Math.random() - 0.5) * 160,
    spin: (Math.random() - 0.5) * 1080,
    color: COLORS[i % COLORS.length] ?? 'var(--k-accent)',
    size: 6 + Math.random() * 6,
  }))

/**
 * A short burst each time `burst` increases. Nothing at all for people who
 * prefer reduced motion.
 */
export function Confetti({ burst }: { burst: number }) {
  const [pieces, setPieces] = useState<Piece[]>([])

  useEffect(() => {
    if (burst === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const show = window.setTimeout(() => setPieces(makePieces(burst)), 0)
    const hide = window.setTimeout(() => setPieces([]), DURATION_MS + 300)
    return () => {
      window.clearTimeout(show)
      window.clearTimeout(hide)
    }
  }, [burst])

  if (pieces.length === 0) return null
  return (
    <div aria-hidden data-testid="confetti" className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="kudos-confetti absolute -top-4 block rounded-sm"
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 0.6,
              background: p.color,
              animationDelay: `${p.delay}ms`,
              animationDuration: `${DURATION_MS}ms`,
              '--drift': `${p.drift}px`,
              '--spin': `${p.spin}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  )
}
