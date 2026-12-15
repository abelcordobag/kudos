import type { ChartRow } from './recap'

/**
 * One series as horizontal teal bars from a single baseline: the value is
 * labelled at the end of each row, each bar shows a tooltip on hover or focus,
 * and "Show as table" opens the same numbers as a table. No legend: one series.
 */
export function BarChart({ id, title, subtitle, dimension, unit, rows }: { id: string; title: string; subtitle: string; dimension: string; unit: string; rows: readonly ChartRow[] }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  return (
    <figure aria-labelledby={`${id}-title`} className="m-0 flex min-w-0 flex-col gap-3.5 rounded-[20px] border border-line bg-surface p-5" data-testid={id}>
      <figcaption>
        <div id={`${id}-title`} className="font-display text-base">
          {title}
        </div>
        <div className="text-[13px] text-muted">{subtitle}</div>
      </figcaption>
      <ul className="flex flex-col gap-2.5" aria-label={`${title}, ${total} ${unit} in total`}>
        {rows.map((row) => (
          <li
            key={row.label}
            tabIndex={0}
            aria-label={`${row.label}: ${row.value} ${unit}`}
            className="group relative grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_3rem] items-center gap-2.5 rounded text-sm outline-none focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span className="truncate text-ink-soft" aria-hidden>
              {row.label}
            </span>
            <span className="h-3.5 bg-sunken" aria-hidden>
              <span className="block h-full rounded-r bg-accent group-hover:bg-accent-hover" style={{ width: `${row.percent}%` }} />
            </span>
            <span className="text-right text-ink tabular-nums" aria-hidden>
              {row.value}
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute -top-8 left-[8.5rem] z-10 hidden whitespace-nowrap rounded-md border border-line bg-raised px-2 py-1 text-xs text-ink shadow group-hover:block group-focus-visible:block"
            >
              {row.label}: {row.value} {unit}
            </span>
          </li>
        ))}
      </ul>
      <details className="text-[13px] text-muted">
        <summary className="cursor-pointer select-none">Show as table</summary>
        <table className="mt-2 w-full border-collapse">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 text-left font-medium">
                {dimension}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {unit[0]?.toUpperCase()}
                {unit.slice(1)}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-line-soft">
                <td className="py-1 text-ink-soft">{row.label}</td>
                <td className="py-1 text-right text-ink-soft tabular-nums">{row.value}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line">
              <th scope="row" className="py-1 text-left font-medium">
                Total
              </th>
              <td className="py-1 text-right text-ink tabular-nums">{total}</td>
            </tr>
          </tfoot>
        </table>
      </details>
    </figure>
  )
}
