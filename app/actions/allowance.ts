'use server'

import { makeContainer } from '@/lib/infra/composition/container'
import { handleGetMonthlyAllowance, handleGetRemainingAllowance, handleSetMonthlyAllowance } from '../_server/allowance'

export async function getRemainingAllowance() {
  return handleGetRemainingAllowance(makeContainer().getRemainingAllowance)
}

export async function getMonthlyAllowance() {
  return handleGetMonthlyAllowance(makeContainer().getMonthlyAllowance)
}

export async function setMonthlyAllowance(input: unknown) {
  return handleSetMonthlyAllowance(makeContainer().setMonthlyAllowance, input)
}
