# Guia de Teste com Arquivo XER

## O que é um Arquivo XER?

Um arquivo XER é um formato de exportação do Primavera P6 que contém toda a estrutura de um projeto, incluindo:

- **Projeto**: Informações gerais (nome, datas, calendário)
- **WBS (Work Breakdown Structure)**: Fases e estrutura hierárquica
- **Tarefas**: Atividades com datas, durações e dependências
- **Recursos**: Pessoas, equipamentos e materiais
- **Alocações**: Vinculação de recursos às tarefas
- **Dependências**: Relacionamento entre tarefas (FS, SS, FF, SF)

## Estrutura de um Arquivo XER

Um arquivo XER é um arquivo de texto com a seguinte estrutura:

```
%T	PROJWBS
%F	wbs_id	wbs_name	wbs_short_name	parent_wbs_id	proj_id	seq_num	status_code
%R	1	Projeto Exemplo	PROJ	0	1	1	TK
%R	2	Fase 1	FASE1	1	1	1	TK
%R	3	Fase 2	FASE2	1	1	2	TK

%T	TASK
%F	task_id	task_name	proj_id	wbs_id	plan_start_date	plan_end_date	phys_complete_pct	status_code
%R	1	Atividade 1	1	2	2024-01-01	2024-01-15	0	TK
%R	2	Atividade 2	1	3	2024-01-16	2024-01-31	0	TK
```

## Obtendo um Arquivo XER do Primavera P6

### Passo 1: Abrir Primavera P6
- Abrir o projeto desejado

### Passo 2: Exportar para XER
- Menu: **File** → **Export** → **XER Format**
- Selecionar opções:
  - ✓ Include all data
  - ✓ Include resources
  - ✓ Include assignments
  - ✓ Include dependencies
- Clicar em **Export**
- Salvar com extensão `.xer`

### Passo 3: Verificar Arquivo
- Abrir arquivo XER em editor de texto
- Verificar se contém seções: PROJECT, PROJWBS, TASK, RSRC, TASKRSRC, TASKPRED

## Importando Arquivo XER no Sistema

### Via Interface Web

1. **Acessar Admin**
   - URL: http://localhost:5173/admin
   - Fazer login com suas credenciais

2. **Seção de Importação XER**
   - Clicar em "Importar XER"
   - Selecionar arquivo `.xer` do seu computador
   - Adicionar notas (opcional)
   - Clicar em "Importar"

3. **Aguardar Processamento**
   - Sistema faz parsing do arquivo
   - Valida estrutura
   - Armazena em banco de dados
   - Exibe confirmação

### Via API (Avançado)

```bash
# Usando curl
curl -X POST http://localhost:3000/api/trpc/contract.importXer \
  -H "Content-Type: application/json" \
  -d '{
    "filePath": "/path/to/file.xer",
    "fileName": "projeto.xer",
    "fileContent": "conteúdo-do-arquivo-em-base64",
    "notes": "Importação de teste"
  }'
```

## Validando Dados Importados

### 1. Verificar no Dashboard
- Acessar http://localhost:5173/dashboard
- Visualizar:
  - Curva S (planejada vs realizada)
  - Indicadores de progresso
  - Tabela de atividades

### 2. Verificar em Reunião
- Acessar http://localhost:5173/meeting
- Visualizar:
  - Lookahead de 6 semanas
  - Atividades programadas
  - Status de cada atividade

### 3. Verificar em Gantt
- Acessar http://localhost:5173/gantt
- Visualizar:
  - Cronograma completo
  - Dependências entre atividades
  - Caminho crítico (em vermelho)

### 4. Verificar no Banco de Dados
```bash
# Conectar ao MySQL
mysql -u obra_user -p sistema_obra

# Ver projetos importados
SELECT * FROM projects;

# Ver WBS (fases)
SELECT * FROM wbs;

# Ver tarefas
SELECT * FROM tasks LIMIT 10;

# Ver histórico de importações
SELECT * FROM xer_imports;
```

## Arquivo XER de Exemplo Mínimo

Crie um arquivo `exemplo.xer` com este conteúdo para testar:

```
%T	PROJECT
%F	proj_id	proj_name	plan_start_date	plan_end_date	proj_short_name
%R	1	Projeto Teste	2024-01-01	2024-12-31	PROJ_TST

%T	PROJWBS
%F	wbs_id	wbs_name	parent_wbs_id	proj_id	seq_num	wbs_short_name
%R	1	Projeto Teste	0	1	1	PROJ_TST
%R	2	Fase 1	1	1	1	FASE1
%R	3	Fase 2	1	1	2	FASE2

%T	TASK
%F	task_id	task_name	proj_id	wbs_id	plan_start_date	plan_end_date	phys_complete_pct	status_code	task_type	dur_type	remain_drtn_hr_cnt	total_float_hr_cnt
%R	1	Atividade 1	1	2	2024-01-01	2024-01-15	0	TK	Task	Fixed Duration	120	0
%R	2	Atividade 2	1	2	2024-01-16	2024-01-31	0	TK	Task	Fixed Duration	160	0
%R	3	Atividade 3	1	3	2024-02-01	2024-02-28	0	TK	Task	Fixed Duration	200	0

%T	TASKPRED
%F	task_id	pred_task_id	pred_type	lag_hr_cnt
%R	2	1	FS	0
%R	3	2	FS	0

%T	RSRC
%F	rsrc_id	rsrc_name	rsrc_short_name	rsrc_type	def_qty_per_hr
%R	1	Engenheiro	ENG	Labor	1
%R	2	Operário	OP	Labor	1

%T	TASKRSRC
%F	task_id	rsrc_id	target_qty	target_cost	target_start_date	target_end_date
%R	1	1	40	4000	2024-01-01	2024-01-15
%R	2	1	40	4000	2024-01-16	2024-01-31
%R	3	2	80	4000	2024-02-01	2024-02-28
```

## Interpretando Erros de Importação

| Erro | Causa | Solução |
|------|-------|--------|
| "Table PROJECT not found" | Arquivo XER inválido | Verificar se é arquivo XER válido do Primavera |
| "Duplicate entry" | Projeto já importado | Usar versão diferente ou novo projeto |
| "Invalid date format" | Data em formato incorreto | Verificar formato YYYY-MM-DD |
| "Unknown column" | Campo não reconhecido | Atualizar schema do banco |

## Próximas Etapas

1. **Registrar Avanço**
   - Ir para Reunião → Avanço Semanal
   - Clicar em "+" para registrar avanço diário
   - Informar quantidade realizada

2. **Replaneja Atividades**
   - Ir para Reunião → Lookahead
   - Clicar em "Editar" em uma atividade
   - Alterar datas e motivo

3. **Exportar Relatórios**
   - Ir para Exportação
   - Selecionar formato (PDF ou CSV)
   - Clicar em "Exportar"

## Dicas de Performance

- Arquivos XER com mais de 5000 tarefas podem levar tempo para importar
- Dividir projetos grandes em múltiplas importações
- Usar filtros para visualizar apenas tarefas relevantes

## Suporte

Para dúvidas sobre formato XER:
- Consultar documentação do Primavera P6
- Verificar logs em `.manus-logs/devserver.log`
- Testar com arquivo XER de exemplo fornecido
