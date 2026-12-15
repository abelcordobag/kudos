import Link from 'next/link'
import type { ReactNode } from 'react'
import { makeContainer } from '@/lib/infra/composition/container'
import { logOut } from '../actions/session'
import { Avatar } from '../_components/Avatar'
import { DemoBanner } from '../_components/DemoBanner'
import { NavLinks } from '../_components/NavLinks'
import { ProblemMessage } from '../_components/ProblemMessage'
import { Brand } from '../_components/TallerMark'
import { ThemeToggle } from '../_components/ThemeToggle'
import { requireSignedIn } from '../_shell/currentUser'
import { myPoints } from '../_shell/myPoints'

export default async function AppShell({ children }: { children: ReactNode }) {
  const banner = <DemoBanner resetIntervalHours={makeContainer().demoConfig.resetIntervalHours} />
  const state = await requireSignedIn()
  if (state.kind === 'failed') {
    return (
      <>
        {banner}
        <main className="px-4 py-16">
          <ProblemMessage title="Something went wrong">Please try again in a moment.</ProblemMessage>
        </main>
      </>
    )
  }
  const { user } = state
  const points = await myPoints()

  return (
    <div className="min-h-dvh">
      {banner}
      <header className="border-b border-line-soft">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="Kudos by Taller, the Wall" className="rounded-lg focus-visible:outline-2 focus-visible:outline-accent">
            <Brand />
          </Link>
          <div className="order-last w-full min-w-0 lg:order-none lg:w-auto">
            <NavLinks showAdmin={user.canAccessAdmin} />
          </div>
          <div className="flex min-w-0 items-center gap-3">
            {points.ok && (
              <span className="pixel shrink-0 rounded-full border border-xp-line bg-xp-soft px-2.5 py-1.5 text-[13px] text-xp" data-testid="shell-xp">
                {points.data.received} XP<span className="sr-only"> received</span>
              </span>
            )}
            <Avatar id={user.id} name={user.name} url={user.avatarUrl} size={34} />
            <span className="sr-only max-w-40 truncate text-sm sm:not-sr-only" data-testid="shell-user">
              {user.name}
            </span>
            <ThemeToggle />
            <form action={logOut}>
              <button type="submit" className="rounded-full px-1 text-sm text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
                Log out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 pt-8 pb-16 sm:px-6">{children}</main>
    </div>
  )
}
