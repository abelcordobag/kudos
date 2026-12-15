import { Placeholder } from '../../_components/Placeholder'
import { requireSignedIn } from '../../_shell/currentUser'

export const metadata = { title: 'Monthly recap · Kudos' }

export default async function RecapPage() {
  await requireSignedIn()
  return <Placeholder title="Monthly recap">The AI-written monthly recap will appear here.</Placeholder>
}
