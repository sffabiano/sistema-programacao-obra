import { tasks, xerImports, contracts, eapMonthlyValues } from "../drizzle/schema";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { TRPCError } from "@trpc/server";
import { eq, and } from "drizzle-orm";
import { ExcelParser } from "./excelParser";
import { EAPExcelParser } from "./eapExcelParser";
import crypto from "crypto";

const reindexRouter = router({
  /**
   * Importar dados de reindexação via Excel (Primavera)
   */
  importReindexData: protectedProcedure
    .input(
      z.object({
        fileName: z.string(),
        filePath: z.string(),
        fileContent: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      // Buscar contrato ativo da empresa
      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (contract.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nenhum contrato encontrado para esta empresa. Configure o contrato primeiro.",
        });
      }

      const activeContract = contract[0];
      const projectId = activeContract.id;

      try {
        // Parsear arquivo Excel
        if (!input.fileContent) {
          throw new Error("Conteúdo do arquivo não fornecido");
        }

        // Converter string base64 para Buffer
        const buffer = Buffer.from(input.fileContent, "base64");
        const excelRows = ExcelParser.parseExcelBuffer(buffer);
        
        if (excelRows.length === 0) {
          throw new Error("Nenhuma tarefa válida encontrada no arquivo");
        }

        console.log(`[REINDEX] Encontradas ${excelRows.length} linhas no Excel para empresa ${companyId}`);

        // Processar cada linha do Excel e salvar no banco
        let insertedCount = 0;
        let updatedCount = 0;
        let skippedCount = 0;
        let hierarchyCount = 0;
        let tipoCount = 0;

        for (const row of excelRows) {
          // Verificar se é uma atividade válida
          if (!row.activityId || !row.activityName) {
            skippedCount++;
            continue;
          }

          // Verificar se task já existe
          const existingTask = await db
            .select()
            .from(tasks)
            .where(
              and(
                eq(tasks.taskCode, row.activityId),
                eq(tasks.company_id, companyId)
              )
            )
            .limit(1);
          
          // CORREÇÃO CRÍTICA: Usar as datas corretas
          // targetStartDate/targetEndDate = Datas do Cronograma Atual (scheduled)
          // baselineStartDate/baselineEndDate = Datas da Linha de Base (baseline)
          const taskData = {
            company_id: companyId,
            contract_id: activeContract.id,
            projectId: projectId,
            taskId: row.activityId,
            taskCode: row.activityId,
            taskName: row.activityName,
            statusCode: row.activityStatus || null,
            physicalCompletePct: row.nonlaborUnitsPercentComplete || 0,
            // DATAS DO CRONOGRAMA ATUAL (Usadas na programação)
            targetStartDate: row.scheduledStartDate ? new Date(row.scheduledStartDate) : null,
            targetEndDate: row.scheduledFinishDate ? new Date(row.scheduledFinishDate) : null,
            // DATAS DA LINHA DE BASE (Para alertas futuros)
            baselineStartDate: row.baselineStartDate ? new Date(row.baselineStartDate) : null,
            baselineEndDate: row.baselineFinishDate ? new Date(row.baselineFinishDate) : null,
            // DATAS REAIS (Actual)
            actualStartDate: row.scheduledStartDate ? new Date(row.scheduledStartDate) : null,
            actualEndDate: row.scheduledFinishDate ? new Date(row.scheduledFinishDate) : null,
            budgeted_points: row.budgetedNonlaborUnits || 0,
            actual_points: row.actualNonlaborUnits || 0,
            qty_eap: row.qtyEap || null,
            area: row.area || null,
            discipline: row.discipline || null,
            sub_discipline: row.subDiscipline || null,
            wbs_path: row.wbsPath || null,
            tipo: row.tipo || null,
            updatedAt: new Date(),
          };

          if (row.area) {
            hierarchyCount++;
          }
          
          if (row.tipo) {
            tipoCount++;
            if (tipoCount <= 30) {
              console.log(`[REINDEX] ✅ Atividade ${row.activityId} - TIPO: ${row.tipo}`);
            }
          }

          if (existingTask.length > 0) {
            await db
              .update(tasks)
              .set(taskData)
              .where(
                and(
                  eq(tasks.taskCode, row.activityId),
                  eq(tasks.company_id, companyId)
                )
              );
            updatedCount++;
          } else {
            await db.insert(tasks).values({
              ...taskData,
              createdAt: new Date(),
            });
            insertedCount++;
          }
        }

        // Registrar importação no histórico
        const fileHash = crypto.createHash("sha256").update(input.fileContent).digest("hex");
        
        await db.insert(xerImports).values({
          company_id: companyId,
          fileName: input.fileName,
          fileHash: fileHash,
          version: 1,
          projectId: projectId.toString(),
          totalActivities: insertedCount + updatedCount,
          importedBy: ctx.user?.openId,
          importedAt: new Date(),
          notes: input.notes || `Importação da semana de ${new Date().toLocaleDateString()}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        console.log(`[REINDEX] ========== RESUMO ==========`);
        console.log(`[REINDEX] Inseridas: ${insertedCount}`);
        console.log(`[REINDEX] Atualizadas: ${updatedCount}`);
        console.log(`[REINDEX] Ignoradas: ${skippedCount}`);
        console.log(`[REINDEX] Atividades com ÁREA: ${hierarchyCount}`);
        console.log(`[REINDEX] Atividades com TIPO: ${tipoCount}`);

        return {
          success: true,
          message: `${insertedCount} inseridas, ${updatedCount} atualizadas. Áreas: ${hierarchyCount}, Tipos: ${tipoCount}`,
          taskCount: insertedCount + updatedCount,
          inserted: insertedCount,
          updated: updatedCount,
          hierarchyCount: hierarchyCount,
          tipoCount: tipoCount,
        };
      } catch (error) {
        console.error("Erro detalhado na reindexação:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao importar dados: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Importar dados da EAP
   */
  importEAPData: protectedProcedure
    .input(
      z.object({
        fileName: z.string(),
        filePath: z.string(),
        fileContent: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (contract.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nenhum contrato encontrado para esta empresa",
        });
      }

      const activeContract = contract[0];
      const contractId = activeContract.id;

      try {
        if (!input.fileContent) {
          throw new Error("Conteúdo do arquivo não fornecido");
        }

        const buffer = Buffer.from(input.fileContent, "base64");
        const eapRows = EAPExcelParser.parseExcelBuffer(buffer);
        
        if (eapRows.length === 0) {
          throw new Error("Nenhum dado EAP válido encontrado no arquivo");
        }

        console.log(`[EAP_IMPORT] Encontradas ${eapRows.length} atividades EAP`);

        let updatedCount = 0;
        let notFoundCount = 0;

        const allTasks = await db
          .select()
          .from(tasks)
          .where(
            and(
              eq(tasks.company_id, companyId),
              eq(tasks.contract_id, contractId)
            )
          );

        const taskMap = new Map<string, typeof allTasks[0]>();
        for (const task of allTasks) {
          if (task.taskCode) {
            taskMap.set(task.taskCode.trim(), task);
            taskMap.set(task.taskCode.trim().toUpperCase(), task);
          }
        }

        for (const eapRow of eapRows) {
          const cleanActivityId = eapRow.activityId.trim();
          const task = taskMap.get(cleanActivityId) || taskMap.get(cleanActivityId.toUpperCase());
          
          if (!task) {
            console.log(`[EAP_IMPORT] ❌ Atividade não encontrada: "${cleanActivityId}"`);
            notFoundCount++;
            continue;
          }

          await db
            .delete(eapMonthlyValues)
            .where(
              and(
                eq(eapMonthlyValues.task_id, task.id),
                eq(eapMonthlyValues.company_id, companyId)
              )
            );

          for (const [monthKey, value] of eapRow.monthlyValues) {
            let monthDate = null;
            const monthMatch = monthKey.match(/^([a-z]{3})-(\d{4})$/);
            if (monthMatch) {
              const months: { [key: string]: number } = {
                'jan': 0, 'fev': 1, 'mar': 2, 'abr': 3, 'mai': 4, 'jun': 5,
                'jul': 6, 'ago': 7, 'set': 8, 'out': 9, 'nov': 10, 'dez': 11
              };
              const month = months[monthMatch[1].toLowerCase()];
              if (month !== undefined) {
                monthDate = new Date(parseInt(monthMatch[2]), month, 1);
              }
            }

            await db.insert(eapMonthlyValues).values({
              company_id: companyId,
              contract_id: contractId,
              task_id: task.id,
              reference_month: monthKey,
              month_year: monthDate,
              financial_value: value,
              created_at: new Date(),
              updated_at: new Date(),
            });
          }
          updatedCount++;
        }

        console.log(`[EAP_IMPORT] Atualizadas: ${updatedCount}, Não encontradas: ${notFoundCount}`);

        return {
          success: true,
          message: `${updatedCount} atividades EAP atualizadas, ${notFoundCount} não encontradas`,
          updated: updatedCount,
          notFound: notFoundCount,
        };
      } catch (error) {
        console.error("Erro na importação EAP:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao importar dados EAP: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Obter histórico de reindexações
   */
  getReindexHistory: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) {
        return [];
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        return [];
      }

      const history = await db
        .select()
        .from(xerImports)
        .where(eq(xerImports.company_id, companyId))
        .orderBy(xerImports.importedAt, "desc");

      return history;
    }),

  /**
   * Restaurar versão
   */
  restoreVersion: protectedProcedure
    .input(z.object({ versionId: z.number() }))
    .mutation(async () => {
      return { success: true, message: "Funcionalidade em desenvolvimento" };
    }),

  /**
   * Comparar versões
   */
  compareVersions: protectedProcedure
    .input(z.object({ version1Id: z.number(), version2Id: z.number() }))
    .query(async () => {
      return {
        newTasks: [],
        modifiedTasks: [],
        deletedTasks: [],
        summary: { newCount: 0, modifiedCount: 0, deletedCount: 0 },
      };
    }),

  /**
   * Gerar relatório
   */
  generateChangeReport: protectedProcedure
    .input(z.object({ fromVersion: z.number(), toVersion: z.number() }))
    .query(async () => {
      return {
        title: "Relatório de Mudanças",
        fromVersion: 0,
        toVersion: 0,
        generatedAt: new Date(),
        changes: { newTasks: 0, modifiedTasks: 0, deletedTasks: 0, details: [] },
      };
    }),
});

export { reindexRouter };