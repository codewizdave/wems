export { initDatabase, backupDatabase, closeSqlite } from './client.js'
export type { AppDatabase, DatabaseConfig, DatabaseHandle } from './client.js'

export { runMigrations } from './migrator.js'

export {
  users,
  posts,
  recentProjects,
  employees,
  contractTypes,
  contracts,
  recordHistory,
} from './schema/index.js'
export {
  listRecentProjects,
  touchRecentProject,
  deleteRecentProject
} from './schema/index.js'
export type {
  User,
  NewUser,
  Post,
  NewPost,
  Employee,
  NewEmployee,
  ContractType,
  NewContractType,
  Contract,
  NewContract,
  RecordHistoryEntry,
  RecentProject,
  NewRecentProject
} from './schema/index.js'
