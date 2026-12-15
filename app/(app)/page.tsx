import { Placeholder } from '../_components/Placeholder'
import { requireSignedIn } from '../_shell/currentUser'

export const metadata = { title: 'Wall · Kudos' }

export default async function WallPage() {
  await requireSignedIn()
  return <Placeholder title="Wall">The kudos feed will appear here.</Placeholder>
}
