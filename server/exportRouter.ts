import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDb } from "./db";
import { getLatestProject, getProjectTasks, getProjectWbs } from "./dbHelpers";
import { TRPCError } from "@trpc/server";
import { format } from "date-fns";

const exportRouter = router({
  /**
   * Exportar Dashboard em CSV
   */
  exportDashboardCSV: protectedProcedure
    .input(
      z.object({
        projectId: z.number().optional(),
        startDate: z.date().optional(),
        endDate: z.date().optional(),
      })
    )
    .query(async ({ input }) => {
      const projectId = input.projectId || (await getLatestProject())?.id;
      if (!projectId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nenhum projeto encontrado",
        });
      }

      const projectTasks = await getProjectTasks(projectId);
      const wbsList = await getProjectWbs(projectId);

      const wbsMap = new Map(wbsList.map((w) => [w.id, w.wbsName]));

      // Construir CSV
      const headers = [
        "ID",
        "Task ID",
        "Nome",
        "Fase",
        "Data Início",
        "Data Fim",
        "Avanço Físico (%)",
        "Status",
      ];

      const rows = projectTasks.map((task) => [
        task.id,
        task.taskId,
        task.taskName,
        (task.wbsId ? wbsMap.get(task.wbsId) : null) || "Unknown",
        task.targetStartDate ? format(new Date(task.targetStartDate), "dd/MM/yyyy") : "",
        task.targetEndDate ? format(new Date(task.targetEndDate), "dd/MM/yyyy") : "",
        task.physicalCompletePct ?? 0,
        task.statusCode ?? "",
      ]);

      const csv = [
        headers.join(","),
        ...rows.map((row) => row.map((cell: any) => `"${cell}"`).join(",")),
      ].join("\n");

      return {
        filename: `dashboard-${format(new Date(), "yyyy-MM-dd-HHmmss")}.csv`,
        content: csv,
      };
    }),

  /**
   * Exportar Programação Semanal em CSV
   */
  exportMeetingCSV: protectedProcedure
    .input(
      z.object({
        projectId: z.number().optional(),
        startWeek: z.number().default(1),
        endWeek: z.number().default(6),
      })
    )
    .query(async ({ input }) => {
      const projectId = input.projectId || (await getLatestProject())?.id;
      if (!projectId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nenhum projeto encontrado",
        });
      }

      const projectTasks = await getProjectTasks(projectId);

      // Construir CSV
      const headers = ["Semana", "Data Início", "Data Fim", "Task ID", "Nome", "Avanço (%)"];

      const rows: any[] = [];

      for (let w = input.startWeek; w <= input.endWeek; w++) {
        // Aqui você buscaria as atividades da semana específica
        // Por enquanto, vamos usar um exemplo simplificado
        projectTasks.forEach((task) => {
          rows.push([
            w,
            "",
            "",
            task.taskId,
            task.taskName,
            task.physicalCompletePct ?? 0,
          ]);
        });
      }

      const csv = [
        headers.join(","),
        ...rows.map((row) => row.map((cell: any) => `"${cell}"`).join(",")),
      ].join("\n");

      return {
        filename: `meeting-${format(new Date(), "yyyy-MM-dd-HHmmss")}.csv`,
        content: csv,
      };
    }),

  /**
   * Exportar Gantt em CSV
   */
  exportGanttCSV: protectedProcedure
    .input(z.object({ projectId: z.number().optional() }))
    .query(async ({ input }) => {
      const projectId = input.projectId || (await getLatestProject())?.id;
      if (!projectId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nenhum projeto encontrado",
        });
      }

      const projectTasks = await getProjectTasks(projectId);
      const wbsList = await getProjectWbs(projectId);

      const wbsMap = new Map(wbsList.map((w) => [w.id, w.wbsName]));

      // Construir CSV
      const headers = [
        "ID",
        "Task ID",
        "Nome",
        "Fase",
        "Data Início",
        "Data Fim",
        "Duração (dias)",
        "Progresso (%)",
        "Status",
      ];

      const rows = projectTasks.map((task) => {
        const duration = task.targetEndDate && task.targetStartDate
          ? Math.ceil(
              (task.targetEndDate.getTime() - task.targetStartDate.getTime()) /
                (1000 * 60 * 60 * 24)
            )
          : 0;

        return [
          task.id,
          task.taskId,
          task.taskName,
          (task.wbsId ? wbsMap.get(task.wbsId) : null) || "Unknown",
          task.targetStartDate ? format(new Date(task.targetStartDate), "dd/MM/yyyy") : "",
          task.targetEndDate ? format(new Date(task.targetEndDate), "dd/MM/yyyy") : "",
          duration,
          task.physicalCompletePct ?? 0,
          task.statusCode ?? "",
        ];
      });

      const csv = [
        headers.join(","),
        ...rows.map((row) => row.map((cell: any) => `"${cell}"`).join(",")),
      ].join("\n");

      return {
        filename: `gantt-${format(new Date(), "yyyy-MM-dd-HHmmss")}.csv`,
        content: csv,
      };
    }),

  /**
   * Gerar dados para PDF (retorna JSON estruturado)
   */
  getDashboardPDFData: protectedProcedure
    .input(
      z.object({
        projectId: z.number().optional(),
        startDate: z.date().optional(),
        endDate: z.date().optional(),
      })
    )
    .query(async ({ input }) => {
      const projectId = input.projectId || (await getLatestProject())?.id;
      if (!projectId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Nenhum projeto encontrado",
        });
      }

      const projectTasks = await getProjectTasks(projectId);
      const wbsList = await getProjectWbs(projectId);

      return {
        title: "Dashboard de Programação",
        generatedAt: new Date(),
        projectId,
        tasks: projectTasks.slice(0, 50), // Limitar para PDF
        phases: wbsList,
      };
    }),
});

export { exportRouter };
