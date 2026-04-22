import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { getLatestProject } from "./dbHelpers";
import {
  tasks,
  weeklyPlanning,
  excludedTasks,
  dailyProgress,
  rescheduling,
  sCurveData,
  xerImports,
  contracts,
} from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";

const adminRouter = router({
  /**
   * Resetar todos os dados do projeto (tasks, weekly_planning, excluded_tasks, etc)
   * Mantém a configuração do contrato (contract_config) e os projetos (projects)
   */
  resetProjectData: protectedProcedure
    .input(
      z.object({
        confirmReset: z.boolean().default(false),
      })
    )
    .mutation(async ({ input, ctx }) => {
      // Verificar se é admin ou superadmin
      if (ctx.user?.role !== "admin" && ctx.user?.role !== "superadmin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Apenas administradores podem resetar os dados",
        });
      }

      if (!input.confirmReset) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Confirme o reset passando confirmReset=true",
        });
      }

      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      // Usar company_id do usuário logado
      const companyId = ctx.user.company_id;
      if (!companyId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      // Verificar se o contrato da empresa existe
      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (contract.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Nenhum contrato encontrado para esta empresa",
        });
      }

      console.log("[ADMIN] Iniciando reset dos dados para companyId:", companyId);
      console.log("[ADMIN] Usuário:", ctx.user.email, "Role:", ctx.user.role);

      try {
        // Contar registros antes do reset (apenas da empresa)
        const tasksCount = await db.select({ count: sql<number>`count(*)` }).from(tasks).where(eq(tasks.company_id, companyId));
        const weeklyCount = await db.select({ count: sql<number>`count(*)` }).from(weeklyPlanning).where(eq(weeklyPlanning.company_id, companyId));
        const excludedCount = await db.select({ count: sql<number>`count(*)` }).from(excludedTasks).where(eq(excludedTasks.company_id, companyId));
        const dailyCount = await db.select({ count: sql<number>`count(*)` }).from(dailyProgress).where(eq(dailyProgress.company_id, companyId));
        const reschedulingCount = await db.select({ count: sql<number>`count(*)` }).from(rescheduling).where(eq(rescheduling.company_id, companyId));
        const sCurveCount = await db.select({ count: sql<number>`count(*)` }).from(sCurveData).where(eq(sCurveData.company_id, companyId));
        const xerImportsCount = await db.select({ count: sql<number>`count(*)` }).from(xerImports).where(eq(xerImports.company_id, companyId));

        console.log("[ADMIN] Registros encontrados para empresa", companyId, ":", {
          tasks: tasksCount[0]?.count || 0,
          weekly: weeklyCount[0]?.count || 0,
          excluded: excludedCount[0]?.count || 0,
          daily: dailyCount[0]?.count || 0,
          rescheduling: reschedulingCount[0]?.count || 0,
          sCurve: sCurveCount[0]?.count || 0,
          xerImports: xerImportsCount[0]?.count || 0,
        });

        // Deletar registros (apenas da empresa)
        await db.delete(tasks).where(eq(tasks.company_id, companyId));
        console.log("[ADMIN] Tasks deletadas para empresa", companyId);

        await db.delete(weeklyPlanning).where(eq(weeklyPlanning.company_id, companyId));
        console.log("[ADMIN] Weekly planning deletado para empresa", companyId);

        await db.delete(excludedTasks).where(eq(excludedTasks.company_id, companyId));
        console.log("[ADMIN] Excluded tasks deletadas para empresa", companyId);

        await db.delete(dailyProgress).where(eq(dailyProgress.company_id, companyId));
        console.log("[ADMIN] Daily progress deletado para empresa", companyId);

        await db.delete(rescheduling).where(eq(rescheduling.company_id, companyId));
        console.log("[ADMIN] Rescheduling deletado para empresa", companyId);

        await db.delete(sCurveData).where(eq(sCurveData.company_id, companyId));
        console.log("[ADMIN] S-Curve data deletada para empresa", companyId);

        await db.delete(xerImports).where(eq(xerImports.company_id, companyId));
        console.log("[ADMIN] Xer imports deletados para empresa", companyId);

        console.log("[ADMIN] Reset concluído com sucesso para empresa", companyId);

        return {
          success: true,
          message: `Dados da empresa resetados com sucesso`,
          deleted: {
            tasks: tasksCount[0]?.count || 0,
            weekly: weeklyCount[0]?.count || 0,
            excluded: excludedCount[0]?.count || 0,
            daily: dailyCount[0]?.count || 0,
            rescheduling: reschedulingCount[0]?.count || 0,
            sCurve: sCurveCount[0]?.count || 0,
            xerImports: xerImportsCount[0]?.count || 0,
          },
        };
      } catch (error) {
        console.error("[ADMIN] Erro ao resetar dados:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao resetar dados: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Verificar se há dados carregados
   */
  checkDataStatus: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const companyId = ctx.user.company_id;
      if (!companyId) {
        return { hasData: false, counts: {} };
      }

      const tasksCount = await db.select({ count: sql<number>`count(*)` }).from(tasks).where(eq(tasks.company_id, companyId));
      const weeklyCount = await db.select({ count: sql<number>`count(*)` }).from(weeklyPlanning).where(eq(weeklyPlanning.company_id, companyId));
      
      const hasData = (tasksCount[0]?.count || 0) > 0;

      return {
        hasData,
        counts: {
          tasks: tasksCount[0]?.count || 0,
          weekly: weeklyCount[0]?.count || 0,
        },
      };
    }),
});

export { adminRouter };