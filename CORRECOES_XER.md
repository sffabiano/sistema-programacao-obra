# 🔧 Correções para Importação XER

## Resumo dos Problemas Encontrados

1. **Banco de dados não está sendo inicializado** - `.env.local` não está sendo carregado
2. **Parser XER usando separadores errados** - `"\\t"` em vez de `"\t"`
3. **Arquivo binário não está sendo decodificado** - Precisa suportar base64

---

## ✅ Correção 1: Arquivo `server/db.ts`

**O que fazer:** Adicionar carregamento explícito do `.env.local` no início do arquivo.

**Onde:** Na linha 1, após os imports, adicione:

```typescript
import * as dotenv from "dotenv";
import { resolve } from "path";

// Carregar .env.local explicitamente
dotenv.config({ path: resolve(process.cwd(), '.env.local') });
```

**Arquivo completo (primeiras linhas):**
```typescript
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users } from "../drizzle/schema";
import { ENV } from './_core/env';
import * as dotenv from "dotenv";
import { resolve } from "path";

// Carregar .env.local explicitamente
dotenv.config({ path: resolve(process.cwd(), '.env.local') });

let _db: ReturnType<typeof drizzle> | null = null;
```

**Status:** ✅ JÁ APLICADO

---

## ✅ Correção 2: Arquivo `server/xerParser.ts`

**O que fazer:** Corrigir separadores de tab de `"\\t"` para `"\t"` em 3 lugares.

### Local 1: Método `extractValue` (linha ~159)

**Antes:**
```typescript
const parts = line.split("\\t");
```

**Depois:**
```typescript
const parts = line.split("\t");
```

### Local 2: Método `processHeaderLine` (linha ~168)

**Antes:**
```typescript
const parts = line.split("\\t");
```

**Depois:**
```typescript
const parts = line.split("\t");
```

### Local 3: Método `processDataLine` (linha ~179)

**Antes:**
```typescript
const parts = line.split("\\t");
```

**Depois:**
```typescript
const parts = line.split("\t");
```

**Status:** ✅ JÁ APLICADO

---

## ⚠️ Correção 3: Arquivo `server/contractRouter.ts`

**O que fazer:** Adicionar suporte para decodificar arquivo binário (base64).

**Onde:** Na função `importXer`, substitua a linha que salva o arquivo (por volta da linha 139):

**Antes:**
```typescript
const tempFilePath = path.join(tempDir, `${Date.now()}_${input.fileName}`);
await fs.writeFile(tempFilePath, input.fileContent);
```

**Depois:**
```typescript
const tempFilePath = path.join(tempDir, `${Date.now()}_${input.fileName}`);

// Decodificar conteúdo: pode ser base64 ou string simples
let fileBuffer: Buffer;
try {
  // Tentar decodificar como base64
  fileBuffer = Buffer.from(input.fileContent, 'base64');
  // Verificar se é válido
  if (fileBuffer.length === 0) {
    throw new Error('Base64 vazio');
  }
} catch (e) {
  // Se não for base64 válido, usar como string UTF-8
  fileBuffer = Buffer.from(input.fileContent, 'utf-8');
}

await fs.writeFile(tempFilePath, fileBuffer);
```

**Status:** ⏳ PENDENTE - Você precisa aplicar esta correção manualmente

---

## 📋 Passo a Passo para Aplicar Correção 3

### Passo 1: Abrir arquivo `server/contractRouter.ts`

Use seu editor de código favorito (VSCode, Notepad++, etc.)

### Passo 2: Encontrar a função `importXer`

Procure por: `importXer: protectedProcedure`

### Passo 3: Localizar a linha de `writeFile`

Procure por: `await fs.writeFile(tempFilePath, input.fileContent);`

### Passo 4: Substituir o código

Copie o código "Depois" acima e substitua as linhas.

### Passo 5: Salvar arquivo

Pressione `Ctrl + S`

### Passo 6: Reiniciar servidor

No PowerShell:
```powershell
# Parar servidor (Ctrl + C)
# Reiniciar
pnpm dev
```

---

## 🧪 Testando as Correções

1. **Verificar se banco conecta:**
   - Abra http://localhost:5173/admin
   - Se não der erro de banco, está funcionando

2. **Importar arquivo XER:**
   - Vá para Admin
   - Clique em "Importar XER"
   - Selecione seu arquivo `OCERJ-2026-03-29-0.xer`
   - Clique em "Importar"

3. **Verificar se dados aparecem:**
   - Vá para Dashboard
   - Deve exibir dados do projeto importado

---

## 📝 Arquivo Completo Corrigido

Se tiver dificuldade em aplicar as correções manualmente, aqui está o arquivo `server/contractRouter.ts` completo com a correção:

```typescript
import { z } from "zod";
import {
  getContractConfig,
  upsertContractConfig,
  getContractWeek,
  getImportHistory,
} from "./dbHelpers";
import { XerImporter } from "./xerImporter";
import { TRPCError } from "@trpc/server";

/**
 * Schemas de validação
 */
const contractConfigSchema = z.object({
  contractSignatureDate: z.date(),
  totalContractValue: z.string().regex(/^\d+(\.\d{1,2})?$/),
  totalScheduledPoints: z.string().regex(/^\d+(\.\d{1,2})?$/),
});

/**
 * Router de contrato
 */
export const contractRouter = router({
  /**
   * Obter configuração atual do contrato
   */
  getConfig: protectedProcedure.query(async () => {
    const config = await getContractConfig();
    return config
      ? {
          contractSignatureDate: config.contractSignatureDate,
          totalContractValue: config.totalContractValue,
          totalScheduledPoints: config.totalScheduledPoints,
          valuePerPoint: config.valuePerPoint,
        }
      : null;
  }),

  /**
   * Atualizar configuração do contrato
   */
  updateConfig: protectedProcedure
    .input(contractConfigSchema)
    .mutation(async ({ input }) => {
      // Validar valores
      const totalValue = parseFloat(input.totalContractValue);
      const totalPoints = parseFloat(input.totalScheduledPoints);

      if (totalValue <= 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Valor total do contrato deve ser maior que zero",
        });
      }

      if (totalPoints <= 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Total de pontos deve ser maior que zero",
        });
      }

      // Calcular valor por ponto
      const valuePerPoint = (totalValue / totalPoints).toFixed(4);

      const result = await upsertContractConfig({
        contractSignatureDate: input.contractSignatureDate,
        totalContractValue: input.totalContractValue,
        totalScheduledPoints: input.totalScheduledPoints,
        valuePerPoint,
      });

      return result;
    }),

  /**
   * Obter semana atual do contrato
   */
  getCurrentWeek: protectedProcedure.query(async () => {
    const week = await getContractWeek(new Date());
    return { weekNumber: week || 0, date: new Date() };
  }),

  /**
   * Obter semana do contrato para uma data específica
   */
  getWeekForDate: protectedProcedure
    .input(z.object({ date: z.date() }))
    .query(async ({ input }) => {
      const week = await getContractWeek(input.date);
      return { weekNumber: week || 0, date: input.date };
    }),

  /**
   * Listar histórico de importações
   */
  listImports: protectedProcedure.query(async () => {
    return await getImportHistory();
  }),

  /**
   * Importar arquivo XER com conteúdo do arquivo
   */
  importXer: protectedProcedure
    .input(
      z.object({
        filePath: z.string(),
        fileName: z.string(),
        fileContent: z.string().optional(),
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (!input.fileContent) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Conteúdo do arquivo não fornecido",
        });
      }

      try {
        // Usar XerImporter para processar o arquivo
        const importer = new XerImporter();
        
        // Salvar arquivo temporário para parsing
        const fs = await import("fs").then(m => m.promises);
        const path = await import("path");
        const tempDir = path.join(process.cwd(), "temp");
        
        // Criar diretório temp se não existir
        try {
          await fs.mkdir(tempDir, { recursive: true });
        } catch (e) {
          // Diretório já existe
        }
        
        const tempFilePath = path.join(tempDir, `${Date.now()}_${input.fileName}`);
        
        // CORREÇÃO: Decodificar conteúdo: pode ser base64 ou string simples
        let fileBuffer: Buffer;
        try {
          // Tentar decodificar como base64
          fileBuffer = Buffer.from(input.fileContent, 'base64');
          // Verificar se é válido
          if (fileBuffer.length === 0) {
            throw new Error('Base64 vazio');
          }
        } catch (e) {
          // Se não for base64 válido, usar como string UTF-8
          fileBuffer = Buffer.from(input.fileContent, 'utf-8');
        }
        
        await fs.writeFile(tempFilePath, fileBuffer);
        
        // Importar XER
        const result = await importer.importXer(
          tempFilePath,
          input.fileName,
          ctx.user?.openId,
          input.notes
        );
        
        // Limpar arquivo temporário
        try {
          await fs.unlink(tempFilePath);
        } catch (e) {
          // Arquivo já foi deletado ou não existe
        }
        
        if (!result.success) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: `Erro ao importar XER: ${result.errors.join(", ")}`,
          });
        }
        
        return {
          success: true,
          xerImportId: result.xerImportId,
          message: "Arquivo XER importado com sucesso",
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Erro ao importar XER: ${errorMessage}`,
        });
      }
    }),
});
```

---

## ✅ Checklist de Aplicação

- [ ] Correção 1 (db.ts) - ✅ Já aplicada
- [ ] Correção 2 (xerParser.ts) - ✅ Já aplicada
- [ ] Correção 3 (contractRouter.ts) - ⏳ Você precisa aplicar
- [ ] Salvar arquivo
- [ ] Reiniciar servidor (`Ctrl + C` e `pnpm dev`)
- [ ] Testar importação de XER

---

## 🆘 Se Tiver Problemas

1. **Erro de sintaxe:** Verifique se copiou corretamente, sem quebras de linha extras
2. **Arquivo não salva:** Pressione `Ctrl + S` após editar
3. **Servidor não reinicia:** Verifique se não há erros de digitação
4. **Ainda dá erro de banco:** Verifique se `.env.local` está na pasta correta

---

**Próximo passo:** Aplique a Correção 3 e reinicie o servidor!
