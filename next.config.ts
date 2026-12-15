import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Native SQLite driver: keep it out of the server bundle.
  serverExternalPackages: ['better-sqlite3'],
}

export default nextConfig
