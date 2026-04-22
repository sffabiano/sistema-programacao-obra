import * as XLSX from "xlsx";

export interface EAPRow {
  activityId: string;
  monthlyValues: Map<string, number>;
}

/**
 * Converte "FEV/2026" → "fev-2026"
 */
function formatMonthString(value: string): string | null {
  if (!value) return null;

  const mesesMap: Record<string, string> = {
    JAN: "jan",
    FEV: "fev",
    MAR: "mar",
    ABR: "abr",
    MAI: "mai",
    JUN: "jun",
    JUL: "jul",
    AGO: "ago",
    SET: "set",
    OUT: "out",
    NOV: "nov",
    DEZ: "dez",
  };

  const parts = value.toUpperCase().split("/");

  if (parts.length !== 2) return null;

  const mes = mesesMap[parts[0]];
  const ano = parts[1];

  if (!mes || !ano) return null;

  return `${mes}-${ano}`;
}

export class EAPExcelParser {
  static parseExcelBuffer(fileBuffer: Buffer): EAPRow[] {
    try {
      const workbook = XLSX.read(fileBuffer, {
        type: "buffer"
      });

      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      const rawData = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: null
      }) as any[][];

      if (rawData.length < 2) {
        throw new Error("Planilha vazia");
      }

      console.log(`[EAPParser] Total linhas: ${rawData.length}`);

      // HEADER REAL (linha 0 mesmo)
      const header = rawData[0];
      console.log("[EAPParser] HEADER:", header);

      const monthsMap: string[] = [];

      // MAPEAR COLUNAS
      for (let col = 1; col < header.length; col++) {
        const cell = header[col];

        if (!cell) continue;

        if (typeof cell === "string") {
          const formatted = formatMonthString(cell);

          if (formatted) {
            monthsMap[col] = formatted;
            console.log(`[EAPParser] Col ${col} → ${formatted}`);
          }
        }
      }

      if (monthsMap.length === 0) {
        throw new Error("Nenhum mês identificado no cabeçalho");
      }

      const results: EAPRow[] = [];

      let validCount = 0;

      // DADOS
      for (let i = 1; i < rawData.length; i++) {
        const row = rawData[i];

        if (!row) continue;

        const activityId = String(row[0] || "").trim();

        if (!activityId) continue;

        const monthlyValues = new Map<string, number>();

        for (let col = 1; col < row.length; col++) {
          const value = row[col];
          const month = monthsMap[col];

          if (!month || value == null) continue;

          let num = 0;

          if (typeof value === "number") {
            num = value;
          } else if (typeof value === "string") {
            num = parseFloat(
              value.replace(/\./g, "").replace(",", ".")
            );
          }

          if (!isNaN(num) && num !== 0) {
            monthlyValues.set(month, num);
          }
        }

        if (monthlyValues.size > 0) {
          results.push({
            activityId,
            monthlyValues,
          });

          validCount++;

          if (validCount <= 10) {
            console.log(
              `[EAPParser] ${activityId} → ${monthlyValues.size} meses`
            );
          }
        }
      }

      console.log(`[EAPParser] FINAL: ${validCount} válidos`);

      if (results.length === 0) {
        throw new Error("Nenhum dado EAP válido encontrado no arquivo");
      }

      return results;

    } catch (error) {
      throw new Error(
        `Erro ao importar dados EAP: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }
}