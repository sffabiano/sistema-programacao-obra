import { and, eq, gte, lte, desc } from "drizzle-orm";
import { getDb } from "./db";
import {
  projects,
  tasks,
  taskResources,
  wbs,
  weeklyPlanning,
  dailyProgress,
  sCurveData,
  contractConfig,
  xerImports,
} from "../drizzle/schema";

/**
 * Obter configuração do contrato
 */
export async function getContractConfig() {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select().from(contractConfig).limit(1);
  return result.length > 0 ? result[0] : null;
}

/**
 * Atualizar ou criar configuração do contrato
 */
export async function upsertContractConfig(data: {
  contractSignatureDate: Date;
  totalContractValue: string;
  totalScheduledPoints: string;
  valuePerPoint: string;
}) {
  const db = await getDb();
  if (!db) return null;

  const existing = await db.select().from(contractConfig).limit(1);

  if (existing.length > 0) {
    await db.update(contractConfig).set(data);
    return existing[0];
  } else {
    const result = await db.insert(contractConfig).values(data);
    return data;
  }
}

/**
 * Obter semana do contrato baseado na data
 */
export async function getContractWeek(date: Date): Promise<number | null> {
  const config = await getContractConfig();
  if (!config) return null;

  const signatureDate = new Date(config.contractSignatureDate);
  const diffTime = date.getTime() - signatureDate.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  const weekNumber = Math.floor(diffDays / 7) + 1;

  return weekNumber;
}

/**
 * Obter projeto mais recente
 */
export async function getLatestProject() {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select()
    .from(projects)
    .orderBy(desc(projects.createdAt))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

/**
 * Obter atividades de um projeto com filtros opcionais
 */
export async function getProjectTasks(
  projectId: number,
  filters?: {
    wbsId?: number;
    statusCode?: string;
    startDate?: Date;
    endDate?: Date;
  }
) {
  const db = await getDb();
  if (!db) return [];

  const conditions: any[] = [eq(tasks.projectId, projectId)];

  if (filters?.wbsId) {
    conditions.push(eq(tasks.wbsId, filters.wbsId));
  }

  if (filters?.statusCode) {
    conditions.push(eq(tasks.statusCode, filters.statusCode));
  }

  if (filters?.startDate && filters?.endDate) {
    conditions.push(
      and(
        gte(tasks.targetStartDate, filters.startDate),
        lte(tasks.targetEndDate, filters.endDate)
      )
    );
  }

  return await db.select().from(tasks).where(and(...conditions));
}

/**
 * Obter WBS (fases) de um projeto
 */
export async function getProjectWbs(projectId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db.select().from(wbs).where(eq(wbs.projectId, projectId));
}

/**
 * Obter custos e quantidades de uma atividade
 */
export async function getTaskResourcesSummary(taskId: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select()
    .from(taskResources)
    .where(eq(taskResources.taskId, taskId));

  if (result.length === 0) return null;

  let totalTargetQuantity = 0;
  let totalActualQuantity = 0;
  let totalTargetCost = 0;
  let totalActualCost = 0;

  for (const tr of result) {
    if (tr.targetQuantity) totalTargetQuantity += parseFloat(tr.targetQuantity);
    if (tr.actualRegularQuantity)
      totalActualQuantity += parseFloat(tr.actualRegularQuantity);
    if (tr.targetCost) totalTargetCost += parseFloat(tr.targetCost);
    if (tr.actualRegularCost)
      totalActualCost += parseFloat(tr.actualRegularCost);
  }

  return {
    totalTargetQuantity,
    totalActualQuantity,
    totalTargetCost,
    totalActualCost,
    resourceCount: result.length,
  };
}

/**
 * Obter programação semanal de um projeto
 */
export async function getWeeklyPlanning(
  projectId: number,
  weekStartDate?: Date,
  weekEndDate?: Date
) {
  const db = await getDb();
  if (!db) return [];

  const conditions: any[] = [eq(weeklyPlanning.projectId, projectId)];

  if (weekStartDate && weekEndDate) {
    conditions.push(
      and(
        gte(weeklyPlanning.weekStartDate, weekStartDate),
        lte(weeklyPlanning.weekStartDate, weekEndDate)
      )
    );
  }

  return await db
    .select()
    .from(weeklyPlanning)
    .where(and(...conditions));
}

/**
 * Obter avanço diário de uma atividade
 */
export async function getTaskDailyProgress(
  taskId: number,
  startDate?: Date,
  endDate?: Date
) {
  const db = await getDb();
  if (!db) return [];

  const conditions: any[] = [eq(dailyProgress.taskId, taskId)];

  if (startDate && endDate) {
    conditions.push(
      and(
        gte(dailyProgress.progressDate, startDate),
        lte(dailyProgress.progressDate, endDate)
      )
    );
  }

  return await db
    .select()
    .from(dailyProgress)
    .where(and(...conditions));
}

/**
 * Obter dados de Curva S de um projeto
 */
export async function getProjectSCurveData(
  projectId: number,
  startDate?: Date,
  endDate?: Date
) {
  const db = await getDb();
  if (!db) return [];

  const conditions: any[] = [eq(sCurveData.projectId, projectId)];

  if (startDate && endDate) {
    conditions.push(
      and(
        gte(sCurveData.dataDate, startDate),
        lte(sCurveData.dataDate, endDate)
      )
    );
  }

  return await db
    .select()
    .from(sCurveData)
    .where(and(...conditions))
    .orderBy(sCurveData.dataDate);
}

/**
 * Obter histórico de importações
 */
export async function getImportHistory() {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select()
    .from(xerImports)
    .orderBy(desc(xerImports.importedAt));
}

/**
 * Calcular semanas do contrato entre duas datas
 */
export async function getContractWeekRange(
  startDate: Date,
  endDate: Date
): Promise<number[]> {
  const config = await getContractConfig();
  if (!config) return [];

  const weeks: number[] = [];
  const signatureDate = new Date(config.contractSignatureDate);

  let currentDate = new Date(startDate);
  while (currentDate <= endDate) {
    const diffTime = currentDate.getTime() - signatureDate.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const weekNumber = Math.floor(diffDays / 7) + 1;

    if (!weeks.includes(weekNumber)) {
      weeks.push(weekNumber);
    }

    currentDate.setDate(currentDate.getDate() + 1);
  }

  return weeks.sort((a, b) => a - b);
}
