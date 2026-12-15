'use server'

import { makeContainer } from '@/lib/infra/composition/container'
import { handleGiveKudo, handleListKudos, handleToggleReaction } from '../_server/kudos'
import { handleListTopReceivers } from '../_server/welcome'

export async function giveKudo(input: unknown) {
  return handleGiveKudo(makeContainer().giveKudo, input)
}

export async function listKudos(input?: unknown) {
  return handleListKudos(makeContainer().listKudos, input)
}

export async function toggleReaction(input: unknown) {
  return handleToggleReaction(makeContainer().toggleReaction, input)
}

export async function listTopReceivers(input: unknown) {
  return handleListTopReceivers(makeContainer().listTopReceivers, input)
}
