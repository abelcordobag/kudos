import { makeContainer } from '@/lib/infra/composition/container'
import { AdminScreen } from '../../_components/admin/AdminScreen'
import { ProblemMessage } from '../../_components/ProblemMessage'
import { handleGetMonthlyAllowance } from '../../_server/allowance'
import { handleListPendingRedemptions } from '../../_server/redemption'
import { handleListAllRewards } from '../../_server/rewards'
import { handleAdminAccess } from '../../_server/session'
import { requireSignedIn } from '../../_shell/currentUser'

export const metadata = { title: 'Admin · Kudos' }

/**
 * The Admin link is hidden from non-admins, but this check is what protects
 * the page; every admin action is checked again by its own use-case.
 */
export default async function AdminPage() {
  await requireSignedIn()
  const container = makeContainer()
  const access = await handleAdminAccess(container.canAccessAdmin)

  if (access === 'notAuthorized') {
    return <ProblemMessage title="Not authorized">The Admin screen is only for administrators.</ProblemMessage>
  }
  if (access === 'failed') {
    return <ProblemMessage title="Something went wrong">Please try again in a moment.</ProblemMessage>
  }

  const [pending, rewards, allowance] = await Promise.all([
    handleListPendingRedemptions(container.listPendingRedemptions),
    handleListAllRewards(container.listAllRewards),
    handleGetMonthlyAllowance(container.getMonthlyAllowance),
  ])

  return (
    <AdminScreen
      pending={pending.ok ? pending.data : null}
      rewards={rewards.ok ? rewards.data : null}
      monthlyAllowance={allowance.ok ? allowance.data.monthlyAllowance : null}
      timeZone={container.config.timeZone}
    />
  )
}
