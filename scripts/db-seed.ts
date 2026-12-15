import { makeContainer } from '@/lib/infra/composition/container'
import { describeCounts, report } from './run'

report('db:seed', makeContainer().maintenance.seedDemoData(), describeCounts)
