import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { tasks, wbs, taskPredecessors, contracts } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { eq, and, sql } from "drizzle-orm";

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

// Regex para identificar atividades de nível folha
const ACTIVITY_ID_PATTERN = /^[A-Z]+-[A-Z]+-\d+$/;

// Extrair disciplina (mantido para compatibilidade)
const extractDiscipline = (activityId: string): string => {
  if (!activityId) return "";
  const parts = activityId.split("-");
  if (parts.length >= 2) {
    return parts[1].toUpperCase();
  }
  return activityId.charAt(0).toUpperCase();
};

// Mapeamento de disciplinas (para exibição)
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

const ganttRouter = router({
  /**
   * Obter todas as atividades para o Gantt (usando contratos)
   */
  getAllTasks: protectedProcedure
    .input(
      z.object({
        area: z.string().optional(),
        discipline: z.string().optional(),
        tipo: z.string().optional(),
        search: z.string().optional(),
        startDate: z.date().optional(),
        endDate: z.date().optional(),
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

      // CORREÇÃO: Buscar com SQL raw para evitar conversão de data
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
          AND task_code REGEXP '^[A-Z]+-[A-Z]+-[0-9]+$'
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
      
      if (input.search) {
        tasksQuery = sql`${tasksQuery} AND (task_code LIKE ${`%${input.search}%`} OR task_name LIKE ${`%${input.search}%`})`;
      }
      
      const allTasksResult = await db.execute(tasksQuery);
      const leafTasksRaw = allTasksResult[0] as any[];
      
      // Converter para objetos
      let leafTasks = leafTasksRaw.map(row => ({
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
      }));

      // Filtrar por datas (se necessário)
      if (input.startDate && input.endDate) {
        const startDateStr = toDateString(input.startDate);
        const endDateStr = toDateString(input.endDate);
        leafTasks = leafTasks.filter(task => {
          if (!task.targetStartDate || !task.targetEndDate) return false;
          return task.targetStartDate <= endDateStr && task.targetEndDate >= startDateStr;
        });
      }

      // Mapear para o formato do Gantt
      const ganttTasks = leafTasks.map(task => {
        const discipline = task.discipline || extractDiscipline(task.taskCode || "");
        const startDate = task.targetStartDate;
        const endDate = task.targetEndDate;
        
        let duration = 0;
        if (startDate && endDate) {
          const start = new Date(startDate);
          const end = new Date(endDate);
          duration = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        }

        return {
          id: task.id,
          taskId: task.taskCode || task.taskId,
          taskCode: task.taskCode,
          taskName: task.taskName,
          area: task.area || "-",
          tipo: task.tipo || "-",
          startDate: toDateString(startDate),
          endDate: toDateString(endDate),
          physicalCompletePct: task.physicalCompletePct || 0,
          statusCode: task.statusCode || "",
          discipline: discipline,
          disciplineName: disciplineNames[discipline] || discipline,
          duration: duration,
          budgetedPoints: task.budgeted_points ? parseFloat(task.budgeted_points.toString()) : 0,
          actualPoints: task.actual_points ? parseFloat(task.actual_points.toString()) : 0,
        };
      });

      // Ordenar por data de início
      ganttTasks.sort((a, b) => {
        if (!a.startDate) return 1;
        if (!b.startDate) return -1;
        return a.startDate.localeCompare(b.startDate);
      });

      return {
        tasks: ganttTasks,
        total: ganttTasks.length,
      };
    }),

  /**
   * Obter áreas disponíveis para o Gantt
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
   * Obter disciplinas disponíveis para o Gantt (como strings)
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
   * Obter tipos disponíveis para o Gantt (como strings)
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
   * Obter dados para visualização Gantt (compatibilidade com versão anterior)
   */
  getGanttData: protectedProcedure
    .input(
      z.object({
        projectId: z.number().optional(),
        startDate: z.date().optional(),
        endDate: z.date().optional(),
        filterByPhase: z.number().optional(),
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

      // Obter todas as atividades com SQL raw
      let tasksQuery = sql`
        SELECT 
          id, task_id, task_name, target_start_date, target_end_date,
          actual_start_date, actual_end_date, physical_complete_pct, status_code,
          wbs_id, task_code
        FROM tasks 
        WHERE contract_id = ${contractId}
          AND task_code REGEXP '^[A-Z]+-[A-Z]+-[0-9]+$'
      `;
      
      const allTasksResult = await db.execute(tasksQuery);
      let leafTasks = allTasksResult[0] as any[];

      if (input.startDate && input.endDate) {
        const startDateStr = toDateString(input.startDate);
        const endDateStr = toDateString(input.endDate);
        leafTasks = leafTasks.filter((task: any) => {
          if (!task.target_start_date || !task.target_end_date) return false;
          return task.target_start_date <= endDateStr && task.target_end_date >= startDateStr;
        });
      }

      // Buscar WBS (fases)
      const wbsList = await db
        .select()
        .from(wbs)
        .where(eq(wbs.projectId, contractId));

      // Obter dependências
      const dependencies = await db
        .select()
        .from(taskPredecessors)
        .where(eq(taskPredecessors.projectId, contractId));

      const wbsMap = new Map(wbsList.map((w) => [w.id, w]));

      const ganttTasks = leafTasks.map((task: any) => ({
        id: task.id,
        taskId: task.task_id,
        name: task.task_name,
        wbsId: task.wbs_id,
        wbsName: (task.wbs_id ? wbsMap.get(task.wbs_id) : null)?.wbsName || "Unknown",
        startDate: toDateString(task.target_start_date),
        endDate: toDateString(task.target_end_date),
        actualStartDate: toDateString(task.actual_start_date),
        actualEndDate: toDateString(task.actual_end_date),
        progress: task.physical_complete_pct || 0,
        status: task.status_code,
        duration: task.target_end_date && task.target_start_date
          ? Math.ceil(
              (new Date(task.target_end_date).getTime() - new Date(task.target_start_date).getTime()) /
                (1000 * 60 * 60 * 24)
            )
          : 0,
      }));

      const ganttDependencies = dependencies
        .map((dep) => {
          const taskId = leafTasks.find((t: any) => t.id === dep.taskId)?.id;
          const predecessorId = leafTasks.find(
            (t: any) => t.id === dep.predecessorTaskId
          )?.id;

          if (!taskId || !predecessorId) return null;

          return {
            from: predecessorId,
            to: taskId,
            type: dep.predecessorType || "FS",
            lag: dep.lagHours || 0,
          };
        })
        .filter((d) => d !== null);

      return {
        tasks: ganttTasks,
        dependencies: ganttDependencies,
        phases: wbsList.map((w) => ({
          id: w.id,
          name: w.wbsName,
          level: w.level,
        })),
        validationErrors: [],
      };
    }),

  /**
   * Obter filtros disponíveis para Gantt
   */
  getGanttFilters: protectedProcedure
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

      const contractId = contract[0].id;

      const wbsList = await db
        .select()
        .from(wbs)
        .where(eq(wbs.projectId, contractId));

      const allTasks = await db
        .select()
        .from(tasks)
        .where(eq(tasks.contract_id, contractId));

      const leafTasks = allTasks.filter(task => {
        const taskCode = task.taskCode || "";
        return ACTIVITY_ID_PATTERN.test(taskCode);
      });

      const statuses = Array.from(
        new Set(leafTasks.map((t) => t.statusCode).filter(Boolean))
      );

      const dates = leafTasks
        .filter((t) => t.targetStartDate && t.targetEndDate)
        .map((t) => ({
          start: new Date(t.targetStartDate!),
          end: new Date(t.targetEndDate!),
        }));

      const minDate =
        dates.length > 0
          ? new Date(Math.min(...dates.map((d) => d.start.getTime())))
          : new Date();

      const maxDate =
        dates.length > 0
          ? new Date(Math.max(...dates.map((d) => d.end.getTime())))
          : new Date();

      return {
        phases: wbsList.map((p) => ({
          id: p.id,
          name: p.wbsName,
        })),
        statuses,
        dateRange: {
          min: minDate,
          max: maxDate,
        },
      };
    }),

  /**
   * Exportar dados do Gantt para CSV
   */
  exportGanttCSV: protectedProcedure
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

      const contractId = contract[0].id;

      const allTasks = await db
        .select()
        .from(tasks)
        .where(eq(tasks.contract_id, contractId));

      const leafTasks = allTasks.filter(task => {
        const taskCode = task.taskCode || "";
        return ACTIVITY_ID_PATTERN.test(taskCode);
      });

      const wbsList = await db
        .select()
        .from(wbs)
        .where(eq(wbs.projectId, contractId));

      const headers = [
        "ID",
        "Task ID",
        "Nome",
        "Fase",
        "Disciplina",
        "Data Início",
        "Data Fim",
        "Duração (dias)",
        "Progresso (%)",
        "Status",
      ];

      const wbsMap = new Map(wbsList.map((w) => [w.id, w.wbsName]));

      const rows = leafTasks.map((task) => {
        const duration = task.targetEndDate && task.targetStartDate
          ? Math.ceil(
              (new Date(task.targetEndDate).getTime() - new Date(task.targetStartDate).getTime()) /
                (1000 * 60 * 60 * 24)
            )
          : 0;

        const discipline = task.discipline || extractDiscipline(task.taskCode || "");

        return [
          task.id,
          task.taskId,
          task.taskName,
          (task.wbsId ? wbsMap.get(task.wbsId) : null) || "Unknown",
          discipline,
          task.targetStartDate ? toDateString(task.targetStartDate) : "",
          task.targetEndDate ? toDateString(task.targetEndDate) : "",
          duration,
          task.physicalCompletePct ?? 0,
          task.statusCode ?? "",
        ];
      });

      const csv = [
        headers.join(","),
        ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
      ].join("\n");

      return {
        filename: `gantt-${new Date().toISOString().split("T")[0]}.csv`,
        content: csv,
      };
    }),
});

export { ganttRouter };