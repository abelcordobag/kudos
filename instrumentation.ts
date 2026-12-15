/**
 * Next.js server startup hook. Migrations, the empty-database seed and the
 * demo-reset tick run here, only in the Node.js runtime and never while
 * `next build` runs (on Railway the volume is not mounted during the build).
 * The import is dynamic so the edge bundle never pulls in the SQLite driver.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  const { startServer } = await import('./lib/infra/composition/startup')
  await startServer()
}
