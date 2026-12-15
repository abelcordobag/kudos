// Entry-adapter handlers for the allowance: parse, execute, map _tag.
import { z } from 'zod'
import type { GetMonthlyAllowance } from '@/lib/core/allowance/use-cases/GetMonthlyAllowance'
import type { GetRemainingAllowance, RemainingAllowance } from '@/lib/core/allowance/use-cases/GetRemainingAllowance'
import type { SetMonthlyAllowance } from '@/lib/core/allowance/use-cases/SetMonthlyAllowance'
import { type ActionResult, failure, fromZod, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

export interface RemainingAllowanceDto extends Omit<RemainingAllowance, 'resetsAt'> {
  readonly resetsAt: string
}

export async function handleGetRemainingAllowance(useCase: Runs<GetRemainingAllowance>): Promise<ActionResult<RemainingAllowanceDto>> {
  const result = await useCase.execute()
  return result.ok ? success({ ...result.value, resetsAt: result.value.resetsAt.toISOString() }) : failure(result.error)
}

export async function handleGetMonthlyAllowance(useCase: Runs<GetMonthlyAllowance>): Promise<ActionResult<{ monthlyAllowance: number }>> {
  const result = await useCase.execute()
  return result.ok ? success({ monthlyAllowance: result.value }) : failure(result.error)
}

const setMonthlyAllowanceSchema = z.strictObject({ monthlyAllowance: z.number() })

export async function handleSetMonthlyAllowance(
  useCase: Runs<SetMonthlyAllowance>,
  raw: unknown,
): Promise<ActionResult<{ monthlyAllowance: number }>> {
  const parsed = setMonthlyAllowanceSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const result = await useCase.execute(parsed.data)
  return result.ok ? success({ monthlyAllowance: result.value }) : failure(result.error)
}
