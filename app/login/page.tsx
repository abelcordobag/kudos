import { redirect } from 'next/navigation'
import { makeContainer } from '@/lib/infra/composition/container'
import { DemoBanner } from '../_components/DemoBanner'
import { ProblemMessage } from '../_components/ProblemMessage'
import { ThemeToggle } from '../_components/ThemeToggle'
import { currentUser } from '../_shell/currentUser'
import { LoginForm } from './LoginForm'

export const metadata = { title: 'Sign in · Kudos' }

export default async function LoginPage() {
  if ((await currentUser()).kind === 'signedIn') redirect('/')

  const container = makeContainer()
  const people = await container.listActiveUsers.execute()

  return (
    <>
      <DemoBanner resetIntervalHours={container.demoConfig.resetIntervalHours} />
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-10">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-semibold tracking-tight">Kudos</h1>
            <p className="text-slate-600 dark:text-slate-400">Demo login: choose who you want to be. There is no password.</p>
          </div>
          <ThemeToggle />
        </div>
        {people.ok ? (
          <LoginForm people={people.value.map(({ id, name, avatarUrl }) => ({ id, name, avatarUrl }))} />
        ) : (
          <ProblemMessage title="Something went wrong">The list of people could not be loaded. Please try again.</ProblemMessage>
        )}
      </main>
    </>
  )
}
