import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import {
  weeklyPlanning,
  dailyProgress,
  rescheduling,
  tasks,
  excludedTasks,
  holidays,
  contracts,
} from "../drizzle/schema";
import { WeeklyDistributionEngine } from "./weeklyDistributionEngine";
import { TRPCError } from "@trpc/server";
import { eq, and, gte, lte, desc, inArray, sql } from "drizzle-orm";

// Função auxiliar para formatar datas sem fuso horário
const formatDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Função para extrair a data como string YYYY-MM-DD sem conversão de fuso
const toDateString = (date: any): string | null => {
  if (!date) return null;
  
  // Se for string, extrai apenas a parte da data
  if (typeof date === 'string') {
    const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    return date;
  }
  
  // Se for objeto Date, extrai sem fuso
  if (date instanceof Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  
  return null;
};

// Função para criar uma data sem fuso horário (interpreta como local)
const parseLocalDate = (dateStr: string | Date): Date => {
  if (typeof dateStr === 'string') {
    const [year, month, day] = dateStr.split('T')[0].split('-');
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  }
  return new Date(dateStr.getFullYear(), dateStr.getMonth(), dateStr.getDate());
};

// Função para obter a Segunda-feira de uma data (considerando timezone local)
const getStartOfWeek = (date: Date): Date => {
  const d = new Date(date);
  const day = d.getDay(); // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
  const diff = day === 0 ? 6 : day - 1; // Se for Domingo, volta 6 dias; senão volta (day - 1) dias
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

// Função para obter a próxima Segunda-feira a partir de uma data
const getNextMonday = (date: Date): Date => {
  const d = new Date(date);
  const day = d.getDay();
  const daysToMonday = day === 0 ? 1 : (8 - day) % 7;
  if (daysToMonday === 0) return d;
  d.setDate(d.getDate() + daysToMonday);
  d.setHours(0, 0, 0, 0);
  return d;
};

// Função para obter o Domingo da semana (6 dias após a Segunda)
const getEndOfWeek = (startOfWeek: Date): Date => {
  const d = new Date(startOfWeek);
  d.setDate(d.getDate() + 6);
  d.setHours(23, 59, 59, 999);
  return d;
};

const meetingRouter = router({
  /**
   * Obter programação semanal (Lookahead 6 semanas)
   */
  getWeeklyPlanning: protectedProcedure
    .input(
      z.object({
        projectId: z.number().optional(),
        startWeek: z.number().default(1),
        area: z.string().optional(),
        discipline: z.string().optional(),
        tipo: z.string().optional(),
        search: z.string().optional(),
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
          message: "Nenhum contrato encontrado para esta empresa",
        });
      }

      const activeContract = contract[0];
      const contractId = activeContract.id;
      
      console.log("[GET_WEEKLY] Usando contractId:", contractId);
      console.log("[GET_WEEKLY] companyId:", companyId);

      const valuePerPoint = parseFloat(activeContract.value_per_point?.toString() || "0");
      console.log("[GET_WEEKLY] Valor por ponto:", valuePerPoint);

      // CORREÇÃO: Interpretar a data de assinatura sem fuso horário
      const signatureDateRaw = activeContract.contract_signature_date;
      const signatureDate = parseLocalDate(signatureDateRaw);
      console.log("[GET_WEEKLY] Data de assinatura (corrigida):", signatureDate.toLocaleDateString('pt-BR'));
      
      // CORREÇÃO CRÍTICA DO CÁLCULO DA SEMANA DO CONTRATO
      // A Semana 1 do contrato começa na PRIMEIRA SEGUNDA-FEIRA APÓS a data de assinatura
      // Se a assinatura for em uma Segunda-feira, usa essa mesma semana
      // Se for em qualquer outro dia, avança para a próxima Segunda-feira
      let week1Start = getStartOfWeek(signatureDate);
      
      // Verifica se a data de assinatura NÃO é uma Segunda-feira (1 = Segunda)
      if (signatureDate.getDay() !== 1) {
        // Avança para a próxima Segunda-feira
        week1Start = getNextMonday(signatureDate);
      }
      
      console.log("[GET_WEEKLY] Início da Semana 1 (corrigido):", week1Start.toLocaleDateString('pt-BR'));
      
      const weeks = [];
      for (let w = input.startWeek; w < input.startWeek + 6; w++) {
        const weekStartDate = new Date(week1Start);
        weekStartDate.setDate(week1Start.getDate() + (w - 1) * 7);
        
        const weekEndDate = getEndOfWeek(weekStartDate);
        
        weeks.push({
          weekNumber: w,
          weekStartDate,
          weekEndDate,
        });
        
        console.log(`[GET_WEEKLY] Semana ${w}: ${weekStartDate.toLocaleDateString('pt-BR')} a ${weekEndDate.toLocaleDateString('pt-BR')}`);
      }

      const excluded = await db
        .select()
        .from(excludedTasks)
        .where(eq(excludedTasks.company_id, companyId));

      const excludedTaskIds = new Set(excluded.map(e => e.taskId));

      // CORREÇÃO CRÍTICA: Buscar tasks com SQL raw para evitar conversão de data pelo Drizzle
      let tasksQuery = sql`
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
      `;
      
      // Adicionar filtros na query SQL
      if (input.search && input.search.trim() !== "") {
        tasksQuery = sql`${tasksQuery} AND (task_code LIKE ${`%${input.search}%`} OR task_name LIKE ${`%${input.search}%`})`;
      }
      
      if (input.area && input.area !== "all") {
        tasksQuery = sql`${tasksQuery} AND area = ${input.area}`;
      }
      
      if (input.discipline && input.discipline !== "all") {
        tasksQuery = sql`${tasksQuery} AND discipline = ${input.discipline}`;
      }
      
      if (input.tipo && input.tipo !== "all") {
        tasksQuery = sql`${tasksQuery} AND tipo = ${input.tipo}`;
      }
      
      const allTasksResult = await db.execute(tasksQuery);
      const allTasksRaw = allTasksResult[0] as any[];
      
      // Converter para objetos compatíveis com o resto do código
      const allTasks = allTasksRaw.map(row => ({
        id: row.id,
        taskCode: row.task_code,
        taskName: row.task_name,
        targetStartDate: row.target_start_date,
        targetEndDate: row.target_end_date,
        budgeted_points: row.budgeted_points,
        actual_points: row.actual_points,
        physicalCompletePct: row.physical_complete_pct,
        statusCode: row.status_code,
        area: row.area,
        discipline: row.discipline,
        tipo: row.tipo,
        contract_id: row.contract_id,
        company_id: row.company_id,
      }));

      const activeTasks = allTasks.filter(t => !excludedTaskIds.has(t.id));

      console.log(`[GET_WEEKLY] Total de atividades ativas: ${activeTasks.length}`);

      const weeklyData = await db
        .select()
        .from(weeklyPlanning)
        .where(
          and(
            eq(weeklyPlanning.company_id, companyId),
            gte(weeklyPlanning.contractWeekNumber, input.startWeek),
            lte(weeklyPlanning.contractWeekNumber, input.startWeek + 5)
          )
        );

      const weeksWithTasks = [];
      let totalPlannedCost6Weeks = 0;
      let totalActualCost6Weeks = 0;
      let totalBudgetedPoints6Weeks = 0;
      let totalActualPoints6Weeks = 0;
      
      for (const week of weeks) {
        const tasksInWeek = [];
        let weekPlannedCost = 0;
        let weekActualCost = 0;
        let weekBudgetedPoints = 0;
        let weekActualPoints = 0;
        
        for (const task of activeTasks) {
          if (!task.targetStartDate || !task.targetEndDate) continue;
          
          // Usar parseLocalDate para evitar problemas de fuso
          const taskStart = parseLocalDate(task.targetStartDate);
          const taskEnd = parseLocalDate(task.targetEndDate);
          const weekStart = week.weekStartDate;
          const weekEnd = week.weekEndDate;
          
          const taskIntersectsWeek = taskStart <= weekEnd && taskEnd >= weekStart;
          
          if (!taskIntersectsWeek) continue;
          
          const taskWeekly = weeklyData.find(
            wp => wp.taskId === task.id && wp.contractWeekNumber === week.weekNumber
          );
          
          let plannedPercent = 0;
          if (taskWeekly) {
            plannedPercent = parseFloat(taskWeekly.plannedQuantity || "0");
          } else {
            const totalWeeks = Math.ceil((taskEnd.getTime() - taskStart.getTime()) / (7 * 24 * 60 * 60 * 1000));
            if (totalWeeks > 0) {
              plannedPercent = 100 / totalWeeks;
            }
          }
          
          const budgetedPoints = task.budgeted_points ? parseFloat(task.budgeted_points.toString()) : 0;
          const actualPoints = task.actual_points ? parseFloat(task.actual_points.toString()) : 0;
          const physicalCompletePct = task.physicalCompletePct || 0;
          
          const totalValue = budgetedPoints * valuePerPoint;
          const actualValue = actualPoints * valuePerPoint;
          
          const plannedCostForWeek = (totalValue * plannedPercent) / 100;
          let actualCostForWeek = (totalValue * (taskWeekly ? parseFloat(taskWeekly.actualQuantity || "0") : 0)) / 100;
          const plannedPointsForWeek = (budgetedPoints * plannedPercent) / 100;
          let actualPointsForWeek = (budgetedPoints * (taskWeekly ? parseFloat(taskWeekly.actualQuantity || "0") : 0)) / 100;
          
          // CORREÇÃO: Calcular actualPercent corretamente
          let actualPercent = 0;
          if (taskWeekly) {
            actualPercent = parseFloat(taskWeekly.actualQuantity || "0");
          } else if (actualPoints > 0 && budgetedPoints > 0) {
            actualPercent = (actualPoints / budgetedPoints) * 100;
            actualCostForWeek = (totalValue * actualPercent) / 100;
            actualPointsForWeek = (budgetedPoints * actualPercent) / 100;
          }
          
          // CORREÇÃO: Calcular desvio (não pode ser positivo)
          let deviation = actualPercent - plannedPercent;
          if (deviation > 0) {
            deviation = 0;
          }
          
          weekPlannedCost += plannedCostForWeek;
          weekActualCost += actualCostForWeek;
          weekBudgetedPoints += plannedPointsForWeek;
          weekActualPoints += actualPointsForWeek;
          
          // CORREÇÃO CRÍTICA: Usar toDateString para manter a data exata do banco
          tasksInWeek.push({
            id: task.id,
            activityId: task.taskCode || task.taskId,
            activityName: task.taskName,
            startDate: toDateString(task.targetStartDate),
            finishDate: toDateString(task.targetEndDate),
            physicalCompletePct: physicalCompletePct,
            statusCode: task.statusCode,
            plannedPercent: plannedPercent,
            actualPercent: actualPercent,
            deviation: deviation,
            status: taskWeekly?.status || "planned",
            weekNumber: week.weekNumber,
            budgetedPoints: budgetedPoints,
            actualPoints: actualPoints,
            plannedPointsForWeek: plannedPointsForWeek,
            actualPointsForWeek: actualPointsForWeek,
            totalValue: totalValue,
            actualValue: actualValue,
            plannedCostForWeek: plannedCostForWeek,
            actualCostForWeek: actualCostForWeek,
            area: task.area,
            discipline: task.discipline,
            tipo: task.tipo,
          });
        }
        
        // Calcular ICPROG da semana
        const totalPlannedTasks = tasksInWeek.length;
        const totalCompletedTasks = tasksInWeek.filter(t => t.actualPercent >= 100).length;
        const icprog = totalPlannedTasks > 0 ? (totalCompletedTasks / totalPlannedTasks) * 100 : 0;
        
        if (tasksInWeek.length > 0) {
          weeksWithTasks.push({
            weekNumber: week.weekNumber,
            weekStartDate: toDateString(week.weekStartDate),
            weekEndDate: toDateString(week.weekEndDate),
            tasks: tasksInWeek,
            weekPlannedCost: weekPlannedCost,
            weekActualCost: weekActualCost,
            weekBudgetedPoints: weekBudgetedPoints,
            weekActualPoints: weekActualPoints,
            icprog: icprog,
          });
          
          totalPlannedCost6Weeks += weekPlannedCost;
          totalActualCost6Weeks += weekActualCost;
          totalBudgetedPoints6Weeks += weekBudgetedPoints;
          totalActualPoints6Weeks += weekActualPoints;
        }
      }

      const holidayList = await db
        .select()
        .from(holidays)
        .where(eq(holidays.projectId, contractId));

      const disciplinesSet = new Set<string>();
      for (const task of activeTasks) {
        if (task.discipline && task.discipline.trim() !== "") {
          disciplinesSet.add(task.discipline);
        }
      }

      const disciplineNames: { [key: string]: string } = {
        "I": "IMPLANTAÇÃO",
        "C": "CONSTRUÇÃO CIVIL",
        "M": "MONTAGEM ELETROMECÂNICA",
        "O": "COMISSIONAMENTO",
        "E": "ESTRUTURAS",
        "H": "HIDRÁULICA",
        "EL": "ELÉTRICA",
        "MEC": "MECÂNICA",
      };

      let totalDeviation6Weeks = totalPlannedCost6Weeks > 0 
        ? ((totalActualCost6Weeks - totalPlannedCost6Weeks) / totalPlannedCost6Weeks) * 100 
        : 0;
      if (totalDeviation6Weeks > 0) {
        totalDeviation6Weeks = 0;
      }

      return {
        weeks: weeksWithTasks,
        holidays: holidayList,
        disciplines: Array.from(disciplinesSet).sort(),
        disciplineNames: disciplineNames,
        currentWeek: input.startWeek,
        contractSignatureDate: toDateString(signatureDateRaw),
        week1Start: toDateString(week1Start),
        totalPlannedCost6Weeks: totalPlannedCost6Weeks,
        totalActualCost6Weeks: totalActualCost6Weeks,
        totalBudgetedPoints6Weeks: totalBudgetedPoints6Weeks,
        totalActualPoints6Weeks: totalActualPoints6Weeks,
        totalDeviation6Weeks: totalDeviation6Weeks,
        valuePerPoint: valuePerPoint,
      };
    }),

  /**
   * Buscar atividades disponíveis (não programadas) para adicionar
   */
  searchAvailableTasks: protectedProcedure
    .input(
      z.object({
        search: z.string().optional(),
        weekNumber: z.number(),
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

      const contractId = contract[0].id;

      // Buscar IDs das atividades já programadas nesta semana
      const weeklyTasks = await db
        .select({ taskId: weeklyPlanning.taskId })
        .from(weeklyPlanning)
        .where(
          and(
            eq(weeklyPlanning.company_id, companyId),
            eq(weeklyPlanning.contractWeekNumber, input.weekNumber)
          )
        );

      const weeklyTaskIds = weeklyTasks.map(t => t.taskId);

      let query = db.select().from(tasks).where(
        and(
          eq(tasks.company_id, companyId),
          eq(tasks.contract_id, contractId)
        )
      );

      if (weeklyTaskIds.length > 0) {
        query = query.where(sql`${tasks.id} NOT IN (${weeklyTaskIds.join(',')})`);
      }

      if (input.search) {
        query = query.where(
          sql`${tasks.taskCode} LIKE ${`%${input.search}%`} OR ${tasks.taskName} LIKE ${`%${input.search}%`}`
        );
      }

      const availableTasks = await query.limit(50);

      return availableTasks;
    }),

  /**
   * Criar nova atividade excepcional e adicionar à programação
   */
  createExceptionalTask: protectedProcedure
    .input(
      z.object({
        taskCode: z.string().min(1, "Código da atividade é obrigatório"),
        taskName: z.string().min(1, "Nome da atividade é obrigatório"),
        discipline: z.string().optional(),
        weekNumber: z.number(),
        weekStartDate: z.date(),
        weekEndDate: z.date(),
        plannedPercent: z.number().min(0).max(100).default(100),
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
          message: "Nenhum contrato encontrado",
        });
      }

      const activeContract = contract[0];
      const contractId = activeContract.id;
      const projectId = activeContract.id;

      const weekStartDateStr = formatDate(input.weekStartDate);
      const weekEndDateStr = formatDate(input.weekEndDate);

      console.log("[CREATE_EXCEPTIONAL] Datas formatadas:", { weekStartDateStr, weekEndDateStr });

      // Verificar se já existe atividade com mesmo código
      const existingTask = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.taskCode, input.taskCode),
            eq(tasks.company_id, companyId)
          )
        )
        .limit(1);

      let taskId: number;

      if (existingTask.length > 0) {
        taskId = existingTask[0].id;
        console.log("[CREATE_EXCEPTIONAL] Atividade já existe, ID:", taskId);
      } else {
        const now = new Date();
        await db.insert(tasks).values({
          company_id: companyId,
          contract_id: contractId,
          projectId: projectId,
          taskId: input.taskCode,
          taskCode: input.taskCode,
          taskName: input.taskName,
          targetStartDate: weekStartDateStr,
          targetEndDate: weekEndDateStr,
          earlyStartDate: weekStartDateStr,
          earlyEndDate: weekEndDateStr,
          lateStartDate: weekStartDateStr,
          lateEndDate: weekEndDateStr,
          actualStartDate: weekStartDateStr,
          actualEndDate: weekEndDateStr,
          status: "active",
          statusCode: "Not Started",
          physicalCompletePct: 0,
          budgeted_points: 0,
          actual_points: 0,
          discipline: input.discipline || null,
          createdAt: now,
          updatedAt: now,
        });
        
        const newTask = await db
          .select()
          .from(tasks)
          .where(
            and(
              eq(tasks.taskCode, input.taskCode),
              eq(tasks.company_id, companyId)
            )
          )
          .limit(1);
        
        if (newTask.length === 0) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Erro ao criar atividade: não foi possível recuperar o ID",
          });
        }
        
        taskId = newTask[0].id;
        console.log("[CREATE_EXCEPTIONAL] Nova atividade criada, ID:", taskId, "Código:", input.taskCode);
      }

      // Verificar se já existe na programação semanal
      const existingWeekly = await db
        .select()
        .from(weeklyPlanning)
        .where(
          and(
            eq(weeklyPlanning.taskId, taskId),
            eq(weeklyPlanning.contractWeekNumber, input.weekNumber),
            eq(weeklyPlanning.company_id, companyId)
          )
        )
        .limit(1);

      if (existingWeekly.length === 0) {
        const now = new Date();
        await db.insert(weeklyPlanning).values({
          company_id: companyId,
          projectId: projectId,
          taskId: taskId,
          weekStartDate: weekStartDateStr,
          weekNumber: input.weekNumber,
          contractWeekNumber: input.weekNumber,
          plannedQuantity: input.plannedPercent.toString(),
          actualQuantity: "0",
          deviation: (-input.plannedPercent).toString(),
          status: "planned",
          createdAt: now,
          updatedAt: now,
        });
        console.log("[CREATE_EXCEPTIONAL] Adicionado ao weekly_planning - Semana:", input.weekNumber, "Percentual:", input.plannedPercent);
      } else {
        console.log("[CREATE_EXCEPTIONAL] Atividade já existe no weekly_planning para esta semana");
      }

      return {
        success: true,
        message: "Atividade adicionada à programação com sucesso",
        taskId,
      };
    }),

  /**
   * Registrar avanço diário de uma atividade
   */
  recordDailyProgress: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        taskId: z.number(),
        progressDate: z.date(),
        actualPercent: z.number(),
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

      try {
        await db.insert(dailyProgress).values({
          projectId: input.projectId,
          taskId: input.taskId,
          progressDate: input.progressDate,
          actualQuantity: input.actualPercent.toString(),
          notes: input.notes,
          recordedBy: ctx.user?.openId,
        });

        const task = await db
          .select()
          .from(tasks)
          .where(eq(tasks.id, input.taskId))
          .limit(1);

        if (task.length > 0) {
          const newPhysicalComplete = Math.min(
            100,
            (task[0].physicalCompletePct || 0) + input.actualPercent
          );
          
          const budgetedPoints = task[0].budgeted_points ? parseFloat(task[0].budgeted_points.toString()) : 0;
          const newActualPoints = (budgetedPoints * newPhysicalComplete) / 100;
          
          await db
            .update(tasks)
            .set({
              physicalCompletePct: newPhysicalComplete,
              actual_points: newActualPoints,
              updatedAt: new Date(),
            })
            .where(eq(tasks.id, input.taskId));

          const engine = new WeeklyDistributionEngine(input.projectId);
          await engine.saveWeeklyDistribution(input.taskId);
        }

        return {
          success: true,
          message: "Avanço registrado com sucesso",
        };
      } catch (error) {
        console.error("Erro ao registrar avanço:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao registrar avanço",
        });
      }
    }),

  /**
   * Excluir atividade da programação
   */
  excludeTask: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        taskId: z.number(),
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      console.log("[EXCLUIR] Iniciando exclusão:", { projectId: input.projectId, taskId: input.taskId });
      
      const db = await getDb();
      if (!db) {
        console.error("[EXCLUIR] Banco de dados não disponível");
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        console.error("[EXCLUIR] Usuário não tem company_id");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      try {
        const task = await db
          .select()
          .from(tasks)
          .where(eq(tasks.id, input.taskId))
          .limit(1);

        console.log("[EXCLUIR] Atividade encontrada:", task.length > 0 ? task[0].taskCode : "NÃO ENCONTRADA");

        if (task.length === 0) {
          throw new Error("Atividade não encontrada");
        }

        await db.insert(excludedTasks).values({
          projectId: input.projectId,
          taskId: input.taskId,
          company_id: companyId,
          excludedBy: ctx.user?.openId || "system",
          reason: input.reason || "Excluída da programação",
          originalStartDate: task[0].targetStartDate,
          originalEndDate: task[0].targetEndDate,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        console.log("[EXCLUIR] Inserido com sucesso em excludedTasks com company_id:", companyId);

        await db
          .delete(weeklyPlanning)
          .where(eq(weeklyPlanning.taskId, input.taskId));
        console.log("[EXCLUIR] Removido de weeklyPlanning");

        console.log("[EXCLUIR] Exclusão concluída com sucesso!");
        return {
          success: true,
          message: "Atividade excluída da programação",
        };
      } catch (error) {
        console.error("[EXCLUIR] Erro detalhado:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao excluir atividade: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Excluir múltiplas atividades da programação (exclusão em massa)
   */
  excludeMultipleTasks: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        taskIds: z.array(z.number()),
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      console.log("[EXCLUIR_MULTIPLO] Iniciando exclusão em massa:", { 
        projectId: input.projectId, 
        taskIds: input.taskIds,
        count: input.taskIds.length,
        reason: input.reason 
      });
      
      const db = await getDb();
      if (!db) {
        console.error("[EXCLUIR_MULTIPLO] Banco de dados não disponível");
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      if (input.taskIds.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Nenhuma atividade selecionada para exclusão",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        console.error("[EXCLUIR_MULTIPLO] Usuário não tem company_id");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Usuário não está associado a uma empresa",
        });
      }

      try {
        const tasksToExclude = await db
          .select()
          .from(tasks)
          .where(inArray(tasks.id, input.taskIds));

        console.log(`[EXCLUIR_MULTIPLO] Encontradas ${tasksToExclude.length} atividades para excluir`);

        if (tasksToExclude.length === 0) {
          throw new Error("Nenhuma atividade encontrada para exclusão");
        }

        let insertedCount = 0;
        for (const task of tasksToExclude) {
          await db.insert(excludedTasks).values({
            projectId: input.projectId,
            taskId: task.id,
            company_id: companyId,
            excludedBy: ctx.user?.openId || "system",
            reason: input.reason || "Exclusão em massa da programação",
            originalStartDate: task.targetStartDate,
            originalEndDate: task.targetEndDate,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          insertedCount++;
        }
        console.log(`[EXCLUIR_MULTIPLO] Inseridas ${insertedCount} atividades em excludedTasks com company_id: ${companyId}`);

        await db
          .delete(weeklyPlanning)
          .where(inArray(weeklyPlanning.taskId, input.taskIds));
        console.log(`[EXCLUIR_MULTIPLO] Removidas de weeklyPlanning`);

        console.log(`[EXCLUIR_MULTIPLO] Exclusão em massa concluída com sucesso!`);
        return {
          success: true,
          message: `${insertedCount} atividade(s) excluída(s) da programação`,
          excludedCount: insertedCount,
        };
      } catch (error) {
        console.error("[EXCLUIR_MULTIPLO] Erro detalhado:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao excluir atividades: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Reprogramar atividade (diretamente, sem excluir)
   */
  rescheduleTask: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        taskId: z.number(),
        newStartDate: z.string(),
        newEndDate: z.string(),
        reason: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      console.log("[RESCHEDULE] Iniciando reprogramação:", { 
        projectId: input.projectId, 
        taskId: input.taskId,
        newStartDate: input.newStartDate,
        newEndDate: input.newEndDate,
        reason: input.reason 
      });
      
      const db = await getDb();
      if (!db) {
        console.error("[RESCHEDULE] Banco de dados não disponível");
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      try {
        const task = await db
          .select()
          .from(tasks)
          .where(eq(tasks.id, input.taskId))
          .limit(1);

        if (task.length === 0) {
          throw new Error("Atividade não encontrada");
        }

        const currentTask = task[0];
        const currentPhysicalComplete = currentTask.physicalCompletePct || 0;
        
        const newStartDateStr = input.newStartDate;
        const newEndDateStr = input.newEndDate;
        
        console.log("[RESCHEDULE] Novas datas:", { newStartDateStr, newEndDateStr });
        console.log("[RESCHEDULE] Avanço atual:", currentPhysicalComplete, "%");

        await db.insert(rescheduling).values({
          projectId: input.projectId,
          taskId: input.taskId,
          originalWeekStartDate: currentTask.targetStartDate || new Date(),
          newWeekStartDate: newStartDateStr,
          originalPlannedQuantity: "100",
          newPlannedQuantity: (100 - currentPhysicalComplete).toString(),
          reason: input.reason || "Reprogramação de datas",
          rescheduledBy: ctx.user?.openId || "system",
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        console.log("[RESCHEDULE] Histórico registrado");

        await db
          .update(tasks)
          .set({
            targetStartDate: newStartDateStr,
            targetEndDate: newEndDateStr,
            updatedAt: new Date(),
          })
          .where(eq(tasks.id, input.taskId));
        console.log("[RESCHEDULE] Datas atualizadas");

        await db          .delete(weeklyPlanning)
          .where(eq(weeklyPlanning.taskId, input.taskId));
        console.log("[RESCHEDULE] Distribuição antiga removida");

        const engine = new WeeklyDistributionEngine(input.projectId);
        await engine.saveWeeklyDistribution(input.taskId);
        console.log("[RESCHEDULE] Nova distribuição calculada");

        console.log("[RESCHEDULE] Reprogramação concluída com sucesso!");
        return {
          success: true,
          message: `Atividade reprogramada para ${newStartDateStr} - ${newEndDateStr}. Avanço mantido: ${currentPhysicalComplete}%`,
        };
      } catch (error) {
        console.error("[RESCHEDULE] Erro detalhado:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao reprogramar atividade: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Reprogramar atividade excluída
   */
  restoreTask: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        taskId: z.number(),
        newStartDate: z.date().optional(),
        newEndDate: z.date().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      console.log("[RESTORE] Iniciando reprogramação:", { projectId: input.projectId, taskId: input.taskId });
      
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      try {
        await db
          .delete(excludedTasks)
          .where(
            and(
              eq(excludedTasks.projectId, input.projectId),
              eq(excludedTasks.taskId, input.taskId)
            )
          );
        console.log("[RESTORE] Removido de excludedTasks");

        if (input.newStartDate && input.newEndDate) {
          const newStartDateStr = formatDate(input.newStartDate);
          const newEndDateStr = formatDate(input.newEndDate);
          
          await db
            .update(tasks)
            .set({
              targetStartDate: newStartDateStr,
              targetEndDate: newEndDateStr,
              updatedAt: new Date(),
            })
            .where(eq(tasks.id, input.taskId));
          console.log("[RESTORE] Datas atualizadas:", { 
            newStartDate: newStartDateStr, 
            newEndDate: newEndDateStr 
          });
        }

        const engine = new WeeklyDistributionEngine(input.projectId);
        await engine.saveWeeklyDistribution(input.taskId);
        console.log("[RESTORE] Distribuição recalculada");

        return {
          success: true,
          message: "Atividade reprogramada com sucesso",
        };
      } catch (error) {
        console.error("[RESTORE] Erro detalhado:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao reprogramar atividade: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }),

  /**
   * Listar atividades excluídas
   */
  getExcludedTasks: protectedProcedure
    .input(z.object({ 
      projectId: z.number().optional(),
      search: z.string().optional(),
    }))
    .query(async ({ input, ctx }) => {
      console.log("[GET_EXCLUDED] Iniciando busca...");
      
      const db = await getDb();
      if (!db) {
        console.error("[GET_EXCLUDED] Banco de dados não disponível");
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      const companyId = ctx.user?.company_id;
      if (!companyId) {
        console.log("[GET_EXCLUDED] Usuário sem company_id, retornando vazio");
        return [];
      }
      
      console.log("[GET_EXCLUDED] Buscando excluídos para companyId:", companyId);

      const excluded = await db
        .select()
        .from(excludedTasks)
        .where(eq(excludedTasks.company_id, companyId))
        .orderBy(desc(excludedTasks.excludedAt));

      console.log("[GET_EXCLUDED] Encontrados na tabela excluded_tasks:", excluded.length);

      const result = [];
      for (const ex of excluded) {
        const task = await db
          .select()
          .from(tasks)
          .where(eq(tasks.id, ex.taskId))
          .limit(1);
        
        if (task.length > 0) {
          result.push({
            ...ex,
            task: task[0],
          });
        } else {
          console.log("[GET_EXCLUDED] Task não encontrada para taskId:", ex.taskId);
        }
      }

      // Filtrar por search (Activity ID ou Nome)
      let filteredResult = result;
      if (input.search && input.search.trim() !== "") {
        const searchLower = input.search.toLowerCase();
        filteredResult = result.filter(item => 
          item.task?.taskCode?.toLowerCase().includes(searchLower) ||
          item.task?.taskName?.toLowerCase().includes(searchLower)
        );
        console.log("[GET_EXCLUDED] Filtrado por search:", input.search, "resultados:", filteredResult.length);
      }

      console.log("[GET_EXCLUDED] Retornando:", filteredResult.length, "itens");
      return filteredResult;
    }),

  /**
   * Adicionar feriado
   */
  addHoliday: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        holidayDate: z.date(),
        name: z.string(),
        description: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      try {
        await db.insert(holidays).values({
          projectId: input.projectId,
          holidayDate: input.holidayDate,
          name: input.name,
          description: input.description,
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        const engine = new WeeklyDistributionEngine(input.projectId);
        await engine.recalculateAllTasks();

        return {
          success: true,
          message: "Feriado adicionado com sucesso",
        };
      } catch (error) {
        console.error("Erro ao adicionar feriado:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao adicionar feriado",
        });
      }
    }),

  /**
   * Remover feriado
   */
  removeHoliday: protectedProcedure
    .input(
      z.object({
        projectId: z.number(),
        holidayId: z.number(),
      })
    )
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Banco de dados não disponível",
        });
      }

      try {
        await db
          .delete(holidays)
          .where(
            and(
              eq(holidays.id, input.holidayId),
              eq(holidays.projectId, input.projectId)
            )
          );

        const engine = new WeeklyDistributionEngine(input.projectId);
        await engine.recalculateAllTasks();

        return {
          success: true,
          message: "Feriado removido com sucesso",
        };
      } catch (error) {
        console.error("Erro ao remover feriado:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao remover feriado",
        });
      }
    }),

  /**
   * Listar feriados
   */
  getHolidays: protectedProcedure
    .input(z.object({ projectId: z.number().optional() }))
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
        return [];
      }
      
      const contract = await db
        .select()
        .from(contracts)
        .where(eq(contracts.company_id, companyId))
        .limit(1);

      const contractId = contract.length > 0 ? contract[0].id : 1;
      
      return await db
        .select()
        .from(holidays)
        .where(eq(holidays.projectId, contractId))
        .orderBy(holidays.holidayDate);
    }),

  /**
   * Obter áreas disponíveis para a programação semanal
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
        .where(eq(tasks.contract_id, contractId));

      const areasSet = new Set<string>();
      for (const task of allTasks) {
        if (task.area && task.area.trim() !== "") {
          areasSet.add(task.area);
        }
      }

      return Array.from(areasSet).sort();
    }),

  /**
   * Obter disciplinas disponíveis para a programação semanal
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
        .where(eq(tasks.contract_id, contractId));

      const disciplinesSet = new Set<string>();
      for (const task of allTasks) {
        if (task.discipline && task.discipline.trim() !== "") {
          disciplinesSet.add(task.discipline);
        }
      }

      return Array.from(disciplinesSet).sort();
    }),

  /**
   * Obter tipos disponíveis para a programação semanal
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
        .where(eq(tasks.contract_id, contractId));

      const tiposSet = new Set<string>();
      for (const task of allTasks) {
        if (task.tipo && task.tipo.trim() !== "") {
          tiposSet.add(task.tipo);
        }
      }

      return Array.from(tiposSet).sort();
    }),

  /**
   * Obter avanço da semana -1
   */
  getWeekMinusOneProgress: protectedProcedure
    .input(z.object({ projectId: z.number().optional() }))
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

      const signatureDateRaw = contract[0].contract_signature_date;
      const signatureDate = parseLocalDate(signatureDateRaw);
      
      // CORREÇÃO: Usar a mesma lógica da semana 1
      let week1Start = getStartOfWeek(signatureDate);
      if (signatureDate.getDay() !== 1) {
        week1Start = getNextMonday(signatureDate);
      }
      
      const weekMinusOneStart = new Date(week1Start);
      weekMinusOneStart.setDate(week1Start.getDate() - 7);
      const weekMinusOneEnd = getEndOfWeek(weekMinusOneStart);

      const dailyData = await db
        .select()
        .from(dailyProgress)
        .where(
          and(
            eq(dailyProgress.company_id, companyId),
            gte(dailyProgress.progressDate, weekMinusOneStart),
            lte(dailyProgress.progressDate, weekMinusOneEnd)
          )
        );

      const dayNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
      const progressByDay = [];

      for (let i = 0; i < 7; i++) {
        const date = new Date(weekMinusOneStart);
        date.setDate(date.getDate() + i);
        const dateStr = formatDate(date);
        
        progressByDay.push({
          date: dateStr,
          dayName: dayNames[date.getDay()],
          dayOfWeek: date.getDay(),
          progress: dailyData.filter(d => 
            formatDate(d.progressDate) === dateStr
          ),
        });
      }

      return {
        weekNumber: -1,
        weekStartDate: weekMinusOneStart,
        weekEndDate: weekMinusOneEnd,
        progressByDay,
      };
    }),

  /**
   * Obter histórico de replanejamentos
   */
  getReschedulingHistory: protectedProcedure
    .input(z.object({ projectId: z.number().optional() }))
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
        return [];
      }

      const history = await db
        .select()
        .from(rescheduling)
        .where(eq(rescheduling.company_id, companyId))
        .orderBy(desc(rescheduling.createdAt));

      const result = [];
      for (const h of history) {
        const task = await db
          .select()
          .from(tasks)
          .where(eq(tasks.id, h.taskId))
          .limit(1);
        
        result.push({
          ...h,
          taskName: task.length > 0 ? task[0].taskName : "Atividade não encontrada",
        });
      }

      return result;
    }),
});

export { meetingRouter };