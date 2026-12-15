// Entry-adapter handler for the caller's own points: execute, map _tag.
import type { PointsBalance } from '@/lib/core/redemption/domain/points'
import type { GetMyPoints } from '@/lib/core/redemption/use-cases/GetMyPoints'
import { type ActionResult, failure, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

export type PointsDto = PointsBalance

export async function handleGetMyPoints(useCase: Runs<GetMyPoints>): Promise<ActionResult<PointsDto>> {
  const result = await useCase.execute()
  if (!result.ok) return failure(result.error)
  const { received, reserved, spent, available } = result.value
  return success({ received, reserved, spent, available })
}
