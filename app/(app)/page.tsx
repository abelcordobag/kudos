import { makeContainer } from '@/lib/infra/composition/container'
import { ProblemMessage } from '../_components/ProblemMessage'
import { WALL_TOP_RECEIVERS } from '../_components/wall/TopReceivers'
import { Wall } from '../_components/wall/Wall'
import { handleGetRemainingAllowance } from '../_server/allowance'
import { handleListKudoRecipients, handleListKudos, wallCategory } from '../_server/kudos'
import { handleListTopReceivers } from '../_server/welcome'
import { requireSignedIn } from '../_shell/currentUser'
import { myPoints } from '../_shell/myPoints'

export const metadata = { title: 'Wall · Kudos' }

export default async function WallPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSignedIn()
  const category = wallCategory((await searchParams).category)
  const container = makeContainer()

  const [page, allowance, recipients, points, top] = await Promise.all([
    handleListKudos(container.listKudos, category === undefined ? undefined : { category }),
    handleGetRemainingAllowance(container.getRemainingAllowance),
    handleListKudoRecipients(container.listKudoRecipients),
    myPoints(),
    handleListTopReceivers(container.listTopReceivers, { limit: WALL_TOP_RECEIVERS }),
  ])

  if (!page.ok) {
    return page.error.tag === 'Unauthorized' ? (
      <ProblemMessage title="Your session has ended">
        <a href="/login" className="font-medium underline">
          Sign in again
        </a>
      </ProblemMessage>
    ) : (
      <ProblemMessage title="Something went wrong">The kudos could not be loaded. Please try again.</ProblemMessage>
    )
  }

  return (
    <Wall
      key={category ?? 'all'}
      initialPage={page.data}
      initialAllowance={allowance.ok ? allowance.data : null}
      points={points.ok ? points.data : null}
      initialTop={top.ok ? top.data : null}
      recipients={recipients.ok ? recipients.data : []}
      category={category}
      timeZone={container.config.timeZone}
    />
  )
}
