import { makeContainer } from '@/lib/infra/composition/container'
import { report } from './run'

report('db:migrate', makeContainer().maintenance.migrate(), () => 'migrations applied')
