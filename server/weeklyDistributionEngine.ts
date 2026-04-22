import { getDb } from "./db";
import { tasks, weeklyPlanning, holidays, contracts } from "../drizzle/schema";
import { eq, and } from "drizzle-orm";

/**
 * Motor de distribuição semanal de percentuais
 */
export class WeeklyDistributionEngine {
  private projectId: number;
  private workHoursPerDay: { [key: number]: number } = {
    1: 9,  // Segunda: 9h
    2: 9,  // Terça: 9h
    3: 9,  // Quarta: 9h
    4: 9,  // Quinta: 9h
    5: 8,  // Sexta: 8h
    6: 0,  // Sábado: 0
    0: 0,  // Domingo: 0
  };

  constructor(projectId: number) {
    this.projectId = projectId;
  }

  /**
   * Verificar se uma data é feriado
   */
  async isHoliday(date: Date): Promise<boolean> {
    const db = await getDb();
    if (!db) return false;

    const dateStr = date.toISOString().split('T')[0];
    const holiday = await db
      .select()
      .from(holidays)
      .where(
        and(
          eq(holidays.projectId, this.projectId),
          eq(holidays.holidayDate, new Date(dateStr))
        )
      )
      .limit(1);

    return holiday.length > 0;
  }

  /**
   * Verificar se um dia é útil (seg-sex, não feriado)
   */
  async isWeekday(date: Date): Promise<boolean> {
    const dayOfWeek = date.getDay();
    const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
    const isHoliday = await this.isHoliday(date);
    return isWeekday && !isHoliday;
  }

  /**
   * Contar dias úteis entre duas datas
   */
  async countWeekdays(startDate: Date, endDate: Date): Promise<number> {
    let count = 0;
    let currentDate = new Date(startDate);
    
    while (currentDate <= endDate) {
      if (await this.isWeekday(currentDate)) {
        count++;
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    return count;
  }

  /**
   * Obter a data de assinatura do contrato da empresa
   */
  async getContractSignatureDate(companyId: number): Promise<Date | null> {
    const db = await getDb();
    if (!db) return null;

    const contract = await db
      .select()
      .from(contracts)
      .where(eq(contracts.company_id, companyId))
      .limit(1);

    if (contract.length === 0) return null;
    return new Date(contract[0].contract_signature_date);
  }

  /**
   * Calcular a semana do contrato para uma data
   */
  async getContractWeekNumber(date: Date, companyId: number): Promise<number> {
    const signatureDate = await this.getContractSignatureDate(companyId);
    if (!signatureDate) return 1;

    const getNextMonday = (date: Date): Date => {
      const d = new Date(date);
      const day = d.getDay();
      const daysToMonday = day === 0 ? 1 : (8 - day) % 7;
      if (daysToMonday === 0) return d;
      d.setDate(d.getDate() + daysToMonday);
      return d;
    };

    const week1Start = getNextMonday(signatureDate);
    const diffTime = date.getTime() - week1Start.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    let contractWeek = Math.floor(diffDays / 7) + 1;
    
    if (contractWeek < 1) contractWeek = 1;
    return contractWeek;
  }

  /**
   * Distribuir percentual total pelos dias úteis da atividade
   */
  async distributeByWeekdays(
    taskId: number,
    totalPercent: number,
    startDate: Date,
    endDate: Date
  ): Promise<Map<string, number>> {
    const distribution = new Map<string, number>();
    
    const isSameDay = startDate.toDateString() === endDate.toDateString();
    
    if (isSameDay) {
      if (await this.isWeekday(startDate)) {
        const dateStr = startDate.toISOString().split('T')[0];
        distribution.set(dateStr, totalPercent);
      }
      return distribution;
    }
    
    const weekdayCount = await this.countWeekdays(startDate, endDate);
    
    if (weekdayCount === 0) return distribution;
    
    const percentPerDay = totalPercent / weekdayCount;
    
    let currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      if (await this.isWeekday(currentDate)) {
        const dateStr = currentDate.toISOString().split('T')[0];
        distribution.set(dateStr, percentPerDay);
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }
    
    return distribution;
  }

  /**
   * Agrupar distribuição por semana do contrato
   */
  async groupByContractWeek(
    distribution: Map<string, number>,
    companyId: number
  ): Promise<Map<number, { weekStartDate: Date; totalPercent: number }>> {
    const weeklyMap = new Map<number, { weekStartDate: Date; totalPercent: number }>();
    
    const signatureDate = await this.getContractSignatureDate(companyId);
    if (!signatureDate) return weeklyMap;

    const getNextMonday = (date: Date): Date => {
      const d = new Date(date);
      const day = d.getDay();
      const daysToMonday = day === 0 ? 1 : (8 - day) % 7;
      if (daysToMonday === 0) return d;
      d.setDate(d.getDate() + daysToMonday);
      return d;
    };
    
    const week1Start = getNextMonday(signatureDate);
    
    for (const [dateStr, percent] of distribution) {
      const date = new Date(dateStr);
      
      const diffTime = date.getTime() - week1Start.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      let contractWeek = Math.floor(diffDays / 7) + 1;
      
      if (contractWeek < 1) contractWeek = 1;
      
      const weekStartDate = new Date(date);
      const dayOfWeek = date.getDay();
      const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      weekStartDate.setDate(date.getDate() - daysToMonday);
      weekStartDate.setHours(0, 0, 0, 0);
      
      if (weeklyMap.has(contractWeek)) {
        const existing = weeklyMap.get(contractWeek)!;
        existing.totalPercent += percent;
      } else {
        weeklyMap.set(contractWeek, {
          weekStartDate,
          totalPercent: percent,
        });
      }
    }
    
    return weeklyMap;
  }

  /**
   * Salvar distribuição semanal no banco
   */
  async saveWeeklyDistribution(taskId: number): Promise<void> {
    const db = await getDb();
    if (!db) return;

    // Buscar atividade
    const taskResult = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, taskId))
      .limit(1);

    if (taskResult.length === 0) return;
    const task = taskResult[0];

    if (!task.targetStartDate || !task.targetEndDate) return;
    if (!task.company_id) return;

    const companyId = task.company_id;

    // Buscar data de assinatura do contrato
    const signatureDate = await this.getContractSignatureDate(companyId);
    if (!signatureDate) {
      console.log(`[WeeklyDistribution] Empresa ${companyId} sem contrato configurado`);
      return;
    }

    // Calcular percentual restante (100% - já realizado)
    const remainingPercent = 100 - (task.physicalCompletePct || 0);
    if (remainingPercent <= 0) return;

    // Distribuir percentual restante pelos dias úteis restantes
    const distribution = await this.distributeByWeekdays(
      taskId,
      remainingPercent,
      new Date(task.targetStartDate),
      new Date(task.targetEndDate)
    );

    // Agrupar por semana do contrato
    const weeklyGroups = await this.groupByContractWeek(distribution, companyId);

    // Salvar no weekly_planning
    for (const [contractWeek, data] of weeklyGroups) {
      // Verificar se já existe registro
      const existing = await db
        .select()
        .from(weeklyPlanning)
        .where(
          and(
            eq(weeklyPlanning.projectId, this.projectId),
            eq(weeklyPlanning.taskId, taskId),
            eq(weeklyPlanning.contractWeekNumber, contractWeek),
            eq(weeklyPlanning.company_id, companyId)
          )
        )
        .limit(1);

      const plannedQuantity = data.totalPercent;

      if (existing.length > 0) {
        await db
          .update(weeklyPlanning)
          .set({
            plannedQuantity: plannedQuantity.toString(),
            weekStartDate: data.weekStartDate,
            weekNumber: contractWeek,
            updatedAt: new Date(),
          })
          .where(eq(weeklyPlanning.id, existing[0].id));
      } else {
        await db.insert(weeklyPlanning).values({
          company_id: companyId,
          projectId: this.projectId,
          taskId: taskId,
          weekStartDate: data.weekStartDate,
          weekNumber: contractWeek,
          contractWeekNumber: contractWeek,
          plannedQuantity: plannedQuantity.toString(),
          actualQuantity: "0",
          deviation: (-plannedQuantity).toString(),
          status: "planned",
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
    }
  }

  /**
   * Recalcular distribuição para todas as atividades do projeto
   */
  async recalculateAllTasks(): Promise<void> {
    const db = await getDb();
    if (!db) return;

    const allTasks = await db
      .select()
      .from(tasks)
      .where(eq(tasks.projectId, this.projectId));

    for (const task of allTasks) {
      await this.saveWeeklyDistribution(task.id);
    }
  }
}