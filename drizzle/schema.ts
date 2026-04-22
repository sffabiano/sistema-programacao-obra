import { decimal, int, mysqlEnum, mysqlTable, text, timestamp, varchar, date, float, boolean, longtext, index } from "drizzle-orm/mysql-core";

// ============================================================================
// EMPRESAS (COMPANIES)
// ============================================================================

export const companies = mysqlTable("companies", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  cnpj: varchar("cnpj", { length: 18 }).unique(),
  address: text("address"),
  phone: varchar("phone", { length: 20 }),
  email: varchar("email", { length: 255 }),
  is_active: boolean("is_active").default(true),
  created_by: int("created_by"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  nameIdx: index("companies_name_idx").on(table.name),
  cnpjIdx: index("companies_cnpj_idx").on(table.cnpj),
}));

export type Company = typeof companies.$inferSelect;
export type InsertCompany = typeof companies.$inferInsert;

// ============================================================================
// CONTRATOS (CONTRACTS)
// ============================================================================

export const contracts = mysqlTable("contracts", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id").notNull().unique(),
  contract_number: varchar("contract_number", { length: 100 }),
  contract_signature_date: date("contract_signature_date").notNull(),
  total_contract_value: decimal("total_contract_value", { precision: 15, scale: 2 }).notNull(),
  total_scheduled_points: decimal("total_scheduled_points", { precision: 15, scale: 2 }).notNull(),
  value_per_point: decimal("value_per_point", { precision: 15, scale: 4 }).notNull(),
  project_id: varchar("project_id", { length: 100 }),
  project_name: varchar("project_name", { length: 255 }),
  plan_start_date: date("plan_start_date"),
  plan_end_date: date("plan_end_date"),
  status: mysqlEnum("status", ["draft", "active", "completed", "cancelled"]).default("draft"),
  created_by: int("created_by"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  companyIdIdx: index("contracts_company_id_idx").on(table.company_id),
  statusIdx: index("contracts_status_idx").on(table.status),
}));

export type Contract = typeof contracts.$inferSelect;
export type InsertContract = typeof contracts.$inferInsert;

// ============================================================================
// USUÁRIOS (USERS)
// ============================================================================

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["superadmin", "admin", "manager", "apontador", "viewer"]).default("viewer").notNull(),
  company_id: int("company_id"),
  is_active: boolean("is_active").default(true),
  password_hash: varchar("password_hash", { length: 255 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
}, (table) => ({
  companyIdIdx: index("users_company_id_idx").on(table.company_id),
}));

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ============================================================================
// CONFIGURAÇÃO DO CONTRATO (LEGADO - MANTER PARA COMPATIBILIDADE)
// ============================================================================

export const contractConfig = mysqlTable("contract_config", {
  id: int("id").autoincrement().primaryKey(),
  contractSignatureDate: date("contract_signature_date").notNull(),
  totalContractValue: decimal("total_contract_value", { precision: 15, scale: 2 }).notNull(),
  totalScheduledPoints: decimal("total_scheduled_points", { precision: 15, scale: 2 }).notNull(),
  valuePerPoint: decimal("value_per_point", { precision: 15, scale: 4 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ContractConfig = typeof contractConfig.$inferSelect;
export type InsertContractConfig = typeof contractConfig.$inferInsert;

// ============================================================================
// IMPORTAÇÃO E VERSIONAMENTO XER
// ============================================================================

export const xerImports = mysqlTable("xer_imports", {
  id: int("id").autoincrement().primaryKey(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  fileHash: varchar("file_hash", { length: 64 }).notNull().unique(),
  version: int("version").notNull().default(1),
  company_id: int("company_id"),
  projectId: varchar("project_id", { length: 64 }),
  projectName: varchar("project_name", { length: 255 }),
  projectStartDate: date("project_start_date"),
  projectEndDate: date("project_end_date"),
  totalActivities: int("total_activities").default(0),
  totalResources: int("total_resources").default(0),
  importedBy: varchar("imported_by", { length: 64 }),
  importedAt: timestamp("imported_at").defaultNow().notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  fileHashIdx: index("xer_imports_file_hash_idx").on(table.fileHash),
  versionIdx: index("xer_imports_version_idx").on(table.version),
  companyIdIdx: index("xer_imports_company_id_idx").on(table.company_id),
}));

export type XerImport = typeof xerImports.$inferSelect;
export type InsertXerImport = typeof xerImports.$inferInsert;

// ============================================================================
// PROJETO (PROJECT) - LEGADO
// ============================================================================

export const projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  xerImportId: int("xer_import_id").notNull(),
  projectId: varchar("project_id", { length: 64 }).notNull(),
  projectName: varchar("project_name", { length: 255 }).notNull(),
  projectShortName: varchar("project_short_name", { length: 64 }),
  planStartDate: date("plan_start_date"),
  planEndDate: date("plan_end_date"),
  scheduledEndDate: date("scheduled_end_date"),
  calendarId: varchar("calendar_id", { length: 64 }),
  criticalDurationHours: float("critical_duration_hours"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("projects_project_id_idx").on(table.projectId),
  xerImportIdIdx: index("projects_xer_import_id_idx").on(table.xerImportId),
}));

export type Project = typeof projects.$inferSelect;
export type InsertProject = typeof projects.$inferInsert;

// ============================================================================
// WBS / FASES (PROJWBS)
// ============================================================================

export const wbs = mysqlTable("wbs", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  wbsId: varchar("wbs_id", { length: 64 }).notNull(),
  wbsName: varchar("wbs_name", { length: 255 }).notNull(),
  wbsShortName: varchar("wbs_short_name", { length: 64 }),
  parentWbsId: varchar("parent_wbs_id", { length: 64 }),
  phaseId: varchar("phase_id", { length: 64 }),
  sequenceNumber: int("sequence_number"),
  statusCode: varchar("status_code", { length: 32 }),
  level: int("level").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("wbs_project_id_idx").on(table.projectId),
  wbsIdIdx: index("wbs_wbs_id_idx").on(table.wbsId),
  phaseIdIdx: index("wbs_phase_id_idx").on(table.phaseId),
}));

export type Wbs = typeof wbs.$inferSelect;
export type InsertWbs = typeof wbs.$inferInsert;

// ============================================================================
// ATIVIDADES (TASK)
// ============================================================================

export const tasks = mysqlTable("tasks", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id"),
  contract_id: int("contract_id"),
  projectId: int("project_id").notNull(),
  wbsId: int("wbs_id"),
  taskId: varchar("task_id", { length: 64 }).notNull(),
  taskCode: varchar("task_code", { length: 64 }),
  taskName: varchar("task_name", { length: 255 }).notNull(),
  // CAMPOS DE HIERARQUIA
  area: varchar("area", { length: 100 }),
  discipline: varchar("discipline", { length: 100 }),
  sub_discipline: varchar("sub_discipline", { length: 100 }),
  tipo: varchar("tipo", { length: 100 }),
  wbs_path: text("wbs_path"),
  // FIM DOS CAMPOS DE HIERARQUIA
  taskType: varchar("task_type", { length: 32 }),
  durationType: varchar("duration_type", { length: 32 }),
  statusCode: varchar("status_code", { length: 32 }),
  physicalCompletePct: float("physical_complete_pct").default(0),
  targetStartDate: date("target_start_date"),
  targetEndDate: date("target_end_date"),
  // NOVOS CAMPOS DE BASELINE (LINHA DE BASE)
  baselineStartDate: date("baseline_start_date"),
  baselineEndDate: date("baseline_end_date"),
  // FIM DOS CAMPOS DE BASELINE
  earlyStartDate: date("early_start_date"),
  earlyEndDate: date("early_end_date"),
  lateStartDate: date("late_start_date"),
  lateEndDate: date("late_end_date"),
  actualStartDate: date("actual_start_date"),
  actualEndDate: date("actual_end_date"),
  remainingDurationHours: float("remaining_duration_hours"),
  totalFloatHours: float("total_float_hours"),
  freeFloatHours: float("free_float_hours"),
  priorityType: varchar("priority_type", { length: 32 }),
  constraintType: varchar("constraint_type", { length: 32 }),
  constraintDate: date("constraint_date"),
  drivingPathFlag: boolean("driving_path_flag").default(false),
  budgeted_points: decimal("budgeted_points", { precision: 15, scale: 2 }).default("0"),
  actual_points: decimal("actual_points", { precision: 15, scale: 2 }).default("0"),
  qty_eap: decimal("qty_eap", { precision: 15, scale: 2 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  status: varchar("status", { length: 32 }).default("active"),
}, (table) => ({
  projectIdIdx: index("tasks_project_id_idx").on(table.projectId),
  taskIdIdx: index("tasks_task_id_idx").on(table.taskId),
  wbsIdIdx: index("tasks_wbs_id_idx").on(table.wbsId),
  targetStartDateIdx: index("tasks_target_start_date_idx").on(table.targetStartDate),
  targetEndDateIdx: index("tasks_target_end_date_idx").on(table.targetEndDate),
  companyIdIdx: index("tasks_company_id_idx").on(table.company_id),
  contractIdIdx: index("tasks_contract_id_idx").on(table.contract_id),
  // Índices para os novos campos
  areaIdx: index("tasks_area_idx").on(table.area),
  disciplineIdx: index("tasks_discipline_idx").on(table.discipline),
  tipoIdx: index("tasks_tipo_idx").on(table.tipo),
  // Índices para Baseline
  baselineStartDateIdx: index("tasks_baseline_start_date_idx").on(table.baselineStartDate),
  baselineEndDateIdx: index("tasks_baseline_end_date_idx").on(table.baselineEndDate),
}));

export type Task = typeof tasks.$inferSelect;
export type InsertTask = typeof tasks.$inferInsert;

// ============================================================================
// DEPENDÊNCIAS (TASKPRED)
// ============================================================================

export const taskPredecessors = mysqlTable("task_predecessors", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  taskId: int("task_id").notNull(),
  predecessorTaskId: int("predecessor_task_id").notNull(),
  predecessorType: varchar("predecessor_type", { length: 32 }).notNull(),
  lagHours: float("lag_hours").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("task_predecessors_project_id_idx").on(table.projectId),
  taskIdIdx: index("task_predecessors_task_id_idx").on(table.taskId),
  predecessorTaskIdIdx: index("task_predecessors_predecessor_task_id_idx").on(table.predecessorTaskId),
}));

export type TaskPredecessor = typeof taskPredecessors.$inferSelect;
export type InsertTaskPredecessor = typeof taskPredecessors.$inferInsert;

// ============================================================================
// RECURSOS (RSRC)
// ============================================================================

export const resources = mysqlTable("resources", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  resourceId: varchar("resource_id", { length: 64 }).notNull(),
  resourceName: varchar("resource_name", { length: 255 }).notNull(),
  resourceShortName: varchar("resource_short_name", { length: 64 }),
  resourceType: varchar("resource_type", { length: 32 }),
  defaultQtyPerHour: float("default_qty_per_hour"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("resources_project_id_idx").on(table.projectId),
  resourceIdIdx: index("resources_resource_id_idx").on(table.resourceId),
}));

export type Resource = typeof resources.$inferSelect;
export type InsertResource = typeof resources.$inferInsert;

// ============================================================================
// ALOCAÇÃO DE RECURSOS EM ATIVIDADES (TASKRSRC)
// ============================================================================

export const taskResources = mysqlTable("task_resources", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  taskId: int("task_id").notNull(),
  resourceId: int("resource_id"),
  targetQuantity: decimal("target_quantity", { precision: 15, scale: 2 }),
  actualRegularQuantity: decimal("actual_regular_quantity", { precision: 15, scale: 2 }),
  remainingQuantity: decimal("remaining_quantity", { precision: 15, scale: 2 }),
  targetCost: decimal("target_cost", { precision: 15, scale: 2 }),
  actualRegularCost: decimal("actual_regular_cost", { precision: 15, scale: 2 }),
  remainingCost: decimal("remaining_cost", { precision: 15, scale: 2 }),
  targetStartDate: date("target_start_date"),
  targetEndDate: date("target_end_date"),
  actualStartDate: date("actual_start_date"),
  actualEndDate: date("actual_end_date"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("task_resources_project_id_idx").on(table.projectId),
  taskIdIdx: index("task_resources_task_id_idx").on(table.taskId),
  resourceIdIdx: index("task_resources_resource_id_idx").on(table.resourceId),
}));

export type TaskResource = typeof taskResources.$inferSelect;
export type InsertTaskResource = typeof taskResources.$inferInsert;

// ============================================================================
// PROGRAMAÇÃO SEMANAL (WEEKLY PLANNING)
// ============================================================================

export const weeklyPlanning = mysqlTable("weekly_planning", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id"),
  projectId: int("project_id").notNull(),
  taskId: int("task_id").notNull(),
  weekStartDate: date("week_start_date").notNull(),
  weekNumber: int("week_number").notNull(),
  contractWeekNumber: int("contract_week_number"),
  plannedQuantity: decimal("planned_quantity", { precision: 15, scale: 2 }),
  actualQuantity: decimal("actual_quantity", { precision: 15, scale: 2 }).default("0"),
  deviation: decimal("deviation", { precision: 15, scale: 2 }),
  status: mysqlEnum("status", ["planned", "in_progress", "completed", "rescheduled"]).default("planned"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("weekly_planning_project_id_idx").on(table.projectId),
  taskIdIdx: index("weekly_planning_task_id_idx").on(table.taskId),
  weekStartDateIdx: index("weekly_planning_week_start_date_idx").on(table.weekStartDate),
  companyIdIdx: index("weekly_planning_company_id_idx").on(table.company_id),
}));

export type WeeklyPlanning = typeof weeklyPlanning.$inferSelect;
export type InsertWeeklyPlanning = typeof weeklyPlanning.$inferInsert;

// ============================================================================
// AVANÇO DIÁRIO (DAILY PROGRESS)
// ============================================================================

export const dailyProgress = mysqlTable("daily_progress", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id"),
  projectId: int("project_id").notNull(),
  taskId: int("task_id").notNull(),
  progressDate: date("progress_date").notNull(),
  dayOfWeek: varchar("day_of_week", { length: 16 }),
  plannedQuantity: decimal("planned_quantity", { precision: 15, scale: 2 }),
  actualQuantity: decimal("actual_quantity", { precision: 15, scale: 2 }).default("0"),
  notes: text("notes"),
  recordedBy: varchar("recorded_by", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("daily_progress_project_id_idx").on(table.projectId),
  taskIdIdx: index("daily_progress_task_id_idx").on(table.taskId),
  progressDateIdx: index("daily_progress_progress_date_idx").on(table.progressDate),
  companyIdIdx: index("daily_progress_company_id_idx").on(table.company_id),
}));

export type DailyProgress = typeof dailyProgress.$inferSelect;
export type InsertDailyProgress = typeof dailyProgress.$inferInsert;

// ============================================================================
// REPLANEJAMENTO (RESCHEDULING)
// ============================================================================

export const rescheduling = mysqlTable("rescheduling", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id"),
  projectId: int("project_id").notNull(),
  taskId: int("task_id").notNull(),
  originalWeekStartDate: date("original_week_start_date").notNull(),
  newWeekStartDate: date("new_week_start_date").notNull(),
  originalPlannedQuantity: decimal("original_planned_quantity", { precision: 15, scale: 2 }),
  newPlannedQuantity: decimal("new_planned_quantity", { precision: 15, scale: 2 }),
  reason: text("reason").notNull(),
  rescheduledBy: varchar("rescheduled_by", { length: 64 }),
  version: int("version").default(1),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("rescheduling_project_id_idx").on(table.projectId),
  taskIdIdx: index("rescheduling_task_id_idx").on(table.taskId),
  companyIdIdx: index("rescheduling_company_id_idx").on(table.company_id),
}));

export type Rescheduling = typeof rescheduling.$inferSelect;
export type InsertRescheduling = typeof rescheduling.$inferInsert;

// ============================================================================
// CURVA S E INDICADORES (S_CURVE)
// ============================================================================

export const sCurveData = mysqlTable("s_curve_data", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id"),
  projectId: int("project_id").notNull(),
  dataDate: date("data_date").notNull(),
  contractWeekNumber: int("contract_week_number"),
  plannedAccumulatedPhysical: decimal("planned_accumulated_physical", { precision: 15, scale: 2 }),
  actualAccumulatedPhysical: decimal("actual_accumulated_physical", { precision: 15, scale: 2 }),
  projectedAccumulatedPhysical: decimal("projected_accumulated_physical", { precision: 15, scale: 2 }),
  plannedAccumulatedFinancial: decimal("planned_accumulated_financial", { precision: 15, scale: 2 }),
  actualAccumulatedFinancial: decimal("actual_accumulated_financial", { precision: 15, scale: 2 }),
  projectedAccumulatedFinancial: decimal("projected_accumulated_financial", { precision: 15, scale: 2 }),
  iprog: float("iprog"),
  icprog: float("icprog"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("s_curve_data_project_id_idx").on(table.projectId),
  dataDateIdx: index("s_curve_data_data_date_idx").on(table.dataDate),
  companyIdIdx: index("s_curve_data_company_id_idx").on(table.company_id),
}));

export type SCurveData = typeof sCurveData.$inferSelect;
export type InsertSCurveData = typeof sCurveData.$inferInsert;

// ============================================================================
// FERIADOS (HOLIDAYS)
// ============================================================================

export const holidays = mysqlTable("holidays", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  holidayDate: date("holiday_date").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("holidays_project_id_idx").on(table.projectId),
  holidayDateIdx: index("holidays_holiday_date_idx").on(table.holidayDate),
}));

export type Holiday = typeof holidays.$inferSelect;
export type InsertHoliday = typeof holidays.$inferInsert;

// ============================================================================
// ATIVIDADES EXCLUÍDAS (EXCLUDED_TASKS)
// ============================================================================

export const excludedTasks = mysqlTable("excluded_tasks", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id"),
  projectId: int("project_id").notNull(),
  taskId: int("task_id").notNull(),
  excludedAt: timestamp("excluded_at").defaultNow().notNull(),
  excludedBy: varchar("excluded_by", { length: 64 }),
  reason: text("reason"),
  originalStartDate: date("original_start_date"),
  originalEndDate: date("original_end_date"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  projectIdIdx: index("excluded_tasks_project_id_idx").on(table.projectId),
  taskIdIdx: index("excluded_tasks_task_id_idx").on(table.taskId),
  companyIdIdx: index("excluded_tasks_company_id_idx").on(table.company_id),
}));

export type ExcludedTask = typeof excludedTasks.$inferSelect;
export type InsertExcludedTask = typeof excludedTasks.$inferInsert;

// ============================================================================
// VALORES MENSAIS DA EAP (ESTRUTURA ANALITICA DO PROJETO)
// ============================================================================

export const eapMonthlyValues = mysqlTable("eap_monthly_values", {
  id: int("id").autoincrement().primaryKey(),
  company_id: int("company_id").notNull(),
  contract_id: int("contract_id").notNull(),
  task_id: int("task_id").notNull(),
  reference_month: varchar("reference_month", { length: 20 }).notNull(),
  month_year: date("month_year").notNull(),
  financial_value: decimal("financial_value", { precision: 15, scale: 2 }).default("0"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  companyIdIdx: index("eap_company_id_idx").on(table.company_id),
  contractIdIdx: index("eap_contract_id_idx").on(table.contract_id),
  taskIdIdx: index("eap_task_id_idx").on(table.task_id),
  taskMonthIdx: index("eap_task_month_idx").on(table.task_id, table.reference_month),
}));

export type EapMonthlyValues = typeof eapMonthlyValues.$inferSelect;
export type InsertEapMonthlyValues = typeof eapMonthlyValues.$inferInsert;

// ============================================================================
// COMENTÁRIOS DAS TAREFAS (TASK COMMENTS)
// ============================================================================

export const taskComments = mysqlTable("task_comments", {
  id: int("id").autoincrement().primaryKey(),
  task_id: int("task_id").notNull(),
  company_id: int("company_id").notNull(),
  contract_id: int("contract_id").notNull(),
  user_name: varchar("user_name", { length: 255 }).notNull(),
  user_email: varchar("user_email", { length: 255 }),
  comment: text("comment").notNull(),
  mentions: text("mentions"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  taskIdIdx: index("task_comments_task_id_idx").on(table.task_id),
  companyIdIdx: index("task_comments_company_id_idx").on(table.company_id),
  createdAtIdx: index("task_comments_created_at_idx").on(table.created_at),
}));

export type TaskComment = typeof taskComments.$inferSelect;
export type InsertTaskComment = typeof taskComments.$inferInsert;

// ============================================================================
// NOTIFICAÇÕES (NOTIFICATIONS)
// ============================================================================

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  user_id: int("user_id").notNull(),
  task_id: int("task_id").notNull(),
  notification_type: mysqlEnum("notification_type", ["mention", "comment", "status_change"]).default("mention"),
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  read_at: timestamp("read_at"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
  userIdIdx: index("notifications_user_id_idx").on(table.user_id),
  taskIdIdx: index("notifications_task_id_idx").on(table.task_id),
  userReadIdx: index("notifications_user_read_idx").on(table.user_id, table.read_at),
}));

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;