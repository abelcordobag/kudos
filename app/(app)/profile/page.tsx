import { Placeholder } from '../../_components/Placeholder'
import { requireSignedIn } from '../../_shell/currentUser'

export const metadata = { title: 'My profile · Kudos' }

export default async function ProfilePage() {
  await requireSignedIn()
  return <Placeholder title="My profile">Your allowance, balances, kudos and requests will appear here.</Placeholder>
}
