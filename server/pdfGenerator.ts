import { format } from "date-fns";

/**
 * Gerar PDF de Dashboard (retorna Markdown que pode ser convertido a PDF)
 */
export function generateDashboardPDF(data: any): string {
  const content = `
# Dashboard de Programação

**Período:** ${format(new Date(data.startDate), "dd/MM/yyyy")} a ${format(new Date(data.endDate), "dd/MM/yyyy")}

## Indicadores

| Métrica | Valor |
|---------|-------|
| IPROG | ${data.indicators?.iprog.toFixed(1)}% |
| ICPROG | ${data.indicators?.icprog.toFixed(1)}% |
| Avanço Físico | ${data.summary?.currentStatus?.actualPhysical.toFixed(1)}% |
| Status | ${data.indicators?.message} |

## Curva S

| Data | Planejado | Realizado | Projeção |
|------|-----------|-----------|----------|
${data.sCurveData?.data.map((row: any) => 
  `| ${format(new Date(row.date), "dd/MM/yyyy")} | ${row.plannedPhysical.toFixed(2)}% | ${row.actualPhysical.toFixed(2)}% | ${row.projectedPhysical.toFixed(2)}% |`
).join("\n")}

## Rundown

| Semana | Pontos Plan. | Pontos Real. | Valor Plan. | Valor Real. |
|--------|-------------|-------------|------------|------------|
${data.rundown?.map((week: any) =>
  `| ${week.week} | ${week.plannedPoints.toFixed(2)} | ${week.actualPoints.toFixed(2)} | R$ ${week.plannedValue.toFixed(2)} | R$ ${week.actualValue.toFixed(2)} |`
).join("\n")}

---
Gerado em: ${format(new Date(), "dd/MM/yyyy HH:mm:ss")}
  `;

  return content;
}

/**
 * Gerar PDF de Reunião (retorna Markdown que pode ser convertido a PDF)
 */
export function generateMeetingPDF(data: any): string {
  const content = `
# Programação Semanal - Lookahead

**Período:** Semanas ${data.startWeek} a ${data.endWeek}

## Semana -1 (Avanço)

| Data | Programado | Realizado | Desvio |
|------|-----------|-----------|--------|
${data.weekMinusOne?.progressByDay.map((day: any) =>
  `| ${format(new Date(day.date), "dd/MM/yyyy")} | ${day.planned.toFixed(2)}% | ${day.actual.toFixed(2)}% | ${(day.planned - day.actual).toFixed(2)}% |`
).join("\n")}

## Programação Semanal (Semanas 1-6)

| Semana | Atividade | Avanço Planejado | Avanço Realizado |
|--------|-----------|-----------------|-----------------|
${data.weeklyPlanning?.map((week: any) =>
  `| ${week.week} | ${week.taskName} | ${week.plannedProgress.toFixed(2)}% | ${week.actualProgress.toFixed(2)}% |`
).join("\n")}

---
Gerado em: ${format(new Date(), "dd/MM/yyyy HH:mm:ss")}
  `;

  return content;
}

/**
 * Gerar PDF de Gantt (retorna Markdown que pode ser convertido a PDF)
 */
export function generateGanttPDF(data: any): string {
  const content = `
# Cronograma - Gantt

**Período:** ${format(new Date(data.startDate), "dd/MM/yyyy")} a ${format(new Date(data.endDate), "dd/MM/yyyy")}

## Atividades

| ID | Tarefa | Fase | Data Início | Data Fim | Duração | Progresso | Status |
|----|--------|------|-------------|----------|---------|-----------|--------|
${data.tasks?.map((task: any) => {
  const duration = task.endDate && task.startDate
    ? Math.ceil((new Date(task.endDate).getTime() - new Date(task.startDate).getTime()) / (1000 * 60 * 60 * 24))
    : 0;
  return `| ${task.id} | ${task.name} | ${task.wbsName} | ${format(new Date(task.startDate), "dd/MM/yyyy")} | ${format(new Date(task.endDate), "dd/MM/yyyy")} | ${duration}d | ${task.progress}% | ${task.status} |`;
}).join("\n")}

## Legenda

- **Concluída**: Status = Completed
- **Em Progresso**: Progress > 0
- **Planejada**: Progress = 0

---
Gerado em: ${format(new Date(), "dd/MM/yyyy HH:mm:ss")}
  `;

  return content;
}

/**
 * Converter Markdown para PDF simples (texto)
 * Nota: Para PDF real, use 'html-pdf' ou 'puppeteer'
 */
export function convertMarkdownToPDF(markdown: string): Buffer {
  const buffer = Buffer.from(markdown, "utf-8");
  return buffer;
}
