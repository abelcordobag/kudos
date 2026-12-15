'use server'

import { makeContainer } from '@/lib/infra/composition/container'
import { handleCreateReward, handleDeactivateReward, handleDeleteReward, handleListAllRewards, handleUpdateReward } from '../_server/rewards'
import { handleListRewardCatalog } from '../_server/welcome'

export async function listRewardCatalog() {
  return handleListRewardCatalog(makeContainer().listRewardCatalog)
}

export async function listAllRewards() {
  return handleListAllRewards(makeContainer().listAllRewards)
}

export async function createReward(input: unknown) {
  return handleCreateReward(makeContainer().createReward, input)
}

export async function updateReward(input: unknown) {
  return handleUpdateReward(makeContainer().updateReward, input)
}

export async function deactivateReward(input: unknown) {
  return handleDeactivateReward(makeContainer().deactivateReward, input)
}

export async function deleteReward(input: unknown) {
  return handleDeleteReward(makeContainer().deleteReward, input)
}
