import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date())
})

export const posts = sqliteTable('posts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  content: text('content'),
  userId: integer('user_id').references(() => users.id),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date())
})

export { recentProjects } from './recent-projects.js'
export type { RecentProject, NewRecentProject } from './recent-projects.js'

export { employees } from './employees.js'
export type { Employee, NewEmployee } from './employees.js'

export { contractTypes, contracts } from './contracts.js'
export type {
  ContractType,
  NewContractType,
  Contract,
  NewContract,
} from './contracts.js'

export { recordHistory } from './record-history.js'
export type { RecordHistoryEntry } from './record-history.js'

export {
  listRecentProjects,
  touchRecentProject,
  deleteRecentProject
} from './recent-projects-repository.js'

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Post = typeof posts.$inferSelect
export type NewPost = typeof posts.$inferInsert
