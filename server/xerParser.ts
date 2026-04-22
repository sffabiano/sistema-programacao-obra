import { createReadStream } from "fs";
import { createInterface } from "readline";
import iconv from "iconv-lite";

/**
 * Tipos de dados extraídos do XER
 */
export interface XerProject {
  projectId: string;
  projectName: string;
  projectShortName?: string;
  planStartDate?: Date;
  planEndDate?: Date;
  scheduledEndDate?: Date;
  calendarId?: string;
  criticalDurationHours?: number;
}

export interface XerWbs {
  wbsId: string;
  projectId: string;
  wbsName: string;
  wbsShortName?: string;
  parentWbsId?: string;
  phaseId?: string;
  sequenceNumber?: number;
  statusCode?: string;
  level: number;
}

export interface XerTask {
  taskId: string;
  projectId: string;
  wbsId?: string;
  taskCode?: string;
  taskName: string;
  taskType?: string;
  durationType?: string;
  statusCode?: string;
  physicalCompletePct: number;
  targetStartDate?: Date;
  targetEndDate?: Date;
  earlyStartDate?: Date;
  earlyEndDate?: Date;
  lateStartDate?: Date;
  lateEndDate?: Date;
  actualStartDate?: Date;
  actualEndDate?: Date;
  remainingDurationHours?: number;
  totalFloatHours?: number;
  freeFloatHours?: number;
  priorityType?: string;
  constraintType?: string;
  constraintDate?: Date;
  drivingPathFlag: boolean;
}

export interface XerTaskPredecessor {
  taskId: string;
  predecessorTaskId: string;
  predecessorType: string;
  lagHours: number;
}

export interface XerResource {
  resourceId: string;
  projectId: string;
  resourceName: string;
  resourceShortName?: string;
  resourceType?: string;
  defaultQtyPerHour?: number;
}

export interface XerTaskResource {
  taskId: string;
  resourceId?: string;
  targetQuantity?: number;
  actualRegularQuantity?: number;
  remainingQuantity?: number;
  targetCost?: number;
  actualRegularCost?: number;
  remainingCost?: number;
  targetStartDate?: Date;
  targetEndDate?: Date;
  actualStartDate?: Date;
  actualEndDate?: Date;
}

export interface XerData {
  project: XerProject;
  wbs: XerWbs[];
  tasks: XerTask[];
  taskPredecessors: XerTaskPredecessor[];
  resources: XerResource[];
  taskResources: XerTaskResource[];
}

/**
 * Parser XER do Primavera P6
 * Suporta encoding CP1252 (padrão do Primavera)
 */
export class XerParser {
  private data: XerData = {
    project: {} as XerProject,
    wbs: [],
    tasks: [],
    taskPredecessors: [],
    resources: [],
    taskResources: [],
  };

  private tableHeaders: Map<string, string[]> = new Map();
  private currentTable: string = "";

  /**
   * Converter data do formato Primavera para Date
   * Primavera pode usar: YYYY-MM-DD ou números seriais
   */
  private parseDate(value: string | number | undefined): Date | undefined {
    if (!value) return undefined;

    if (typeof value === "number") {
      // Formato serial (dias desde 1900-01-01 no Excel/Primavera)
      const baseDate = new Date(1900, 0, 1);
      const date = new Date(baseDate.getTime() + value * 24 * 60 * 60 * 1000);
      return date;
    }

    if (typeof value === "string") {
      // Tentar parsing de YYYY-MM-DD
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
    }

    return undefined;
  }

  /**
   * Converter número com suporte a separadores localizados
   */
  private parseNumber(value: string | undefined): number | undefined {
    if (!value) return undefined;
    // Suportar separadores: . ou ,
    const normalized = value.replace(",", ".");
    const num = parseFloat(normalized);
    return isNaN(num) ? undefined : num;
  }

  /**
   * Extrair valor de uma linha de dados usando headers
   */
  private extractValue(
    line: string,
    headers: string[],
    fieldName: string
  ): string {
    const parts = line.split("\t");
    const index = headers.indexOf(fieldName);
    return index >= 0 ? parts[index] || "" : "";
  }

  /**
   * Processar linha de header (%F)
   */
  private processHeaderLine(line: string): void {
    const parts = line.split("\t");
    if (parts.length > 0) {
      const headers = parts.slice(1); // Skip %F
      this.tableHeaders.set(this.currentTable, headers);
    }
  }

  /**
   * Processar linha de dados (%R)
   */
  private processDataLine(line: string): void {
    const parts = line.split("\t");
    if (parts.length === 0) return;

    const headers = this.tableHeaders.get(this.currentTable) || [];

    switch (this.currentTable) {
      case "PROJECT":
        this.processProjectLine(parts, headers);
        break;
      case "PROJWBS":
        this.processWbsLine(parts, headers);
        break;
      case "TASK":
        this.processTaskLine(parts, headers);
        break;
      case "TASKPRED":
        this.processPredecessorLine(parts, headers);
        break;
      case "RSRC":
        this.processResourceLine(parts, headers);
        break;
      case "TASKRSRC":
        this.processTaskResourceLine(parts, headers);
        break;
    }
  }

  /**
   * Processar linha PROJECT
   */
  private processProjectLine(parts: string[], headers: string[]): void {
    const extract = (field: string) => this.extractValue(parts.join("\\t"), headers, field);

    this.data.project = {
      projectId: extract("proj_id"),
      projectName: extract("proj_short_name") || extract("name_sep_char"),
      projectShortName: extract("proj_short_name"),
      planStartDate: this.parseDate(extract("plan_start_date")),
      planEndDate: this.parseDate(extract("plan_end_date")),
      scheduledEndDate: this.parseDate(extract("scd_end_date")),
      calendarId: extract("clndr_id"),
      criticalDurationHours: this.parseNumber(extract("critical_drtn_hr_cnt")),
    };
  }

  /**
   * Processar linha PROJWBS (fases)
   */
  private processWbsLine(parts: string[], headers: string[]): void {
    const extract = (field: string) => this.extractValue(parts.join("\\t"), headers, field);

    const wbs: XerWbs = {
      wbsId: extract("wbs_id"),
      projectId: extract("proj_id"),
      wbsName: extract("wbs_name"),
      wbsShortName: extract("wbs_short_name"),
      parentWbsId: extract("parent_wbs_id"),
      phaseId: extract("phase_id"),
      sequenceNumber: this.parseNumber(extract("seq_num")) as number | undefined,
      statusCode: extract("status_code"),
      level: 0,
    };

    this.data.wbs.push(wbs);
  }

  /**
   * Processar linha TASK (atividades)
   */
  private processTaskLine(parts: string[], headers: string[]): void {
    const extract = (field: string) => this.extractValue(parts.join("\\t"), headers, field);

    const task: XerTask = {
      taskId: extract("task_id"),
      projectId: extract("proj_id"),
      wbsId: extract("wbs_id"),
      taskCode: extract("task_code"),
      taskName: extract("task_name"),
      taskType: extract("task_type"),
      durationType: extract("duration_type"),
      statusCode: extract("status_code"),
      physicalCompletePct: this.parseNumber(extract("phys_complete_pct")) || 0,
      targetStartDate: this.parseDate(extract("target_start_date")),
      targetEndDate: this.parseDate(extract("target_end_date")),
      earlyStartDate: this.parseDate(extract("early_start_date")),
      earlyEndDate: this.parseDate(extract("early_end_date")),
      lateStartDate: this.parseDate(extract("late_start_date")),
      lateEndDate: this.parseDate(extract("late_end_date")),
      actualStartDate: this.parseDate(extract("act_start_date")),
      actualEndDate: this.parseDate(extract("act_end_date")),
      remainingDurationHours: this.parseNumber(extract("remain_drtn_hr_cnt")),
      totalFloatHours: this.parseNumber(extract("total_float_hr_cnt")),
      freeFloatHours: this.parseNumber(extract("free_float_hr_cnt")),
      priorityType: extract("priority_type"),
      constraintType: extract("cstr_type"),
      constraintDate: this.parseDate(extract("cstr_date")),
      drivingPathFlag: extract("driving_path_flag") === "Y",
    };

    this.data.tasks.push(task);
  }

  /**
   * Processar linha TASKPRED (dependências)
   */
  private processPredecessorLine(parts: string[], headers: string[]): void {
    const extract = (field: string) => this.extractValue(parts.join("\\t"), headers, field);

    const pred: XerTaskPredecessor = {
      taskId: extract("task_id"),
      predecessorTaskId: extract("pred_task_id"),
      predecessorType: extract("pred_type"),
      lagHours: this.parseNumber(extract("lag_hr_cnt")) || 0,
    };

    this.data.taskPredecessors.push(pred);
  }

  /**
   * Processar linha RSRC (recursos)
   */
  private processResourceLine(parts: string[], headers: string[]): void {
    const extract = (field: string) => this.extractValue(parts.join("\\t"), headers, field);

    const resource: XerResource = {
      resourceId: extract("rsrc_id"),
      projectId: extract("proj_id"),
      resourceName: extract("rsrc_name"),
      resourceShortName: extract("rsrc_short_name"),
      resourceType: extract("rsrc_type"),
      defaultQtyPerHour: this.parseNumber(extract("def_qty_per_hr")),
    };

    this.data.resources.push(resource);
  }

  /**
   * Processar linha TASKRSRC (alocação de recursos)
   */
  private processTaskResourceLine(parts: string[], headers: string[]): void {
    const extract = (field: string) => this.extractValue(parts.join("\\t"), headers, field);

    const taskResource: XerTaskResource = {
      taskId: extract("task_id"),
      resourceId: extract("rsrc_id"),
      targetQuantity: this.parseNumber(extract("target_qty")),
      actualRegularQuantity: this.parseNumber(extract("act_reg_qty")),
      remainingQuantity: this.parseNumber(extract("remain_qty")),
      targetCost: this.parseNumber(extract("target_cost")),
      actualRegularCost: this.parseNumber(extract("act_reg_cost")),
      remainingCost: this.parseNumber(extract("remain_cost")),
      targetStartDate: this.parseDate(extract("target_start_date")),
      targetEndDate: this.parseDate(extract("target_end_date")),
      actualStartDate: this.parseDate(extract("act_start_date")),
      actualEndDate: this.parseDate(extract("act_end_date")),
    };

    this.data.taskResources.push(taskResource);
  }

  /**
   * Parse arquivo XER (suporta CP1252)
   */
  async parse(filePath: string): Promise<XerData> {
    return new Promise((resolve, reject) => {
      const stream = createReadStream(filePath, { encoding: "binary" });
      const rl = createInterface({
        input: stream,
        crlfDelay: Infinity,
      });

      rl.on("line", (line: string) => {
        // Converter de CP1252 para UTF-8
        const decodedLine = iconv.decode(Buffer.from(line, "binary"), "CP1252");

        if (decodedLine.startsWith("%T")) {
          // Tipo de tabela
          const parts = decodedLine.split("\\t");
          this.currentTable = parts[1] || "";
        } else if (decodedLine.startsWith("%F")) {
          // Headers da tabela
          this.processHeaderLine(decodedLine);
        } else if (decodedLine.startsWith("%R")) {
          // Dados
          this.processDataLine(decodedLine);
        }
      });

      rl.on("close", () => {
        resolve(this.data);
      });

      rl.on("error", (err) => {
        reject(err);
      });
    });
  }
}

/**
 * Validar dados extraídos do XER
 */
export function validateXerData(data: XerData): string[] {
  const errors: string[] = [];

  if (!data.project.projectId) {
    errors.push("Projeto sem ID");
  }

  if (data.tasks.length === 0) {
    errors.push("Nenhuma atividade encontrada");
  }

  // Validar referências
  const wbsIds = new Set(data.wbs.map((w) => w.wbsId));
  const taskIds = new Set(data.tasks.map((t) => t.taskId));

  data.tasks.forEach((task) => {
    if (task.wbsId && !wbsIds.has(task.wbsId)) {
      errors.push(`Atividade ${task.taskId} referencia WBS inexistente: ${task.wbsId}`);
    }
  });

  data.taskPredecessors.forEach((pred) => {
    if (!taskIds.has(pred.taskId)) {
      errors.push(`Dependência referencia tarefa inexistente: ${pred.taskId}`);
    }
    if (!taskIds.has(pred.predecessorTaskId)) {
      errors.push(`Dependência referencia predecessora inexistente: ${pred.predecessorTaskId}`);
    }
  });

  return errors;
}
