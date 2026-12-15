import Link from 'next/link'
import type { ReactNode } from 'react'
import { makeContainer } from '@/lib/infra/composition/container'
import { logOut } from '../actions/session'
import { Avatar } from '../_components/Avatar'
import { DemoBanner } from '../_components/DemoBanner'
import { NavLinks } from '../_components/NavLinks'
import { ProblemMessage } from '../_components/ProblemMessage'
import { ThemeToggle } from '../_components/ThemeToggle'
import { requireSignedIn } from '../_shell/currentUser'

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

  return (
    <div className="min-h-dvh">
      {banner}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              Kudos
            </Link>
            <div className="flex items-center gap-1 sm:hidden">
              <ThemeToggle />
            </div>
          </div>
          <NavLinks showAdmin={user.canAccessAdmin} />
          <div className="flex items-center gap-2">
            <Avatar name={user.name} url={user.avatarUrl} size={32} />
            <span className="max-w-[10rem] truncate text-sm font-medium">{user.name}</span>
            <form action={logOut}>
              <button
                type="submit"
                className="rounded-full px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Log out
              </button>
            </form>
            <div className="hidden sm:block">
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  )
}
