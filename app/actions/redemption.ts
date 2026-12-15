'use server'

import { makeContainer } from '@/lib/infra/composition/container'
import { handleGetMyPoints } from '../_server/points'
import { handleDecideRedemption, handleListMyRedemptions, handleListPendingRedemptions, handleRequestRedemption } from '../_server/redemption'

export async function getMyPoints() {
  return handleGetMyPoints(makeContainer().getMyPoints)
}

export async function requestRedemption(input: unknown) {
  return handleRequestRedemption(makeContainer().requestRedemption, input)
}

export async function listMyRedemptions() {
  return handleListMyRedemptions(makeContainer().listMyRedemptions)
}

export async function listPendingRedemptions() {
  return handleListPendingRedemptions(makeContainer().listPendingRedemptions)
}

export async function approveRedemption(input: unknown) {
  return handleDecideRedemption(makeContainer().approveRedemption, input)
}

export async function rejectRedemption(input: unknown) {
  return handleDecideRedemption(makeContainer().rejectRedemption, input)
}
