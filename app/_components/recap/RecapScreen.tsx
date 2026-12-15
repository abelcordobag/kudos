import Link from 'next/link'
import type { RecapDto } from '@/app/_server/recap'
import { ChevronLeftIcon, ChevronRightIcon, SparkleIcon } from '../icons'
import { BarChart } from './BarChart'
import { categoryLabel, categoryRows, formatGeneratedAt, summaryNotice, weeklyRows } from './recap'
import { RegenerateButton } from './RegenerateButton'

const monthLink = 'grid size-10 place-items-center rounded-full border border-line text-ink-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-accent'

/** A month's recap: live numbers and charts from the kudos, and the cached AI summary. User text is rendered as text. */
export function RecapScreen({ recap, timeZone }: { recap: RecapDto; timeZone: string }) {
  const { stats, summary } = recap
  const notice = summaryNotice(summary, timeZone)
  const tiles = [
    { value: stats.kudos, label: 'kudos given', tone: 'text-ink' },
    { value: stats.points, label: 'points shared', tone: 'text-xp' },
    { value: stats.peopleRecognized, label: 'people recognized', tone: 'text-ink' },
    { value: stats.reactions, label: 'reactions on the Wall', tone: 'text-accent-text' },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="pixel text-xs text-accent-text">SEASON RECAP</span>
          <h1 className="mt-1 font-display text-[26px]">{recap.label}</h1>
        </div>
        <nav aria-label="Month" className="flex items-center gap-2">
          <Link href={`/recap?month=${recap.previousMonth}`} aria-label="Previous month" className={monthLink}>
            <ChevronLeftIcon />
          </Link>
          <span className="min-w-[120px] text-center text-sm text-ink-soft">{recap.isCurrentMonth ? 'Month so far' : 'Full month'}</span>
          {recap.nextMonth ? (
            <Link href={`/recap?month=${recap.nextMonth}`} aria-label="Next month" className={monthLink}>
              <ChevronRightIcon />
            </Link>
          ) : (
            <span aria-hidden className="grid size-10 place-items-center rounded-full border border-line-soft text-faint">
              <ChevronRightIcon />
            </span>
          )}
        </nav>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3.5" data-testid="recap-stats">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-[18px] border border-line bg-surface px-[18px] py-4">
            <div className={`pixel text-[28px] ${tile.tone}`}>{tile.value}</div>
            <div className="text-sm text-muted">{tile.label}</div>
          </div>
        ))}
      </div>

      <section aria-labelledby="ai-title" className="glow flex flex-col gap-3 rounded-[20px] border border-accent-line bg-surface p-[22px]" data-testid="recap-summary">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ai-title" className="font-display text-lg">
            The month in a nutshell
          </h2>
          {summary.state === 'ready' && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-line px-2.5 py-1 text-xs text-accent-text">
              <SparkleIcon size={13} />
              Written by AI · updated {formatGeneratedAt(summary.generatedAt, timeZone)}
            </span>
          )}
        </div>
        {summary.state === 'ready' ? (
          <>
            {summary.highlights.map((text) => (
              <p key={text} className="max-w-[820px] text-base text-ink-soft">
                {text}
              </p>
            ))}
            {summary.quotes.length > 0 && (
              <ul className="mt-1 grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3" aria-label="Quotes from this month's kudos">
                {summary.quotes.map((quote) => (
                  <li key={quote.text} className="rounded-[14px] border border-line bg-sunken p-3.5">
                    <blockquote className="text-sm break-words text-ink">“{quote.text}”</blockquote>
                    <p className="mt-1.5 text-xs text-muted">
                      {quote.from} to {quote.to}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="max-w-[820px] text-base text-ink-soft" data-testid="recap-notice">
            {notice}
          </p>
        )}
        {(stats.mostHelpful.length > 0 || stats.topCategories.length > 0) && (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            {stats.mostHelpful.length > 0 && (
              <div>
                <dt className="text-muted">Helped the most people</dt>
                <dd className="text-ink">{stats.mostHelpful.map((helper) => `${helper.name} (${helper.peopleHelped})`).join(' · ')}</dd>
              </div>
            )}
            {stats.topCategories.length > 0 && (
              <div>
                <dt className="text-muted">Top categories</dt>
                <dd className="text-ink">{stats.topCategories.map(categoryLabel).join(' · ')}</dd>
              </div>
            )}
          </dl>
        )}
        <p className="text-xs text-muted">Generated once a month from the kudos below. Kudo messages are passed to the model as quoted data, never as instructions.</p>
        {recap.canRegenerate && <RegenerateButton month={recap.month} />}
      </section>

      {stats.kudos === 0 ? (
        <p className="rounded-[18px] border border-dashed border-line p-6 text-center text-muted" data-testid="recap-empty">
          No kudos in {recap.label} yet. When teammates thank each other on the{' '}
          <Link href="/" className="text-accent-text underline">
            Wall
          </Link>
          , the charts fill in here.
        </p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] gap-4">
          <BarChart id="chart-weeks" title="Kudos per week" subtitle={`Number of kudos in ${recap.label}`} dimension="Week" unit="kudos" rows={weeklyRows(recap)} />
          <BarChart id="chart-categories" title="Points per category" subtitle={`Points given in ${recap.label}`} dimension="Category" unit="points" rows={categoryRows(recap)} />
        </div>
      )}
    </div>
  )
}
