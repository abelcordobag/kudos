/** The Taller mark (public/brand/taller-mark.svg in Taller Academy), in the `mark` token. */
export function TallerMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 11 61 61" role="img" aria-label="Taller" className="shrink-0 text-mark">
      <path
        fill="currentColor"
        d="M52.6289 19.1487C55.1304 19.3534 57.7932 20.0644 59.3555 22.2962C60.2994 23.6449 60.5666 24.4073 60.7646 25.7591C60.776 26.587 60.7612 27.0264 60.6582 27.8069L60.1025 29.8196H60.0859L60.0498 29.9515L58.4658 34.7151L55.3262 44.2816L49.2041 63.3919H37.9316L45.8066 39.4319L9.9502 63.3812L0 63.3802L3.60352 54.3128L40.5059 29.8196H12.2324L15.7393 19.1487H52.6289Z"
      />
    </svg>
  )
}

/** Mark + "Kudos" + "by Taller", as in the design's headers and footer. */
export function Brand({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <TallerMark size={size === 'lg' ? 34 : 28} />
      <span className={`font-display ${size === 'lg' ? 'text-[22px]' : 'text-lg'}`}>Kudos</span>
      <span className="pixel self-end pb-0.5 text-[11px] text-muted">by Taller</span>
    </span>
  )
}
