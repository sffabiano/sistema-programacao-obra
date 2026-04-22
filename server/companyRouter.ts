import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { companies, contracts } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq, desc, sql } from "drizzle-orm";

const companyRouter = router({
  /**
   * Listar todas as empresas (SuperAdmin apenas)
   */
  listCompanies: protectedProcedure
    .input(
      z.object({
        page: z.number().default(1),
        limit: z.number().default(50),
        search: z.string().optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      if (ctx.user?.role !== "superadmin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Apenas superadministradores podem listar empresas",
        });
      }

      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const offset = (input.page - 1) * input.limit;

      let query = db.select().from(companies);

      if (input.search) {
        query = query.where(
          sql`${companies.name} LIKE ${`%${input.search}%`} OR ${companies.cnpj} LIKE ${`%${input.search}%`}`
        );
      }

      const allCompanies = await query.orderBy(desc(companies.created_at)).limit(input.limit).offset(offset);
      
      const totalResult = await db.select({ count: sql<number>`count(*)` }).from(companies);
      const total = Number(totalResult[0]?.count) || 0;

      // Buscar contrato para cada empresa
      const companiesWithContract = await Promise.all(
        allCompanies.map(async (company) => {
          const contract = await db
            .select()
            .from(contracts)
            .where(eq(contracts.company_id, company.id))
            .limit(1);
          
          return {
            ...company,
            contract: contract.length > 0 ? contract[0] : null,
          };
        })
      );

      return {
        companies: companiesWithContract,
        total,
        page: input.page,
        limit: input.limit,
      };
    }),

  /**
   * Criar nova empresa (SuperAdmin apenas) - JÁ CRIA O CONTRATO AUTOMATICAMENTE
   */
  createCompany: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1, "Nome é obrigatório"),
        cnpj: z.string().optional(),
        address: z.string().optional(),
        phone: z.string().optional(),
        email: z.string().email("Email inválido").optional().or(z.literal("")),
        // Dados do contrato (opcionais na criação)
        contract_signature_date: z.string().optional(),
        total_contract_value: z.string().optional(),
        total_scheduled_points: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (ctx.user?.role !== "superadmin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Apenas superadministradores podem criar empresas",
        });
      }

      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      // Verificar se já existe empresa com mesmo CNPJ
      if (input.cnpj) {
        const existing = await db
          .select()
          .from(companies)
          .where(eq(companies.cnpj, input.cnpj))
          .limit(1);

        if (existing.length > 0) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Já existe uma empresa com este CNPJ",
          });
        }
      }

      // Inserir empresa
      const result = await db.insert(companies).values({
        name: input.name,
        cnpj: input.cnpj || null,
        address: input.address || null,
        phone: input.phone || null,
        email: input.email || null,
        created_by: ctx.user.id,
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      });

      const companyId = (result as any).insertId;

      // Criar contrato padrão para a empresa
      const signatureDate = input.contract_signature_date 
        ? new Date(input.contract_signature_date) 
        : new Date();
      
      const totalContractValue = input.total_contract_value 
        ? parseFloat(input.total_contract_value) 
        : 0;
      
      const totalScheduledPoints = input.total_scheduled_points 
        ? parseFloat(input.total_scheduled_points) 
        : 0;
      
      const valuePerPoint = totalScheduledPoints > 0 
        ? totalContractValue / totalScheduledPoints 
        : 0;

      await db.insert(contracts).values({
        company_id: companyId,
        contract_signature_date: signatureDate,
        total_contract_value: totalContractValue,
        total_scheduled_points: totalScheduledPoints,
        value_per_point: valuePerPoint,
        status: "draft",
        created_at: new Date(),
        updated_at: new Date(),
      });

      return {
        success: true,
        message: "Empresa criada com sucesso com contrato padrão",
        companyId,
      };
    }),

  /**
   * Atualizar empresa (SuperAdmin apenas)
   */
  updateCompany: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().optional(),
        cnpj: z.string().optional(),
        address: z.string().optional(),
        phone: z.string().optional(),
        email: z.string().email().optional().or(z.literal("")),
        is_active: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (ctx.user?.role !== "superadmin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Apenas superadministradores podem atualizar empresas",
        });
      }

      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const updateData: any = {};
      if (input.name !== undefined) updateData.name = input.name;
      if (input.cnpj !== undefined) updateData.cnpj = input.cnpj;
      if (input.address !== undefined) updateData.address = input.address;
      if (input.phone !== undefined) updateData.phone = input.phone;
      if (input.email !== undefined) updateData.email = input.email || null;
      if (input.is_active !== undefined) updateData.is_active = input.is_active;
      updateData.updated_at = new Date();

      await db.update(companies).set(updateData).where(eq(companies.id, input.id));

      return {
        success: true,
        message: "Empresa atualizada com sucesso",
      };
    }),

  /**
   * Atualizar contrato da empresa (SuperAdmin apenas)
   */
  updateContract: protectedProcedure
    .input(
      z.object({
        company_id: z.number(),
        contract_signature_date: z.string().optional(),
        total_contract_value: z.string().optional(),
        total_scheduled_points: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (ctx.user?.role !== "superadmin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Apenas superadministradores podem atualizar contratos",
        });
      }

      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      // Verificar se a empresa existe
      const company = await db
        .select()
        .from(companies)
        .where(eq(companies.id, input.company_id))
        .limit(1);

      if (company.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Empresa não encontrada",
        });
      }

      // Buscar contrato existente
      const existingContract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, input.company_id))
        .limit(1);

      const updateData: any = {};
      if (input.contract_signature_date !== undefined) {
        updateData.contract_signature_date = new Date(input.contract_signature_date);
      }
      if (input.total_contract_value !== undefined) {
        const totalValue = parseFloat(input.total_contract_value);
        updateData.total_contract_value = totalValue;
        
        // Recalcular value_per_point se tiver pontos
        const totalPoints = existingContract.length > 0 
          ? parseFloat(existingContract[0].total_scheduled_points?.toString() || "0")
          : 0;
        if (totalPoints > 0) {
          updateData.value_per_point = totalValue / totalPoints;
        }
      }
      if (input.total_scheduled_points !== undefined) {
        const totalPoints = parseFloat(input.total_scheduled_points);
        updateData.total_scheduled_points = totalPoints;
        
        // Recalcular value_per_point se tiver valor
        const totalValue = existingContract.length > 0 
          ? parseFloat(existingContract[0].total_contract_value?.toString() || "0")
          : 0;
        if (totalValue > 0 && totalPoints > 0) {
          updateData.value_per_point = totalValue / totalPoints;
        }
      }
      
      updateData.updated_at = new Date();

      if (existingContract.length > 0) {
        // Atualizar contrato existente
        await db
          .update(contracts)
          .set(updateData)
          .where(eq(contracts.company_id, input.company_id));
      } else {
        // Criar novo contrato se não existir
        await db.insert(contracts).values({
          company_id: input.company_id,
          contract_signature_date: updateData.contract_signature_date || new Date(),
          total_contract_value: updateData.total_contract_value || 0,
          total_scheduled_points: updateData.total_scheduled_points || 0,
          value_per_point: 0,
          status: "draft",
          created_at: new Date(),
          updated_at: new Date(),
        });
      }

      return {
        success: true,
        message: "Contrato atualizado com sucesso",
      };
    }),

  /**
   * Obter detalhes da empresa
   */
  getCompany: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const company = await db
        .select()
        .from(companies)
        .where(eq(companies.id, input.id))
        .limit(1);

      if (company.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Empresa não encontrada",
        });
      }

      // Buscar contrato da empresa
      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, input.id))
        .limit(1);

      return {
        company: company[0],
        contract: contract.length > 0 ? contract[0] : null,
      };
    }),
});

export { companyRouter };