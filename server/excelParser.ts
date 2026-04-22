import * as XLSX from "xlsx";
import { classifyTask } from "./classificationUtils";

/**
 * Interface para dados extraídos da planilha Excel do Primavera
 */
export interface ExcelProgressRow {
  activityId: string;
  activityName: string;
  originalDuration: number;
  nonlaborUnitsPercentComplete: number;
  activityStatus: string;
  // DATAS DA LINHA DE BASE (BASELINE) - Colunas F/G
  baselineStartDate?: Date;
  baselineFinishDate?: Date;
  // DATAS DO CRONOGRAMA ATUAL (PROGRAMAÇÃO) - Colunas H/I
  scheduledStartDate?: Date;
  scheduledFinishDate?: Date;
  budgetedNonlaborUnits: number;
  actualNonlaborUnits: number;
  qtyEap?: number;
  level?: number;
  // CAMPOS DE HIERARQUIA
  area?: string;
  discipline?: string;
  subDiscipline?: string;
  wbsPath?: string;
  tipo?: string;
}

/**
 * Contexto hierárquico
 */
interface HierarchyContext {
  area: string;
  discipline: string;
  subDiscipline: string;
  wbsPath: string[];
  lastLevel: number;
}

/**
 * Parser para arquivos Excel exportados do Primavera P6
 * CAPTURA HIERARQUIA E CLASSIFICA ATIVIDADES POR PALAVRAS-CHAVE
 */
export class ExcelParser {
  /**
   * Verifica se uma linha é um Activity ID
   */
  static isActivityId(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    const trimmed = text.trim();
    const patterns = [
      /^[A-Z]{3,5}-[A-Z]-\d{6,9}$/,
      /^[A-Z]{3,5}-\d{6,9}$/,
      /^[A-Z]{3,5}-[A-Z]{2,}-\d+$/,
      /^[A-Z]{3,5}-[A-Z]-\d+$/,
    ];
    return patterns.some(pattern => pattern.test(trimmed));
  }

  /**
   * Extrai a área do texto
   */
  static extractArea(text: string): string | null {
    if (!text) return null;
    
    const patterns = [
      /-\s*([A-Z0-9\s]+)$/i,
      /([A-Z]{3,}(?:\s+\d{1,2})?)/i,
      /([A-Z]{3,})/i,
      /FAIXA DE DUTOS/i,
      /TRECHOS REMANESCENTES/i,
    ];
    
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        const area = match[1].trim().toUpperCase();
        if (area.length <= 50 && area.length >= 2) {
          return area;
        }
      }
    }
    
    if (text.length < 30 && text.length > 2 && !this.isActivityId(text)) {
      return text.toUpperCase();
    }
    
    return null;
  }

  /**
   * Calcula o nível de indentação
   */
  static getIndentationLevel(text: string): number {
    if (!text) return 0;
    const spacesMatch = text.match(/^ +/);
    if (spacesMatch) {
      const spaces = spacesMatch[0].length;
      return Math.floor(spaces / 2);
    }
    return 0;
  }

  static parseExcelBuffer(fileBuffer: Buffer): ExcelProgressRow[] {
    try {
      const workbook = XLSX.read(fileBuffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        throw new Error("Nenhuma aba encontrada no arquivo Excel");
      }

      const worksheet = workbook.Sheets[sheetName];
      const rawData = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,
        defval: "",
      }) as any[][];

      if (rawData.length < 1) {
        throw new Error("Arquivo Excel vazio ou sem dados");
      }

      console.log(`[ExcelParser] Total de linhas no Excel: ${rawData.length}`);

      // Encontrar o cabeçalho
      let headerRowIndex = 0;
      let headerRow: any[] = [];

      for (let i = 0; i < Math.min(15, rawData.length); i++) {
        const row = rawData[i];
        if (!row) continue;

        const firstCol = String(row[0] || "").toLowerCase();
        if (
          firstCol.includes("activity") ||
          firstCol.includes("id") ||
          (row[1] && String(row[1]).toLowerCase().includes("activity"))
        ) {
          headerRowIndex = i;
          headerRow = row;
          console.log(`[ExcelParser] Cabeçalho encontrado na linha ${i}`);
          break;
        }
      }

      if (headerRowIndex === 0 && (!headerRow || headerRow.length === 0)) {
        headerRow = rawData[0];
        console.log(`[ExcelParser] Usando linha 0 como cabeçalho`);
      }

      // Mapear colunas
      const columnMap: { [key: string]: number } = {};
      for (let col = 0; col < headerRow.length; col++) {
        const cell = String(headerRow[col] || "").toLowerCase();
        if (cell.includes("activity") && (cell.includes("id") || cell === "activity")) {
          columnMap.activityId = col;
        } else if (cell.includes("activity") && cell.includes("name")) {
          columnMap.activityName = col;
        } else if (cell.includes("status")) {
          columnMap.status = col;
        } else if (cell.includes("% complete") || (cell.includes("complete") && cell.includes("%"))) {
          columnMap.percentComplete = col;
        } else if (cell.includes("budget") || cell.includes("planned")) {
          columnMap.budgeted = col;
        } else if (cell.includes("actual")) {
          columnMap.actual = col;
        } else if (cell.includes("duration")) {
          columnMap.duration = col;
        } else if (cell.includes("start") && (cell.includes("plan") || cell.includes("bl"))) {
          columnMap.planStart = col;
        } else if (cell.includes("finish") && (cell.includes("plan") || cell.includes("bl"))) {
          columnMap.planFinish = col;
        } else if (cell.includes("start") && !cell.includes("plan") && !cell.includes("bl")) {
          columnMap.actualStart = col;
        } else if (cell.includes("finish") && !cell.includes("plan") && !cell.includes("bl")) {
          columnMap.actualFinish = col;
        } else if (cell.includes("qty") || cell.includes("eap")) {
          columnMap.qtyEap = col;
        }
      }

      console.log(`[ExcelParser] Mapeamento de colunas:`, columnMap);

      const results: ExcelProgressRow[] = [];
      let validCount = 0;
      
      // Estado para rastrear a hierarquia atual
      let currentArea = "";
      let currentDiscipline = "";
      let currentSubDiscipline = "";
      let currentWbsPath: string[] = [];
      let inArea = false;

      // Processar linhas após o cabeçalho
      for (let i = headerRowIndex + 1; i < rawData.length; i++) {
        const row = rawData[i];
        if (!row || row.length === 0) continue;

        const firstCol = row[0] ? String(row[0]) : "";
        if (!firstCol.trim()) continue;

        const trimmedText = firstCol.trim();
        
        // Verificar se é um Activity ID
        if (this.isActivityId(trimmedText)) {
          const progressRow = this.parseRow(row, i, columnMap);
          
          if (progressRow && this.isValidActivity(progressRow)) {
            // CLASSIFICAÇÃO INTELIGENTE baseada no nome da atividade
            const classification = classifyTask(progressRow.activityName, progressRow.activityId);
            
            // Usar hierarquia do Excel se existir, senão usar classificação
            progressRow.area = currentArea || classification.area;
            progressRow.discipline = currentDiscipline || classification.discipline;
            progressRow.subDiscipline = currentSubDiscipline || undefined;
            progressRow.wbsPath = currentWbsPath.filter(p => p).join(" / ") || undefined;
            progressRow.tipo = classification.type;
            
            results.push(progressRow);
            validCount++;
            
            if (validCount <= 30) {
              console.log(`[ExcelParser] Atividade: ${progressRow.activityId} | Área: ${progressRow.area} | Disciplina: ${progressRow.discipline} | Tipo: ${progressRow.tipo}`);
            }
          }
        } else {
          // É texto de hierarquia
          const isAreaLine = trimmedText.length > 20 && 
                             (trimmedText.includes("TECAM") || 
                              trimmedText.includes("GASLUB") || 
                              trimmedText.includes("OCERJ") ||
                              trimmedText.includes("FAIXA") ||
                              trimmedText.includes("CONSTRUÇÃO") ||
                              trimmedText.includes("PROJETO"));
          
          const isDisciplineLine = trimmedText.length > 5 && trimmedText.length < 50 && 
                                   !isAreaLine && 
                                   !this.isActivityId(trimmedText);
          
          const spacesMatch = firstCol.match(/^ +/);
          const indentLevel = spacesMatch ? Math.floor(spacesMatch[0].length / 2) : 0;
          
          if (isAreaLine || (indentLevel === 0 && trimmedText.length > 10)) {
            const newArea = this.extractArea(trimmedText);
            if (newArea) {
              currentArea = newArea;
              currentDiscipline = "";
              currentSubDiscipline = "";
              currentWbsPath = [trimmedText];
              inArea = true;
              console.log(`[ExcelParser] NOVA ÁREA: ${currentArea}`);
            } else {
              currentArea = trimmedText;
              currentDiscipline = "";
              currentSubDiscipline = "";
              currentWbsPath = [trimmedText];
            }
          } else if (isDisciplineLine && inArea) {
            if (indentLevel === 1 || (currentDiscipline === "" && trimmedText.length < 50)) {
              currentDiscipline = trimmedText;
              currentSubDiscipline = "";
              currentWbsPath = [currentArea, trimmedText];
              console.log(`[ExcelParser] Disciplina: ${currentDiscipline}`);
            } else if (indentLevel >= 2) {
              currentSubDiscipline = trimmedText;
              currentWbsPath = [currentArea, currentDiscipline, trimmedText];
              console.log(`[ExcelParser] Sub-disciplina: ${currentSubDiscipline}`);
            }
          }
        }
      }

      console.log(`[ExcelParser] Processadas: ${validCount} atividades válidas`);
      
      return results;
    } catch (error) {
      throw new Error(`Erro ao fazer parse do Excel: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private static isValidActivity(row: ExcelProgressRow): boolean {
    const validPattern = /^[A-Z]+-[A-Z]+-\d+$/;
    const isValid = validPattern.test(row.activityId);
    
    if (!isValid && row.budgetedNonlaborUnits === 0 && row.actualNonlaborUnits === 0) {
      return false;
    }
    
    return isValid || row.budgetedNonlaborUnits > 0;
  }

  private static parseRow(row: any[], rowIndex: number, columnMap: any): ExcelProgressRow | null {
    try {
      let activityIdRaw = columnMap.activityId !== undefined ? String(row[columnMap.activityId] || "") : "";
      const activityNameRaw = columnMap.activityName !== undefined ? String(row[columnMap.activityName] || "") : "";
      
      if (!activityIdRaw || typeof activityIdRaw !== "string") return null;
      if (activityIdRaw.trim() === "") return null;

      let activityId = activityIdRaw.trim();
      
      if (activityId.length > 64) {
        console.log(`[ExcelParser] Linha ${rowIndex}: ID muito longo ignorado: ${activityId.substring(0, 50)}...`);
        return null;
      }
      
      const isValidFormat = /^[A-Z]+-[A-Z]+-\d+$/.test(activityId);
      const budgetedPoints = columnMap.budgeted !== undefined ? this.parseNumber(row[columnMap.budgeted]) : 0;
      
      if (!isValidFormat && budgetedPoints === 0) {
        return null;
      }

      const activityName = activityNameRaw ? String(activityNameRaw).trim() : activityId;
      
      // CORREÇÃO CRÍTICA: Mapeamento correto das datas
      // Colunas F/G (BL Project Start/Finish) -> Baseline
      // Colunas H/I (Start/Finish) -> Scheduled (Cronograma Atual)
      const baselineStartDate = columnMap.planStart !== undefined ? this.parseDate(row[columnMap.planStart]) : undefined;
      const baselineFinishDate = columnMap.planFinish !== undefined ? this.parseDate(row[columnMap.planFinish]) : undefined;
      const scheduledStartDate = columnMap.actualStart !== undefined ? this.parseDate(row[columnMap.actualStart]) : undefined;
      const scheduledFinishDate = columnMap.actualFinish !== undefined ? this.parseDate(row[columnMap.actualFinish]) : undefined;
      
      const budgetedNonlaborUnits = budgetedPoints;
      const actualNonlaborUnits = columnMap.actual !== undefined ? this.parseNumber(row[columnMap.actual]) : 0;
      const originalDuration = columnMap.duration !== undefined ? this.parseNumber(row[columnMap.duration]) : 0;
      const percentComplete = columnMap.percentComplete !== undefined ? this.parsePercentage(row[columnMap.percentComplete]) : 0;
      const activityStatus = columnMap.status !== undefined ? String(row[columnMap.status] || "").trim() : "";
      const qtyEap = columnMap.qtyEap !== undefined ? this.parseNumber(row[columnMap.qtyEap]) : undefined;
      
      return {
        activityId: activityId,
        activityName: activityName,
        originalDuration: originalDuration,
        nonlaborUnitsPercentComplete: percentComplete,
        activityStatus: activityStatus,
        baselineStartDate,
        baselineFinishDate,
        scheduledStartDate,
        scheduledFinishDate,
        budgetedNonlaborUnits,
        actualNonlaborUnits,
        qtyEap: qtyEap,
      };
    } catch (error) {
      console.warn(`Erro ao fazer parse da linha ${rowIndex}:`, error);
      return null;
    }
  }

  private static parseDate(value: any): Date | undefined {
    if (!value || value === "") return undefined;
    if (value instanceof Date) {
      if (!isNaN(value.getTime())) return value;
      return undefined;
    }

    if (typeof value === "number") {
      const excelEpoch = new Date(1900, 0, 1);
      const days = value - 2;
      const date = new Date(excelEpoch.getTime() + days * 24 * 60 * 60 * 1000);
      if (!isNaN(date.getTime()) && date.getFullYear() >= 2000 && date.getFullYear() <= 2100) {
        return date;
      }
      return undefined;
    }

    if (typeof value === "string") {
      const str = value.trim();
      const num = parseFloat(str);
      if (!isNaN(num) && num > 40000 && num < 50000) {
        const excelEpoch = new Date(1900, 0, 1);
        const days = num - 2;
        const date = new Date(excelEpoch.getTime() + days * 24 * 60 * 60 * 1000);
        if (!isNaN(date.getTime()) && date.getFullYear() >= 2000 && date.getFullYear() <= 2100) {
          return date;
        }
      }
      
      const cleanStr = str.replace(/\s+[A-Z]$/, "").trim();
      const dateFormats = [
        (s: string) => {
          const match = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
          if (match) {
            const date = new Date(parseInt(match[3]), parseInt(match[2]) - 1, parseInt(match[1]));
            if (!isNaN(date.getTime())) return date;
          }
          return null;
        },
        (s: string) => {
          const match = s.match(/^(\d{2})-([A-Za-z]{3})-(\d{2})$/);
          if (match) {
            let year = parseInt(match[3]);
            year = year < 30 ? 2000 + year : 1900 + year;
            const months: {[key: string]: number} = {
              'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
              'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
            };
            const month = months[match[2]];
            if (month !== undefined) {
              const date = new Date(year, month, parseInt(match[1]));
              if (!isNaN(date.getTime())) return date;
            }
          }
          return null;
        },
        (s: string) => {
          const match = s.match(/^(\d{2})\/([A-Za-z]{3})\/(\d{2})$/);
          if (match) {
            let year = parseInt(match[3]);
            year = year < 30 ? 2000 + year : 1900 + year;
            const months: {[key: string]: number} = {
              'jan': 0, 'fev': 1, 'mar': 2, 'abr': 3, 'mai': 4, 'jun': 5,
              'jul': 6, 'ago': 7, 'set': 8, 'out': 9, 'nov': 10, 'dez': 11
            };
            const month = months[match[2].toLowerCase()];
            if (month !== undefined) {
              const date = new Date(year, month, parseInt(match[1]));
              if (!isNaN(date.getTime())) return date;
            }
          }
          return null;
        },
        (s: string) => {
          const match = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
          if (match) {
            const date = new Date(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]));
            if (!isNaN(date.getTime())) return date;
          }
          return null;
        }
      ];

      for (const parse of dateFormats) {
        const date = parse(cleanStr);
        if (date && !isNaN(date.getTime())) {
          const year = date.getFullYear();
          if (year >= 2000 && year <= 2100) {
            return date;
          }
        }
      }
    }

    return undefined;
  }

  private static parseNumber(value: any): number {
    if (value === null || value === undefined || value === "") return 0;
    
    if (typeof value === "string") {
      const normalized = value.replace(/\./g, "").replace(/,/g, ".");
      const num = parseFloat(normalized);
      return isNaN(num) ? 0 : num;
    }
    
    const num = Number(value);
    return isNaN(num) ? 0 : num;
  }

  private static parsePercentage(value: any): number {
    const num = this.parseNumber(value);
    if (num >= 0 && num <= 1) {
      return num * 100;
    }
    return Math.min(num, 100);
  }
}