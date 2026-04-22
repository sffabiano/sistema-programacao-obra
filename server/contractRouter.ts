import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { contracts } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";

const contractRouter = router({
  /**
   * Obter configuração do contrato da empresa atual
   */
  getConfig: protectedProcedure
    .query(async ({ ctx }) => {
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
        return null;
      }

      return contract[0];
    }),

  /**
   * Atualizar ou criar configuração do contrato
   */
  updateConfig: protectedProcedure
    .input(
      z.object({
        contractSignatureDate: z.date(),
        totalContractValue: z.string(),
        totalScheduledPoints: z.string(),
        contractNumber: z.string().optional(),
        projectId: z.string().optional(),
        projectName: z.string().optional(),
        planStartDate: z.date().optional(),
        planEndDate: z.date().optional(),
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

      // Verificar permissão (admin ou superadmin)
      if (ctx.user?.role !== "admin" && ctx.user?.role !== "superadmin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Apenas administradores podem configurar o contrato",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      const totalContractValue = parseFloat(input.totalContractValue);
      const totalScheduledPoints = parseFloat(input.totalScheduledPoints);
      const valuePerPoint = totalContractValue / totalScheduledPoints;

      // Verificar se já existe contrato
      const existing = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (existing.length > 0) {
        // Atualizar
        await db
          .update(contracts)
          .set({
            contract_signature_date: input.contractSignatureDate,
            total_contract_value: totalContractValue,
            total_scheduled_points: totalScheduledPoints,
            value_per_point: valuePerPoint,
            contract_number: input.contractNumber || existing[0].contract_number,
            project_id: input.projectId || existing[0].project_id,
            project_name: input.projectName || existing[0].project_name,
            plan_start_date: input.planStartDate || existing[0].plan_start_date,
            plan_end_date: input.planEndDate || existing[0].plan_end_date,
            status: "active",
            updated_at: new Date(),
          })
          .where(eq(contracts.company_id, companyId));
      } else {
        // Criar
        await db.insert(contracts).values({
          company_id: companyId,
          contract_signature_date: input.contractSignatureDate,
          total_contract_value: totalContractValue,
          total_scheduled_points: totalScheduledPoints,
          value_per_point: valuePerPoint,
          contract_number: input.contractNumber || null,
          project_id: input.projectId || null,
          project_name: input.projectName || null,
          plan_start_date: input.planStartDate || null,
          plan_end_date: input.planEndDate || null,
          status: "active",
          created_by: ctx.user.id,
          created_at: new Date(),
          updated_at: new Date(),
        });
      }

      return {
        success: true,
        message: "Configuração salva com sucesso",
        valuePerPoint,
      };
    }),

  /**
   * Listar importações da empresa
   */
  listImports: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        return [];
      }

      const { xerImports } = await import("../drizzle/schema");
      const imports = await db
        .select()
        .from(xerImports)
        .where(eq(xerImports.company_id, companyId))
        .orderBy(xerImports.importedAt, "desc");

      return imports;
    }),

  /**
   * Criar projeto (legado - manter para compatibilidade)
   */
  createProject: protectedProcedure
    .input(
      z.object({
        projectName: z.string(),
        projectId: z.string(),
        planStartDate: z.date(),
        planEndDate: z.date(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      // Redirecionar para updateConfig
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

      // Verificar se já existe contrato
      const existing = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(contracts)
          .set({
            project_id: input.projectId,
            project_name: input.projectName,
            plan_start_date: input.planStartDate,
            plan_end_date: input.planEndDate,
            updated_at: new Date(),
          })
          .where(eq(contracts.company_id, companyId));
      } else {
        // Criar contrato básico
        await db.insert(contracts).values({
          company_id: companyId,
          contract_signature_date: new Date(),
          total_contract_value: 0,
          total_scheduled_points: 0,
          value_per_point: 0,
          project_id: input.projectId,
          project_name: input.projectName,
          plan_start_date: input.planStartDate,
          plan_end_date: input.planEndDate,
          status: "draft",
          created_by: ctx.user.id,
          created_at: new Date(),
          updated_at: new Date(),
        });
      }

      return {
        success: true,
        message: "Projeto criado com sucesso",
      };
    }),
});

export { contractRouter };