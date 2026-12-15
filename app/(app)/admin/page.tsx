import { makeContainer } from '@/lib/infra/composition/container'
import { Placeholder } from '../../_components/Placeholder'
import { ProblemMessage } from '../../_components/ProblemMessage'
import { handleAdminAccess } from '../../_server/session'
import { requireSignedIn } from '../../_shell/currentUser'

export const metadata = { title: 'Admin · Kudos' }

/** The Admin link is hidden from non-admins, but this check is what protects the page. */
export default async function AdminPage() {
  await requireSignedIn()
  const access = await handleAdminAccess(makeContainer().canAccessAdmin)

  if (access === 'notAuthorized') {
    return <ProblemMessage title="Not authorized">The Admin screen is only for administrators.</ProblemMessage>
  }
  if (access === 'failed') {
    return <ProblemMessage title="Something went wrong">Please try again in a moment.</ProblemMessage>
  }
  return <Placeholder title="Admin">Approvals, rewards and the monthly allowance will be managed here.</Placeholder>
}
