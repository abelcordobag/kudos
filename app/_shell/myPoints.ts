import { cache } from 'react'
import { makeContainer } from '@/lib/infra/composition/container'
import { handleGetMyPoints } from '../_server/points'

/** The caller's points once per request, shared by the shell (XP chip) and the Wall (XP to spend). */
export const myPoints = cache(() => handleGetMyPoints(makeContainer().getMyPoints))
