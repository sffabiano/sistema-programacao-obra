import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";

const dashboardRouter = router({
  /**
   * Obter resumo executivo
   */
  getExecutiveSummary: protectedProcedure
    .input(
      z.object({
        area: z.string().optional(),
        discipline: z.string().optional(),
        tipo: z.string().optional(),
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

      // Buscar contrato
      const contractResult = await db.execute(
        sql`SELECT id, total_contract_value, total_scheduled_points, value_per_point, contract_signature_date 
            FROM contracts 
            WHERE company_id = ${companyId} 
            LIMIT 1`
      );
      
      const contractRows = contractResult[0] as any[];
      if (contractRows.length === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nenhum contrato encontrado",
        });
      }

      const contract = contractRows[0];
      const contractId = contract.id;
      const valuePerPoint = Number(contract.value_per_point) || 0;
      const totalContractValue = Number(contract.total_contract_value) || 0;
      const totalScheduledPoints = Number(contract.total_scheduled_points) || 0;
      
      // Buscar atividades com filtros
      let tasksQuery = sql`
        SELECT 
          COUNT(*) as total, 
          SUM(budgeted_points) as budgeted, 
          SUM(actual_points) as actual
        FROM tasks 
        WHERE contract_id = ${contractId}
          AND task_code LIKE 'OCERJ-%'
      `;
      
      // Adicionar filtros
      if (input.area && input.area !== "all") {
        tasksQuery = sql`${tasksQuery} AND area = ${input.area}`;
      }
      if (input.discipline && input.discipline !== "all") {
        tasksQuery = sql`${tasksQuery} AND discipline = ${input.discipline}`;
      }
      if (input.tipo && input.tipo !== "all") {
        tasksQuery = sql`${tasksQuery} AND tipo = ${input.tipo}`;
      }
      
      const tasksResult = await db.execute(tasksQuery);
      const taskRows = tasksResult[0] as any[];
      const taskData = taskRows[0] || { total: 0, budgeted: 0, actual: 0 };
      
      // Buscar atividades detalhadas para contar concluídas
      let detailsQuery = sql`
        SELECT 
          task_code,
          budgeted_points,
          actual_points,
          physical_complete_pct
        FROM tasks 
        WHERE contract_id = ${contractId}
          AND task_code LIKE 'OCERJ-%'
      `;
      
      if (input.area && input.area !== "all") {
        detailsQuery = sql`${detailsQuery} AND area = ${input.area}`;
      }
      if (input.discipline && input.discipline !== "all") {
        detailsQuery = sql`${detailsQuery} AND discipline = ${input.discipline}`;
      }
      if (input.tipo && input.tipo !== "all") {
        detailsQuery = sql`${detailsQuery} AND tipo = ${input.tipo}`;
      }
      
      const detailsResult = await db.execute(detailsQuery);
      const detailRows = detailsResult[0] as any[];
      
      let completedTasks = 0;
      for (const task of detailRows) {
        const budgeted = Number(task.budgeted_points) || 0;
        const actual = Number(task.actual_points) || 0;
        const pct = Number(task.physical_complete_pct) || 0;
        
        if (pct >= 100 || (budgeted > 0 && actual >= budgeted)) {
          completedTasks++;
        }
      }
      
      // Buscar valores da EAP
      const eapResult = await db.execute(
        sql`SELECT SUM(financial_value) as total FROM eap_monthly_values WHERE company_id = ${companyId}`
      );
      
      const eapRows = eapResult[0] as any[];
      const totalFinancialActual = Number(eapRows[0]?.total) || 0;
      
      const signatureDateRaw = contract.contract_signature_date;
      
      // Calcular semana atual
      let currentWeek = 1;
      if (signatureDateRaw) {
        const dateStr = typeof signatureDateRaw === 'string' ? signatureDateRaw : new Date(signatureDateRaw).toISOString().split('T')[0];
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          const signatureDateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
          const today = new Date();
          const diffTime = today.getTime() - signatureDateObj.getTime();
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
          currentWeek = Math.max(1, Math.floor(diffDays / 7) + 1);
        }
      }
      
      const totalBudgetedValue = totalScheduledPoints * valuePerPoint;
      const valorARealizar = Math.max(0, totalContractValue - totalFinancialActual);
      const overallProgress = totalScheduledPoints > 0 ? (Number(taskData.actual) / totalScheduledPoints) * 100 : 0;
      const financialProgress = totalContractValue > 0 ? (totalFinancialActual / totalContractValue) * 100 : 0;
      
      console.log(`[Resumo] Atividades concluídas: ${completedTasks} de ${taskData.total}`);
      
      return {
        contractConfig: {
          totalValue: totalContractValue,
          totalPoints: totalScheduledPoints,
          valuePerPoint: valuePerPoint,
          currentWeek: currentWeek,
          signatureDate: signatureDateRaw,
        },
        currentStatus: {
          totalTasks: Number(taskData.total),
          completedTasks: completedTasks,
          completionRate: taskData.total > 0 ? (completedTasks / Number(taskData.total)) * 100 : 0,
          totalBudgetedPoints: totalScheduledPoints,
          totalActualPoints: Number(taskData.actual),
          totalBudgetedValue,
          totalActualValue: totalFinancialActual,
          valorARealizar,
          overallProgress: Math.min(100, overallProgress),
          financialProgress: Math.min(100, financialProgress),
        },
      };
    }),

  /**
   * Curva S - Avanço Físico (Pontos Acumulados por Mês)
   */
  getSCurveData: protectedProcedure
    .input(
      z.object({
        startDate: z.date(),
        endDate: z.date(),
        area: z.string().optional(),
        discipline: z.string().optional(),
        tipo: z.string().optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        return { data: [], summary: { totalBudgetedPoints: 0, totalActualPoints: 0, overallProgress: 0 } };
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        return { data: [], summary: { totalBudgetedPoints: 0, totalActualPoints: 0, overallProgress: 0 } };
      }

      // Buscar contrato
      const contractResult = await db.execute(
        sql`SELECT total_scheduled_points FROM contracts WHERE company_id = ${companyId} LIMIT 1`
      );
      
      const contractRows = contractResult[0] as any[];
      if (contractRows.length === 0) {
        return { data: [], summary: { totalBudgetedPoints: 0, totalActualPoints: 0, overallProgress: 0 } };
      }

      const totalScheduledPoints = Number(contractRows[0].total_scheduled_points) || 0;

      // Construir query base
      let plannedQuery = sql`
        SELECT 
          DATE_FORMAT(target_start_date, '%Y-%m') as mes,
          SUM(budgeted_points) as total_planejado
        FROM tasks 
        WHERE company_id = ${companyId}
          AND task_code LIKE 'OCERJ-%'
          AND budgeted_points > 0
          AND target_start_date IS NOT NULL
      `;
      
      let actualQuery = sql`
        SELECT 
          DATE_FORMAT(target_end_date, '%Y-%m') as mes,
          SUM(actual_points) as total_realizado
        FROM tasks 
        WHERE company_id = ${companyId}
          AND task_code LIKE 'OCERJ-%'
          AND actual_points > 0
          AND target_end_date IS NOT NULL
      `;
      
      // Adicionar filtros
      if (input.area && input.area !== "all") {
        plannedQuery = sql`${plannedQuery} AND area = ${input.area}`;
        actualQuery = sql`${actualQuery} AND area = ${input.area}`;
      }
      if (input.discipline && input.discipline !== "all") {
        plannedQuery = sql`${plannedQuery} AND discipline = ${input.discipline}`;
        actualQuery = sql`${actualQuery} AND discipline = ${input.discipline}`;
      }
      if (input.tipo && input.tipo !== "all") {
        plannedQuery = sql`${plannedQuery} AND tipo = ${input.tipo}`;
        actualQuery = sql`${actualQuery} AND tipo = ${input.tipo}`;
      }
      
      // Adicionar GROUP BY e ORDER BY
      plannedQuery = sql`${plannedQuery} GROUP BY DATE_FORMAT(target_start_date, '%Y-%m') ORDER BY mes`;
      actualQuery = sql`${actualQuery} GROUP BY DATE_FORMAT(target_end_date, '%Y-%m') ORDER BY mes`;
      
      // Buscar pontos PLANEJADOS
      const plannedResult = await db.execute(plannedQuery);
      const plannedRows = plannedResult[0] as any[];
      
      // Buscar pontos REALIZADOS
      const actualResult = await db.execute(actualQuery);
      const actualRows = actualResult[0] as any[];
      
      // Criar mapas
      const plannedMap = new Map<string, number>();
      for (const row of plannedRows) {
        plannedMap.set(row.mes, Number(row.total_planejado) || 0);
      }
      
      const actualMap = new Map<string, number>();
      for (const row of actualRows) {
        actualMap.set(row.mes, Number(row.total_realizado) || 0);
      }
      
      // Determinar todos os meses do período
      const months = [];
      let current = new Date(2025, 11, 1);
      const end = new Date(2028, 0, 1);
      
      while (current <= end) {
        const year = current.getFullYear();
        const month = String(current.getMonth() + 1).padStart(2, '0');
        months.push(`${year}-${month}`);
        current.setMonth(current.getMonth() + 1);
      }
      
      // Calcular acumulado
      const result = [];
      let cumulativePlanned = 0;
      let cumulativeActual = 0;
      
      for (const month of months) {
        cumulativePlanned += plannedMap.get(month) || 0;
        cumulativeActual += actualMap.get(month) || 0;
        
        const [year, monthNum] = month.split('-');
        result.push({
          date: new Date(parseInt(year), parseInt(monthNum) - 1, 1),
          dateStr: `${monthNum}/${year}`,
          plannedPoints: cumulativePlanned,
          actualPoints: cumulativeActual,
        });
      }
      
      console.log(`[SCurve] Total Planejado (filtrado): ${cumulativePlanned}`);
      console.log(`[SCurve] Total Realizado (filtrado): ${cumulativeActual}`);
      
      return {
        data: result,
        summary: {
          totalBudgetedPoints: totalScheduledPoints,
          totalActualPoints: cumulativeActual,
          overallProgress: totalScheduledPoints > 0 ? (cumulativeActual / totalScheduledPoints) * 100 : 0,
        },
      };
    }),

  /**
   * Curva S - Avanço Financeiro (R$ Acumulado por Mês)
   */
  getFinancialCurveData: protectedProcedure
    .input(
      z.object({
        startDate: z.date(),
        endDate: z.date(),
        area: z.string().optional(),
        discipline: z.string().optional(),
        tipo: z.string().optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        return { data: [], summary: { totalPlannedValue: 0, totalActualValue: 0, overallProgress: 0 } };
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        return { data: [], summary: { totalPlannedValue: 0, totalActualValue: 0, overallProgress: 0 } };
      }

      // Buscar contrato
      const contractResult = await db.execute(
        sql`SELECT total_contract_value, value_per_point FROM contracts WHERE company_id = ${companyId} LIMIT 1`
      );
      
      const contractRows = contractResult[0] as any[];
      if (contractRows.length === 0) {
        return { data: [], summary: { totalPlannedValue: 0, totalActualValue: 0, overallProgress: 0 } };
      }

      const totalContractValue = Number(contractRows[0].total_contract_value) || 0;
      const valuePerPoint = Number(contractRows[0].value_per_point) || 0;

      // Construir query para pontos planejados com filtros
      let plannedQuery = sql`
        SELECT 
          DATE_FORMAT(target_start_date, '%Y-%m') as mes,
          SUM(budgeted_points) as total_planejado
        FROM tasks 
        WHERE company_id = ${companyId}
          AND task_code LIKE 'OCERJ-%'
          AND budgeted_points > 0
          AND target_start_date IS NOT NULL
      `;
      
      if (input.area && input.area !== "all") {
        plannedQuery = sql`${plannedQuery} AND area = ${input.area}`;
      }
      if (input.discipline && input.discipline !== "all") {
        plannedQuery = sql`${plannedQuery} AND discipline = ${input.discipline}`;
      }
      if (input.tipo && input.tipo !== "all") {
        plannedQuery = sql`${plannedQuery} AND tipo = ${input.tipo}`;
      }
      
      plannedQuery = sql`${plannedQuery} GROUP BY DATE_FORMAT(target_start_date, '%Y-%m') ORDER BY mes`;
      
      const plannedResult = await db.execute(plannedQuery);
      const plannedRows = plannedResult[0] as any[];
      
      // Buscar valores da EAP por mês (EAP não tem filtros de área/disciplina/tipo)
      const eapResult = await db.execute(
        sql`SELECT 
              DATE_FORMAT(month_year, '%Y-%m') as mes,
              SUM(financial_value) as total
            FROM eap_monthly_values 
            WHERE company_id = ${companyId}
            GROUP BY DATE_FORMAT(month_year, '%Y-%m')
            ORDER BY mes`
      );
      
      const eapRows = eapResult[0] as any[];
      
      // Criar mapas
      const plannedMap = new Map<string, number>();
      for (const row of plannedRows) {
        plannedMap.set(row.mes, Number(row.total_planejado) || 0);
      }
      
      const actualMap = new Map<string, number>();
      for (const row of eapRows) {
        actualMap.set(row.mes, Number(row.total) || 0);
      }
      
      // Determinar todos os meses do período
      const months = [];
      let current = new Date(2025, 11, 1);
      const end = new Date(2028, 0, 1);
      
      while (current <= end) {
        const year = current.getFullYear();
        const month = String(current.getMonth() + 1).padStart(2, '0');
        months.push(`${year}-${month}`);
        current.setMonth(current.getMonth() + 1);
      }
      
      // Calcular acumulado financeiro
      const result = [];
      let cumulativePlannedValue = 0;
      let cumulativeActualValue = 0;
      
      for (const month of months) {
        const monthlyPlannedPoints = plannedMap.get(month) || 0;
        cumulativePlannedValue += monthlyPlannedPoints * valuePerPoint;
        cumulativeActualValue += actualMap.get(month) || 0;
        
        const [year, monthNum] = month.split('-');
        result.push({
          date: new Date(parseInt(year), parseInt(monthNum) - 1, 1),
          dateStr: `${monthNum}/${year}`,
          plannedValue: cumulativePlannedValue,
          actualValue: cumulativeActualValue,
        });
      }
      
      console.log(`[FinancialCurve] Total Planejado (filtrado): ${cumulativePlannedValue}`);
      console.log(`[FinancialCurve] Total Realizado: ${cumulativeActualValue}`);
      
      return {
        data: result,
        summary: {
          totalPlannedValue: totalContractValue,
          totalActualValue: cumulativeActualValue,
          overallProgress: totalContractValue > 0 ? (cumulativeActualValue / totalContractValue) * 100 : 0,
        },
      };
    }),

  /**
   * Acumulado por Semana (apenas atividades OCERJ-)
   */
  getRundown: protectedProcedure
    .input(
      z.object({
        startWeek: z.number().default(1),
        endWeek: z.number().default(52),
        area: z.string().optional(),
        discipline: z.string().optional(),
        tipo: z.string().optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) {
        return [];
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        return [];
      }

      // Buscar contrato
      const contractResult = await db.execute(
        sql`SELECT id, contract_signature_date, value_per_point FROM contracts WHERE company_id = ${companyId} LIMIT 1`
      );
      
      const contractRows = contractResult[0] as any[];
      if (contractRows.length === 0) {
        return [];
      }

      const contract = contractRows[0];
      const contractId = contract.id;
      const signatureDateRaw = contract.contract_signature_date;
      const valuePerPoint = Number(contract.value_per_point) || 0;
      
      // Calcular data de assinatura
      let signatureDate = new Date();
      if (signatureDateRaw) {
        const dateStr = typeof signatureDateRaw === 'string' ? signatureDateRaw : new Date(signatureDateRaw).toISOString().split('T')[0];
        const parts = dateStr.split('-');
        if (parts.length === 3) {
          signatureDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        }
      }
      
      const getContractWeekNumber = (date: Date): number => {
        const diffTime = date.getTime() - signatureDate.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        return Math.max(1, Math.floor(diffDays / 7) + 1);
      };
      
      // Construir query com filtros
      let tasksQuery = sql`
        SELECT 
          target_start_date,
          budgeted_points,
          actual_points
        FROM tasks 
        WHERE contract_id = ${contractId}
          AND task_code LIKE 'OCERJ-%'
          AND budgeted_points > 0
          AND target_start_date IS NOT NULL
      `;
      
      if (input.area && input.area !== "all") {
        tasksQuery = sql`${tasksQuery} AND area = ${input.area}`;
      }
      if (input.discipline && input.discipline !== "all") {
        tasksQuery = sql`${tasksQuery} AND discipline = ${input.discipline}`;
      }
      if (input.tipo && input.tipo !== "all") {
        tasksQuery = sql`${tasksQuery} AND tipo = ${input.tipo}`;
      }
      
      const tasksResult = await db.execute(tasksQuery);
      const taskRows = tasksResult[0] as any[];
      
      // Inicializar semanas
      const weeklyData = new Map<number, { planned: number; actual: number }>();
      for (let w = input.startWeek; w <= input.endWeek; w++) {
        weeklyData.set(w, { planned: 0, actual: 0 });
      }
      
      // Distribuir pontos planejados por semana (baseado na data de início)
      for (const task of taskRows) {
        const budgeted = Number(task.budgeted_points) || 0;
        const actual = Number(task.actual_points) || 0;
        const startDate = new Date(task.target_start_date);
        const weekNum = getContractWeekNumber(startDate);
        
        if (weekNum >= input.startWeek && weekNum <= input.endWeek) {
          const existing = weeklyData.get(weekNum);
          if (existing) {
            existing.planned += budgeted;
            existing.actual += actual;
          }
        }
      }
      
      // Calcular acumulado
      const result = [];
      let cumulativePlanned = 0;
      let cumulativeActual = 0;
      
      for (let w = input.startWeek; w <= input.endWeek; w++) {
        const data = weeklyData.get(w) || { planned: 0, actual: 0 };
        cumulativePlanned += data.planned;
        cumulativeActual += data.actual;
        
        result.push({
          week: w,
          plannedPoints: cumulativePlanned,
          actualPoints: cumulativeActual,
          plannedValue: cumulativePlanned * valuePerPoint,
          actualValue: cumulativeActual * valuePerPoint,
          progress: cumulativePlanned > 0 ? (cumulativeActual / cumulativePlanned) * 100 : 0,
        });
      }
      
      return result;
    }),

  /**
   * Obter áreas disponíveis
   */
  getAreas: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return [];

      const companyId = ctx.user?.company_id;
      if (!companyId) return [];

      try {
        const contractResult = await db.execute(
          sql`SELECT id FROM contracts WHERE company_id = ${companyId} LIMIT 1`
        );
        
        const contractRows = contractResult[0] as any[];
        if (contractRows.length === 0) return [];

        const contractId = contractRows[0].id;

        const areasResult = await db.execute(
          sql`SELECT DISTINCT area FROM tasks WHERE contract_id = ${contractId} AND area IS NOT NULL AND area != '' ORDER BY area`
        );
        
        const areaRows = areasResult[0] as any[];
        return areaRows.map((row: any) => row.area);
      } catch (error) {
        return [];
      }
    }),

  /**
   * Obter disciplinas disponíveis
   */
  getDisciplines: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return [];

      const companyId = ctx.user?.company_id;
      if (!companyId) return [];

      try {
        const contractResult = await db.execute(
          sql`SELECT id FROM contracts WHERE company_id = ${companyId} LIMIT 1`
        );
        
        const contractRows = contractResult[0] as any[];
        if (contractRows.length === 0) return [];

        const contractId = contractRows[0].id;

        const disciplinesResult = await db.execute(
          sql`SELECT DISTINCT discipline FROM tasks WHERE contract_id = ${contractId} AND discipline IS NOT NULL AND discipline != '' ORDER BY discipline`
        );
        
        const disciplineRows = disciplinesResult[0] as any[];
        return disciplineRows.map((row: any) => row.discipline);
      } catch (error) {
        return [];
      }
    }),

  /**
   * Obter tipos disponíveis
   */
  getTipos: protectedProcedure
    .query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return [];

      const companyId = ctx.user?.company_id;
      if (!companyId) return [];

      try {
        const contractResult = await db.execute(
          sql`SELECT id FROM contracts WHERE company_id = ${companyId} LIMIT 1`
        );
        
        const contractRows = contractResult[0] as any[];
        if (contractRows.length === 0) return [];

        const contractId = contractRows[0].id;

        const tiposResult = await db.execute(
          sql`SELECT DISTINCT tipo FROM tasks WHERE contract_id = ${contractId} AND tipo IS NOT NULL AND tipo != '' ORDER BY tipo`
        );
        
        const tipoRows = tiposResult[0] as any[];
        return tipoRows.map((row: any) => row.tipo);
      } catch (error) {
        return [];
      }
    }),
});

export { dashboardRouter };