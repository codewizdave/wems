export { initDatabase, backupDatabase, createLocalBackup, closeSqlite } from './client.js'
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
  positions,
  departments,
  workLocations,
  agencies,
  r489Categories,
  cacesQualifications,
  medicalVisits,
  trainingRecords,
  drivingAuthorizations,
  drivingRestrictions,
  documents,
  documentLinks,
  alertSettings,
} from './schema/index.js'
export {
  listRecentProjects,
  touchRecentProject,
  deleteRecentProject
} from './schema/index.js'
export type {
  Employee,
  NewEmployee,
  ContractType,
  NewContractType,
  Contract,
  NewContract,
  RecordHistoryEntry,
  RecentProject,
  NewRecentProject,
  ReferenceItem,
  NewReferenceItem,
  R489Category,
  CacesQualification,
  MedicalVisit,
  TrainingRecord,
  DrivingAuthorization,
  DrivingRestriction,
  DocumentRecord,
} from './schema/index.js'
