import * as tasksSchema from '../../../db/schema'
import { getDueReminders } from '../../../lib/engine'

export default defineEventHandler(async (event) => {
  await ensureSqlitePragmas()
  const db = useSqliteDb(tasksSchema)

  const query = getQuery(event)
  const markAsReminded = query.mark === 'false' || query.mark === '0' ? false : true
  const onlyToday = query.onlyToday === 'false' || query.onlyToday === '0' ? false : true

  return await getDueReminders(db, {
    onlyToday,
    markAsReminded
  })
})
