import type { KudoPolicy } from '../ports/KudoPolicy'

export const allowAllKudos: KudoPolicy = { can: () => true }
export const denyAllKudos: KudoPolicy = { can: () => false }
