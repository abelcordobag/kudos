import { makeContainer } from '@/lib/infra/composition/container'
import { describeCounts, report } from './run'

// Restores the demo data in one transaction; works while the app is running (no file deletion).
void makeContainer()
  .maintenance.recreate()
  .then((result) => report('db:reset', result, (counts) => `demo data restored: ${describeCounts(counts)}`))
