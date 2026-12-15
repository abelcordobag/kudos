import { redirect } from 'next/navigation'
import { makeContainer } from '@/lib/infra/composition/container'
import { DemoBanner } from '../_components/DemoBanner'
import { ArrowRightIcon } from '../_components/icons'
import { ProblemMessage } from '../_components/ProblemMessage'
import { Brand } from '../_components/TallerMark'
import { ThemeToggle } from '../_components/ThemeToggle'
import { formatResetDate, monthName } from '../_components/wall/format'
import {
  handleGetGameRules,
  handleGetLatestKudo,
  handleListPlayers,
  handleListRewardCatalog,
  handleListTopReceivers,
} from '../_server/welcome'
import { currentUser } from '../_shell/currentUser'
import { LatestKudo, Podium, RewardShop, RuleNumbers } from './sections'
import { PlayerSelect } from './PlayerSelect'

export const metadata = { title: 'Kudos by Taller · Choose your player' }

/** How many people the welcome page's podium shows. */
const PODIUM = 3

/**
 * The welcome page and demo login. Everything here is public and read through
 * use-cases that say nothing about the viewer: the rules, the latest kudo, the
 * catalog, this month's top receivers and the player list.
 */
export default async function WelcomePage() {
  if ((await currentUser()).kind === 'signedIn') redirect('/')

  const container = makeContainer()
  const timeZone = container.config.timeZone
  const [rules, latest, catalog, top, players] = await Promise.all([
    handleGetGameRules(container.getGameRules),
    handleGetLatestKudo(container.getLatestKudo),
    handleListRewardCatalog(container.listRewardCatalog),
    handleListTopReceivers(container.listTopReceivers, { limit: PODIUM }),
    handleListPlayers(container.listActiveUsers),
  ])
  const r = rules.ok ? rules.data : null

  return (
    <>
      <DemoBanner resetIntervalHours={container.demoConfig.resetIntervalHours} />

      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 sm:px-6">
        <Brand size="lg" />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <nav aria-label="Welcome">
            <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
              <li>
                <a href="#shop" className="text-accent-text hover:text-accent-hover">
                  Rewards
                </a>
              </li>
              <li>
                <a href="#how" className="text-accent-text hover:text-accent-hover">
                  How to play
                </a>
              </li>
              <li>
                <a href="#players" className="text-accent-text hover:text-accent-hover">
                  Choose your player
                </a>
              </li>
            </ul>
          </nav>
          <ThemeToggle />
        </div>
      </header>

      <main>
        <section aria-labelledby="welcome-title" className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-x-10 gap-y-6 px-4 pt-0 pb-14 sm:px-6">
          <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-4">
            {r && (
              <span className="pixel text-[13px] text-accent-text">
                SEASON {monthName(r.month).toUpperCase()} · ROUND RESETS {formatResetDate(r.resetsAt, timeZone).toUpperCase()}
              </span>
            )}
            <h1 id="welcome-title" className="font-display text-[26px] leading-tight sm:text-[30px]">
              Recognition is the game. <span className="text-xp">Everyone levels up.</span>
            </h1>
            <p className="max-w-[540px] text-[17px] text-ink-soft">
              Spend your monthly points thanking the teammates who saved the day, cheer the kudos on the Wall, and trade what you earn for rewards.
            </p>
            {r && <RuleNumbers rules={r} />}
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#players"
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-accent px-6 py-3 font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Press start
                <ArrowRightIcon size={18} />
              </a>
              <span className="text-sm text-muted">No sign-up. Pick a player at the bottom of the page.</span>
            </div>
          </div>

          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5">
            <LatestKudo kudo={latest.ok ? latest.data : undefined} timeZone={timeZone} />
            <RewardShop rewards={catalog.ok ? catalog.data : null} />
          </div>
        </section>

        <section id="how" aria-label="How to play and leaderboard" className="mx-auto flex max-w-[1200px] flex-wrap gap-10 border-t border-line-soft px-4 py-16 sm:px-6">
          <div className="min-w-0 flex-[1_1_520px]">
            <span className="pixel text-sm text-accent-text">HOW TO PLAY</span>
            <h2 className="mt-1.5 mb-6 font-display text-[28px] leading-tight">Three moves</h2>
            <ol className="flex flex-col gap-3.5">
              {[
                [
                  'Give kudos',
                  r
                    ? `Send ${r.pointsMin} to ${r.pointsMax} points from your monthly ${r.monthlyAllowance}, with a category and a short note. Unused points expire.`
                    : 'Send points from your monthly allowance, with a category and a short note. Unused points expire.',
                ],
                ['Cheer on the Wall', 'React with clap, love or rocket. Filter the Wall by category.'],
                [
                  'Redeem rewards',
                  'Trade the XP you receive for the rewards your company lists. This demo shows examples: merch, gift cards, a half day off, a cash bonus. HR approves each request.',
                ],
              ].map(([title, text], i) => (
                <li key={title} className="flex gap-4 rounded-2xl border border-line bg-surface p-[18px]">
                  <span className="pixel text-[26px] leading-none text-accent-text" aria-hidden>
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="text-[15px] text-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="min-w-0 flex-[1_1_400px]">
            <span className="pixel text-sm text-accent-text">LEADERBOARD</span>
            <h2 className="mt-1.5 mb-6 font-display text-[28px] leading-tight">Most thanked this month</h2>
            <Podium ranking={top.ok ? top.data : null} />
          </div>
        </section>

        <section id="players" aria-labelledby="players-title" className="border-t border-line-soft bg-sunken">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-4 py-16 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="pixel text-sm text-accent-text">PLAYER SELECT</span>
                <h2 id="players-title" className="mt-1.5 font-display text-[26px] leading-tight sm:text-[32px]">
                  Choose your player
                </h2>
              </div>
              <p className="max-w-[420px] text-[15px] text-muted">
                Each card is a demo teammate. Pick the HR admin to approve redemptions and tune the allowance. There is no password.
              </p>
            </div>
            {players.ok ? (
              <PlayerSelect players={players.data} />
            ) : (
              <ProblemMessage title="Something went wrong">The list of players could not be loaded. Please try again.</ProblemMessage>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-line-soft px-6 py-7 text-center text-sm text-muted">
        <span className="font-display text-ink">Kudos</span> <span className="pixel text-xs">by Taller</span> · Rewards shown are examples for this demo. Kudos thanks
        people; it does not promise days off, bonuses or pay. In a real deployment the admin role comes from your identity provider.
      </footer>
    </>
  )
}
