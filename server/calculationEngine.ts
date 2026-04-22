import { getDb } from "./db";
import { tasks, taskResources, sCurveData, weeklyPlanning } from "../drizzle/schema";
import { eq, and, lte, gte } from "drizzle-orm";

/**
 * Dados de Curva S para um ponto no tempo
 */
export interface SCurvePoint {
  date: Date;
  plannedAccumulatedPhysical: number;
  actualAccumulatedPhysical: number;
  projectedAccumulatedPhysical: number;
  plannedAccumulatedFinancial: number;
  actualAccumulatedFinancial: number;
  projectedAccumulatedFinancial: number;
  iprog: number; // % programado vs planejado
  icprog: number; // % realizado vs programado
}

/**
 * Motor de cálculo para indicadores de projeto
 */
export class CalculationEngine {
  /**
   * Calcular Curva S para um projeto em um período
   */
  async calculateSCurve(
    projectId: number,
    startDate: Date,
    endDate: Date
  ): Promise<SCurvePoint[]> {
    const db = await getDb();
    if (!db) return [];

    // Obter todas as atividades do projeto
    const projectTasks = await db
      .select()
      .from(tasks)
      .where(eq(tasks.projectId, projectId));

    if (projectTasks.length === 0) return [];

    // Obter custos de todas as atividades
    const allTaskResources = await db
      .select()
      .from(taskResources)
      .where(eq(taskResources.projectId, projectId));

    const taskCostsMap = new Map<number, { target: number; actual: number }>();
    for (const tr of allTaskResources) {
      const taskId = tr.taskId;
      const existing = taskCostsMap.get(taskId) || { target: 0, actual: 0 };

      if (tr.targetCost) existing.target += parseFloat(tr.targetCost);
      if (tr.actualRegularCost) existing.actual += parseFloat(tr.actualRegularCost);

      taskCostsMap.set(taskId, existing);
    }

    // Calcular pontos por dia
    const sCurvePoints: SCurvePoint[] = [];
    let currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      let plannedPhysical = 0;
      let actualPhysical = 0;
      let plannedFinancial = 0;
      let actualFinancial = 0;

      // Para cada atividade, calcular o que deveria estar completo até esta data
      for (const task of projectTasks) {
        if (!task.targetStartDate || !task.targetEndDate) continue;

        const taskStart = new Date(task.targetStartDate);
        const taskEnd = new Date(task.targetEndDate);

        // Verificar se a atividade já deveria ter começado
        if (currentDate >= taskStart && currentDate <= taskEnd) {
          // Calcular percentual esperado até esta data
          const totalDuration =
            (taskEnd.getTime() - taskStart.getTime()) / (1000 * 60 * 60 * 24);
          const elapsedDuration =
            (currentDate.getTime() - taskStart.getTime()) / (1000 * 60 * 60 * 24);
          const expectedProgress = Math.min(
            100,
            (elapsedDuration / totalDuration) * 100
          );

          // Adicionar à curva planejada
          const costs = taskCostsMap.get(task.id) || { target: 0, actual: 0 };
          plannedPhysical += expectedProgress;
          plannedFinancial += (costs.target * expectedProgress) / 100;

          // Adicionar progresso real se atividade já começou
          if (task.actualStartDate && currentDate >= new Date(task.actualStartDate)) {
            const actualProgress = Math.min(
              task.physicalCompletePct || 0,
              expectedProgress
            );
            actualPhysical += actualProgress;
            actualFinancial += (costs.actual * actualProgress) / 100;
          }
        } else if (currentDate > taskEnd) {
          // Atividade já terminou
          plannedPhysical += 100;
          plannedFinancial += taskCostsMap.get(task.id)?.target || 0;

          if (task.actualEndDate && currentDate >= new Date(task.actualEndDate)) {
            actualPhysical += task.physicalCompletePct || 0;
            actualFinancial += taskCostsMap.get(task.id)?.actual || 0;
          }
        }
      }

      // Normalizar para percentual (0-100)
      const totalTasks = projectTasks.length;
      plannedPhysical = (plannedPhysical / totalTasks) * 100;
      actualPhysical = Math.min(100, (actualPhysical / totalTasks) * 100);

      // Calcular projeção (linear)
      const projectedPhysical = Math.min(
        100,
        actualPhysical + (plannedPhysical - actualPhysical) * 0.8
      );
      const projectedFinancial = Math.min(
        plannedFinancial,
        actualFinancial + (plannedFinancial - actualFinancial) * 0.8
      );

      // Calcular indicadores
      const iprog =
        plannedPhysical > 0 ? (actualPhysical / plannedPhysical) * 100 : 0;
      const icprog =
        plannedPhysical > 0
          ? (actualPhysical / plannedPhysical) * (actualFinancial / plannedFinancial)
          : 0;

      sCurvePoints.push({
        date: new Date(currentDate),
        plannedAccumulatedPhysical: plannedPhysical,
        actualAccumulatedPhysical: actualPhysical,
        projectedAccumulatedPhysical: projectedPhysical,
        plannedAccumulatedFinancial: plannedFinancial,
        actualAccumulatedFinancial: actualFinancial,
        projectedAccumulatedFinancial: projectedFinancial,
        iprog: Math.round(iprog * 100) / 100,
        icprog: Math.round(icprog * 100) / 100,
      });

      // Avançar um dia
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return sCurvePoints;
  }

  /**
   * Distribuir quantidade de atividade por dias úteis (seg-sex)
   */
  async distributeActivityByWeekdays(
    taskId: number,
    totalQuantity: number,
    startDate: Date,
    endDate: Date
  ): Promise<Map<string, number>> {
    const distribution = new Map<string, number>();

    // Contar dias úteis
    let weekdayCount = 0;
    let currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      const dayOfWeek = currentDate.getDay();
      // 0 = domingo, 1-5 = seg-sex, 6 = sábado
      if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        weekdayCount++;
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    if (weekdayCount === 0) return distribution;

    // Distribuir quantidade igualmente por dia útil
    const quantityPerDay = totalQuantity / weekdayCount;
    currentDate = new Date(startDate);

    while (currentDate <= endDate) {
      const dayOfWeek = currentDate.getDay();
      if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        const dateStr = currentDate.toISOString().split("T")[0];
        distribution.set(dateStr, quantityPerDay);
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return distribution;
  }

  /**
   * Calcular desvio entre programado e realizado
   */
  async calculateDeviation(
    projectId: number,
    weekStartDate: Date
  ): Promise<{
    totalPlanned: number;
    totalActual: number;
    deviation: number;
    deviationPercent: number;
  }> {
    const db = await getDb();
    if (!db) {
      return {
        totalPlanned: 0,
        totalActual: 0,
        deviation: 0,
        deviationPercent: 0,
      };
    }

    const weekEndDate = new Date(weekStartDate);
    weekEndDate.setDate(weekEndDate.getDate() + 6);

    // Obter programação semanal
    const weeklyData = await db
      .select()
      .from(weeklyPlanning)
      .where(
        and(
          eq(weeklyPlanning.projectId, projectId),
          gte(weeklyPlanning.weekStartDate, weekStartDate),
          lte(weeklyPlanning.weekStartDate, weekEndDate)
        )
      );

    let totalPlanned = 0;
    let totalActual = 0;

    for (const wp of weeklyData) {
      if (wp.plannedQuantity) totalPlanned += parseFloat(wp.plannedQuantity);
      if (wp.actualQuantity) totalActual += parseFloat(wp.actualQuantity);
    }

    const deviation = totalActual - totalPlanned;
    const deviationPercent =
      totalPlanned > 0 ? (deviation / totalPlanned) * 100 : 0;

    return {
      totalPlanned,
      totalActual,
      deviation,
      deviationPercent: Math.round(deviationPercent * 100) / 100,
    };
  }

  /**
   * Salvar dados de Curva S no banco de dados
   */
  async saveSCurveData(
    projectId: number,
    sCurvePoints: SCurvePoint[]
  ): Promise<boolean> {
    const db = await getDb();
    if (!db) return false;

    try {
      for (const point of sCurvePoints) {
        await db.insert(sCurveData).values({
          projectId,
          dataDate: point.date,
          plannedAccumulatedPhysical: point.plannedAccumulatedPhysical.toString(),
          actualAccumulatedPhysical: point.actualAccumulatedPhysical.toString(),
          projectedAccumulatedPhysical: point.projectedAccumulatedPhysical.toString(),
          plannedAccumulatedFinancial: point.plannedAccumulatedFinancial.toString(),
          actualAccumulatedFinancial: point.actualAccumulatedFinancial.toString(),
          projectedAccumulatedFinancial: point.projectedAccumulatedFinancial.toString(),
          iprog: point.iprog,
          icprog: point.icprog,
        });
      }
      return true;
    } catch (error) {
      console.error("Erro ao salvar dados de Curva S:", error);
      return false;
    }
  }
}
