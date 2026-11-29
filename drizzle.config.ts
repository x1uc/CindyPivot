import { defineConfig } from 'drizzle-kit'

const tool = process.env.TOOL?.trim()
if (!tool) {
  throw new Error('请通过环境变量指定工具名，例如：TOOL=feed npm run db:generate')
}

export default defineConfig({
  dialect: 'sqlite',
  schema: `./tools/${tool}/server/db/schema.ts`,
  out: `./tools/${tool}/migration_sql`,
  dbCredentials: {
    url: process.env.DATABASE_URL || 'file:./data/app.db'
  }
})
