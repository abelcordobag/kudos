import { makeContainer } from '@/lib/infra/composition/container'
import { describeCounts, report } from './run'

report('db:reset', makeContainer().maintenance.recreate(), (counts) => `database recreated with ${describeCounts(counts)}`)
