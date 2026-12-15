import { makeContainer } from '@/lib/infra/composition/container'
import { ProblemMessage } from '../../_components/ProblemMessage'
import { RecapScreen } from '../../_components/recap/RecapScreen'
import { handleGetRecap } from '../../_server/recap'
import { requireSignedIn } from '../../_shell/currentUser'

export const metadata = { title: 'Monthly recap · Kudos' }

export default async function RecapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSignedIn()
  const container = makeContainer()
  const recap = await handleGetRecap(container.getRecap, (await searchParams).month)

  if (!recap.ok) {
    return recap.error.tag === 'Validation' ? (
      <ProblemMessage title="No recap for that month">{recap.error.message}. Open the recap from the menu to see the current month.</ProblemMessage>
    ) : (
      <ProblemMessage title="Recap unavailable">The recap could not be loaded. Please reload the page.</ProblemMessage>
    )
  }
  return <RecapScreen recap={recap.data} timeZone={container.config.timeZone} />
}
