import { createHash } from "crypto";
import { readFileSync } from "fs";
import { getDb } from "./db";
import {
  contractConfig,
  dailyProgress,
  projects,
  rescheduling,
  resources,
  sCurveData,
  taskPredecessors,
  taskResources,
  tasks,
  wbs,
  weeklyPlanning,
  xerImports,
} from "../drizzle/schema";
import { XerData, XerParser, validateXerData } from "./xerParser";
import { eq } from "drizzle-orm";

/**
 * Calcular hash SHA-256 de arquivo para detecção de duplicatas
 */
function calculateFileHash(filePath: string): string {
  const fileBuffer = readFileSync(filePath);
  return createHash("sha256").update(fileBuffer).digest("hex");
}

/**
 * Importador XER para banco de dados
 */
export class XerImporter {
  /**
   * Importar arquivo XER completo
   */
  async importXer(
    filePath: string,
    fileName: string,
    importedBy?: string,
    notes?: string
  ): Promise<{ success: boolean; xerImportId?: number; errors: string[] }> {
    const db = await getDb();
    if (!db) {
      return {
        success: false,
        errors: ["Banco de dados não disponível"],
      };
    }

    try {
      // 1. Calcular hash do arquivo
      const fileHash = calculateFileHash(filePath);

      // 2. Verificar se arquivo já foi importado
      const existingImport = await db
        .select()
        .from(xerImports)
        .where(eq(xerImports.fileHash, fileHash))
        .limit(1);

      if (existingImport.length > 0) {
        return {
          success: false,
          errors: [
            `Arquivo já foi importado em ${existingImport[0].importedAt}`,
          ],
        };
      }

      // 3. Parse do arquivo XER
      const parser = new XerParser();
      const xerData = await parser.parse(filePath);

      // 4. Validar dados
      const validationErrors = validateXerData(xerData);
      if (validationErrors.length > 0) {
        return {
          success: false,
          errors: validationErrors,
        };
      }

      // 5. Inserir registro de importação
      const importResult = await db.insert(xerImports).values({
        fileName,
        fileHash,
        version: 1,
        projectId: xerData.project.projectId,
        projectName: xerData.project.projectName,
        projectStartDate: xerData.project.planStartDate,
        projectEndDate: xerData.project.planEndDate,
        totalActivities: xerData.tasks.length,
        totalResources: xerData.resources.length,
        importedBy,
        notes,
      });

      const xerImportId = (importResult as any).insertId;

      // 6. Inserir projeto
      const projectResult = await db.insert(projects).values({
        xerImportId,
        projectId: xerData.project.projectId,
        projectName: xerData.project.projectName,
        projectShortName: xerData.project.projectShortName,
        planStartDate: xerData.project.planStartDate,
        planEndDate: xerData.project.planEndDate,
        scheduledEndDate: xerData.project.scheduledEndDate,
        calendarId: xerData.project.calendarId,
        criticalDurationHours: xerData.project.criticalDurationHours,
      });

      const projectDbId = (projectResult as any).insertId;

      // 7. Inserir WBS (fases) com cálculo de hierarquia
      const wbsMap = new Map<string, number>();
      for (const wbsItem of xerData.wbs) {
        const level = wbsItem.parentWbsId
          ? (wbsMap.get(wbsItem.parentWbsId) || 0) + 1
          : 0;

        const wbsResult = await db.insert(wbs).values({
          projectId: projectDbId,
          wbsId: wbsItem.wbsId,
          wbsName: wbsItem.wbsName,
          wbsShortName: wbsItem.wbsShortName,
          parentWbsId: wbsItem.parentWbsId,
          phaseId: wbsItem.phaseId,
          sequenceNumber: wbsItem.sequenceNumber,
          statusCode: wbsItem.statusCode,
          level,
        });

        wbsMap.set(wbsItem.wbsId, (wbsResult as any).insertId);
      }

      // 8. Inserir recursos
      const resourceMap = new Map<string, number>();
      for (const resource of xerData.resources) {
        const resourceResult = await db.insert(resources).values({
          projectId: projectDbId,
          resourceId: resource.resourceId,
          resourceName: resource.resourceName,
          resourceShortName: resource.resourceShortName,
          resourceType: resource.resourceType,
          defaultQtyPerHour: resource.defaultQtyPerHour,
        });

        resourceMap.set(resource.resourceId, (resourceResult as any).insertId);
      }

      // 9. Inserir atividades
      const taskMap = new Map<string, number>();
      for (const task of xerData.tasks) {
        const taskResult = await db.insert(tasks).values({
          projectId: projectDbId,
          wbsId: task.wbsId ? wbsMap.get(task.wbsId) : undefined,
          taskId: task.taskId,
          taskCode: task.taskCode,
          taskName: task.taskName,
          taskType: task.taskType,
          durationType: task.durationType,
          statusCode: task.statusCode,
          physicalCompletePct: task.physicalCompletePct,
          targetStartDate: task.targetStartDate,
          targetEndDate: task.targetEndDate,
          earlyStartDate: task.earlyStartDate,
          earlyEndDate: task.earlyEndDate,
          lateStartDate: task.lateStartDate,
          lateEndDate: task.lateEndDate,
          actualStartDate: task.actualStartDate,
          actualEndDate: task.actualEndDate,
          remainingDurationHours: task.remainingDurationHours,
          totalFloatHours: task.totalFloatHours,
          freeFloatHours: task.freeFloatHours,
          priorityType: task.priorityType,
          constraintType: task.constraintType,
          constraintDate: task.constraintDate,
          drivingPathFlag: task.drivingPathFlag,
        });

        taskMap.set(task.taskId, (taskResult as any).insertId);
      }

      // 10. Inserir dependências
      for (const pred of xerData.taskPredecessors) {
        const taskId = taskMap.get(pred.taskId);
        const predecessorTaskId = taskMap.get(pred.predecessorTaskId);

        if (taskId && predecessorTaskId) {
          await db.insert(taskPredecessors).values({
            projectId: projectDbId,
            taskId,
            predecessorTaskId,
            predecessorType: pred.predecessorType,
            lagHours: pred.lagHours,
          });
        }
      }

      // 11. Inserir alocação de recursos
      for (const taskRes of xerData.taskResources) {
        const taskId = taskMap.get(taskRes.taskId);
        const resourceId = taskRes.resourceId
          ? resourceMap.get(taskRes.resourceId)
          : undefined;

        if (taskId) {
          await db.insert(taskResources).values({
            projectId: projectDbId,
            taskId,
            resourceId,
            targetQuantity: taskRes.targetQuantity?.toString(),
            actualRegularQuantity: taskRes.actualRegularQuantity?.toString(),
            remainingQuantity: taskRes.remainingQuantity?.toString(),
            targetCost: taskRes.targetCost?.toString(),
            actualRegularCost: taskRes.actualRegularCost?.toString(),
            remainingCost: taskRes.remainingCost?.toString(),
            targetStartDate: taskRes.targetStartDate,
            targetEndDate: taskRes.targetEndDate,
            actualStartDate: taskRes.actualStartDate,
            actualEndDate: taskRes.actualEndDate,
          });
        }
      }

      return {
        success: true,
        xerImportId,
        errors: [],
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        errors: [`Erro ao importar XER: ${errorMessage}`],
      };
    }
  }

  /**
   * Obter informações de uma importação
   */
  async getImportInfo(xerImportId: number) {
    const db = await getDb();
    if (!db) return null;

    const result = await db
      .select()
      .from(xerImports)
      .where(eq(xerImports.id, xerImportId))
      .limit(1);

    return result.length > 0 ? result[0] : null;
  }

  /**
   * Listar todas as importações
   */
  async listImports() {
    const db = await getDb();
    if (!db) return [];

    return await db.select().from(xerImports);
  }
}
