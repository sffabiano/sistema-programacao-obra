import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { tasks, contracts, eapMonthlyValues } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq, and, sql } from "drizzle-orm";

// Função para extrair a data como string YYYY-MM-DD sem conversão de fuso
const toDateString = (date: any): string | null => {
  if (!date) return null;
  
  if (typeof date === 'string') {
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    return date;
  }
  
  if (date instanceof Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  
  return null;
};

// Extrair disciplina (mantido para compatibilidade)
const extractDiscipline = (activityId: string): string => {
  if (!activityId) return "";
  const parts = activityId.split("-");
  if (parts.length >= 2) {
    return parts[1].toUpperCase();
  }
  return activityId.charAt(0).toUpperCase();
};

// Mapeamento de disciplinas
const disciplineNames: { [key: string]: string } = {
  "I": "IMPLANTAÇÃO",
  "C": "CONSTRUÇÃO CIVIL",
  "M": "MONTAGEM ELETROMECÂNICA",
  "O": "COMISSIONAMENTO",
  "P": "PROJETO EXECUTIVO",
  "S": "SUPRIMENTOS",
  "Z": "MARCOS",
  "E": "ESTRUTURAS",
  "H": "HIDRÁULICA",
  "EL": "ELÉTRICA",
  "MEC": "MECÂNICA",
};

/**
 * Converte uma data para o formato de mês usado na EAP (ex: "mar-2026")
 */
function dateToMonthYear(date: Date): string {
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 
                 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const mes = meses[date.getMonth()];
  const ano = date.getFullYear();
  return `${mes}-${ano}`;
}

/**
 * Retorna a lista de meses entre duas datas
 */
function getMonthsFromFilter(startDate?: Date, endDate?: Date): string[] {
  if (!startDate && !endDate) return [];
  
  const months = new Set<string>();
  
  if (startDate) {
    months.add(dateToMonthYear(startDate));
  }
  
  if (endDate) {
    months.add(dateToMonthYear(endDate));
  }
  
  const result = Array.from(months);
  console.log(`[measurement] getMonthsFromFilter RESULTADO: ${result.join(', ')}`);
  return result;
}

const measurementRouter = router({
  /**
   * Obter atividades para medição
   * ALINHADO COM O DASHBOARD: usa o mesmo filtro task_code LIKE 'OCERJ-%'
   */
  getMeasurementData: protectedProcedure
    .input(
      z.object({
        startDate: z.date().optional(),
        endDate: z.date().optional(),
        area: z.string().optional(),
        discipline: z.string().optional(),
        tipo: z.string().optional(),
        search: z.string().optional(),
        page: z.number().default(1),
        limit: z.number().default(50000),
      })
    )
    .query(async ({ input, ctx }) => {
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
          message: "Nenhum contrato encontrado",
        });
      }

      const activeContract = contract[0];
      const contractId = activeContract.id;
      const valuePerPoint = parseFloat(activeContract.value_per_point?.toString() || "0");

      // CORREÇÃO: ALINHADO COM O DASHBOARD
      // Usa o MESMO filtro: task_code LIKE 'OCERJ-%'
      let baseTasksQuery = sql`
        SELECT 
          id, 
          task_code, 
          task_name, 
          target_start_date, 
          target_end_date,
          budgeted_points, 
          actual_points, 
          physical_complete_pct, 
          status_code,
          area, 
          discipline, 
          tipo, 
          contract_id, 
          company_id
        FROM tasks 
        WHERE contract_id = ${contractId}
          AND task_code LIKE 'OCERJ-%'
      `;
      
      const baseTasksResult = await db.execute(baseTasksQuery);
      const baseTasks = baseTasksResult[0] as any[];

      console.log(`[measurement] Total de atividades OCERJ-: ${baseTasks.length}`);

      // ============================================
      // CONJUNTO 1: Atividades filtradas por data de EXECUÇÃO
      // ============================================
      let executionFilteredTasks = [...baseTasks];

      if (input.startDate && input.endDate) {
        const startDateStr = toDateString(input.startDate);
        const endDateStr = toDateString(input.endDate);
        executionFilteredTasks = executionFilteredTasks.filter((task: any) => {
          if (!task.target_start_date || !task.target_end_date) return false;
          return task.target_start_date <= endDateStr && task.target_end_date >= startDateStr;
        });
      }

      // ============================================
      // CONJUNTO 2: Atividades com valores EAP no período do filtro
      // ============================================
      const filterMonths = getMonthsFromFilter(input.startDate, input.endDate);
      let eapFilteredTaskIds: Set<number> = new Set();

      if (filterMonths.length > 0) {
        console.log(`[measurement] 📆 Meses do filtro para EAP: ${filterMonths.join(', ')}`);
        
        const allEapRecords = await db
          .select()
          .from(eapMonthlyValues)
          .where(
            and(
              eq(eapMonthlyValues.company_id, companyId),
              eq(eapMonthlyValues.contract_id, contractId)
            )
          );
        
        // Filtrar EAP records que estão no período e são de atividades OCERJ-
        const eapTaskIdsFromBase = new Set(baseTasks.map((t: any) => t.id));
        const filteredEapRecords = allEapRecords.filter(eap => 
          eapTaskIdsFromBase.has(eap.task_id) &&
          eap.reference_month && filterMonths.includes(eap.reference_month)
        );
        
        for (const eap of filteredEapRecords) {
          eapFilteredTaskIds.add(eap.task_id);
        }
        
        console.log(`[measurement] 📊 Registros EAP no período: ${filteredEapRecords.length}`);
        console.log(`[measurement] 🎯 Atividades com EAP no período: ${eapFilteredTaskIds.size}`);
      }

      // ============================================
      // UNIÃO: Juntar os dois conjuntos
      // ============================================
      const unionTaskIds = new Set<number>();
      
      for (const task of executionFilteredTasks) {
        unionTaskIds.add(task.id);
      }
      
      for (const taskId of eapFilteredTaskIds) {
        unionTaskIds.add(taskId);
      }
      
      console.log(`[measurement] 📋 Tasks por execução: ${executionFilteredTasks.length}`);
      console.log(`[measurement] 💰 Tasks por EAP: ${eapFilteredTaskIds.size}`);
      console.log(`[measurement] 🔗 Total tasks na UNIÃO: ${unionTaskIds.size}`);

      // Buscar as tasks completas da união
      let finalTasks = baseTasks.filter((task: any) => unionTaskIds.has(task.id));

      // Filtrar por área
      if (input.area && input.area !== "all") {
        finalTasks = finalTasks.filter((task: any) => task.area === input.area);
      }

      // Filtrar por disciplina
      if (input.discipline && input.discipline !== "all") {
        finalTasks = finalTasks.filter((task: any) => task.discipline === input.discipline);
      }

      // Filtrar por tipo
      if (input.tipo && input.tipo !== "all") {
        finalTasks = finalTasks.filter((task: any) => task.tipo === input.tipo);
      }

      // Filtrar por busca
      if (input.search) {
        const searchLower = input.search.toLowerCase();
        finalTasks = finalTasks.filter((task: any) => {
          return task.task_code?.toLowerCase().includes(searchLower) ||
                 task.task_name?.toLowerCase().includes(searchLower);
        });
      }

      // ============================================
      // Calcular valores EAP para as tasks
      // ============================================
      const finalTaskIds = finalTasks.map((t: any) => t.id);
      let totalEAPForPeriod = 0;
      const eapValuesMap = new Map<number, number>();
      
      if (finalTaskIds.length > 0) {
        const allEapRecords = await db
          .select()
          .from(eapMonthlyValues)
          .where(
            and(
              eq(eapMonthlyValues.company_id, companyId),
              eq(eapMonthlyValues.contract_id, contractId)
            )
          );
        
        const taskIdSet = new Set(finalTaskIds);
        let filteredEapRecords = allEapRecords.filter(eap => taskIdSet.has(eap.task_id));
        
        if (filterMonths.length > 0) {
          filteredEapRecords = filteredEapRecords.filter(eap => 
            eap.reference_month && filterMonths.includes(eap.reference_month)
          );
        }
        
        console.log(`[measurement] 📝 Registros EAP encontrados para as tasks: ${filteredEapRecords.length}`);
        
        for (const eap of filteredEapRecords) {
          const value = parseFloat(eap.financial_value?.toString() || "0");
          totalEAPForPeriod += value;
          
          const currentTotal = eapValuesMap.get(eap.task_id) || 0;
          eapValuesMap.set(eap.task_id, currentTotal + value);
        }
      }
      
      console.log(`[measurement] 💵 TOTAL EAP FINAL: ${totalEAPForPeriod}`);
      console.log(`[measurement] 📊 Total de atividades na tabela: ${finalTasks.length}`);

      // Calcular total
      const total = finalTasks.length;

      // Paginação
      const offset = (input.page - 1) * input.limit;
      const paginatedTasks = finalTasks.slice(offset, offset + input.limit);

      // Preparar dados de medição (datas como strings ISO)
      const measurementData = paginatedTasks.map((task: any) => {
        const budgetedPoints = parseFloat(task.budgeted_points?.toString() || "0");
        const actualPoints = parseFloat(task.actual_points?.toString() || "0");
        const physicalCompletePct = task.physical_complete_pct || 0;
        const discipline = task.discipline || extractDiscipline(task.task_code || "");
        const eapFinancialValue = eapValuesMap.get(task.id) || 0;
        
        const hasPhysicalWithoutFinancial = physicalCompletePct > 0 && eapFinancialValue === 0;
        const hasFinancialWithoutPhysical = eapFinancialValue > 0 && physicalCompletePct === 0;
        
        return {
          id: task.id,
          activityId: task.task_code || task.task_id,
          area: task.area || "-",
          activityName: task.task_name,
          discipline,
          disciplineName: disciplineNames[discipline] || discipline,
          tipo: task.tipo || "-",
          startDate: toDateString(task.target_start_date),
          endDate: toDateString(task.target_end_date),
          budgetedPoints,
          actualPoints,
          physicalCompletePct,
          totalValue: budgetedPoints * valuePerPoint,
          actualValue: actualPoints * valuePerPoint,
          remainingValue: (budgetedPoints - actualPoints) * valuePerPoint,
          eapFinancialValue: eapFinancialValue,
          statusCode: task.status_code,
          hasPhysicalWithoutFinancial,
          hasFinancialWithoutPhysical,
        };
      });

      // Obter resumo
      const totalBudgetedPoints = finalTasks.reduce((sum: number, t: any) => sum + (parseFloat(t.budgeted_points?.toString() || "0")), 0);
      const totalActualPoints = finalTasks.reduce((sum: number, t: any) => sum + (parseFloat(t.actual_points?.toString() || "0")), 0);
      const totalBudgetedValue = totalBudgetedPoints * valuePerPoint;
      const totalActualValue = totalActualPoints * valuePerPoint;

      return {
        data: measurementData,
        summary: {
          totalActivities: total,
          totalBudgetedPoints,
          totalActualPoints,
          totalBudgetedValue,
          totalActualValue,
          totalEAPValue: totalEAPForPeriod,
          overallProgress: totalBudgetedPoints > 0 ? (totalActualPoints / totalBudgetedPoints) * 100 : 0,
        },
        pagination: {
          page: input.page,
          limit: input.limit,
          total,
          totalPages: Math.ceil(total / input.limit),
        },
      };
    }),

  /**
   * Obter áreas disponíveis para medição
   */
  getAreas: protectedProcedure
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

      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (contract.length === 0) {
        return [];
      }

      const contractId = contract[0].id;

      const allTasks = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.contract_id, contractId),
            sql`task_code LIKE 'OCERJ-%'`
          )
        );

      const areasSet = new Set<string>();
      for (const task of allTasks) {
        if (task.area && task.area.trim() !== "") {
          areasSet.add(task.area);
        }
      }

      return Array.from(areasSet).sort();
    }),

  /**
   * Obter disciplinas disponíveis para medição (como strings)
   */
  getDisciplines: protectedProcedure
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

      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (contract.length === 0) {
        return [];
      }

      const contractId = contract[0].id;

      const allTasks = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.contract_id, contractId),
            sql`task_code LIKE 'OCERJ-%'`
          )
        );

      const disciplinesSet = new Set<string>();
      for (const task of allTasks) {
        if (task.discipline && task.discipline.trim() !== "") {
          disciplinesSet.add(task.discipline);
        }
      }

      return Array.from(disciplinesSet).sort();
    }),

  /**
   * Obter tipos disponíveis para medição (como strings)
   */
  getTipos: protectedProcedure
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

      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      if (contract.length === 0) {
        return [];
      }

      const contractId = contract[0].id;

      const allTasks = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.contract_id, contractId),
            sql`task_code LIKE 'OCERJ-%'`
          )
        );

      const tiposSet = new Set<string>();
      for (const task of allTasks) {
        if (task.tipo && task.tipo.trim() !== "") {
          tiposSet.add(task.tipo);
        }
      }

      return Array.from(tiposSet).sort();
    }),

  /**
   * Obter totais mensais da EAP (para gráficos)
   */
  getEAPMonthlyTotals: protectedProcedure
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
        return [];
      }

      const contractId = contract[0].id;

      const allEapRecords = await db
        .select()
        .from(eapMonthlyValues)
        .where(eq(eapMonthlyValues.contract_id, contractId));

      const monthlyMap = new Map<string, number>();
      for (const eap of allEapRecords) {
        if (eap.reference_month) {
          const current = monthlyMap.get(eap.reference_month) || 0;
          monthlyMap.set(eap.reference_month, current + (parseFloat(eap.financial_value?.toString() || "0")));
        }
      }

      const monthlyTotals = Array.from(monthlyMap.entries())
        .map(([month, total]) => ({ month, total }))
        .sort((a, b) => a.month.localeCompare(b.month));

      return monthlyTotals;
    }),
});

export { measurementRouter };