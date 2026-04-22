# Sistema de Programação de Obra - TODO

## Funcionalidades Principais

### Backend - Schema e Database
- [x] Tabelas de contrato (contractConfig, xerImports, projects, wbs, tasks, resources, etc)
- [x] Tabelas de progresso (dailyProgress, weeklyPlanning, rescheduling, sCurveData)
- [x] Migrations e relacionamentos Drizzle

### Backend - Importação XER
- [x] Parser XER (XerParser.ts) - extração de estrutura do Primavera
- [x] Importador XER (XerImporter.ts) - armazenamento em BD
- [x] Validação de dados XER
- [x] Rota tRPC para importação de arquivos XER
- [x] Armazenamento de arquivos no S3

### Backend - Reindexação Excel
- [x] Parser Excel/CSV (ExcelParser.ts) - leitura de avanços
- [x] Comparação de versões (compareTasks)
- [x] Geração de relatório de mudanças
- [x] Rota tRPC para importação de reindexação
- [x] Histórico de reindexações

### Backend - Cálculos e Indicadores
- [x] Cálculo de valor por ponto (contractValue / scheduledPoints)
- [x] Cálculo de valor realizado (physicalCompletion * valuePerPoint)
- [x] Curva S planejada (acumulado de valor por semana)
- [x] Curva S realizada (acumulado de valor realizado por semana)
- [x] Indicadores de desvio (prazo, custo, desempenho)
- [x] Detecção de caminho crítico

### Backend - Routers tRPC
- [x] contractRouter (config, importXer, listImports)
- [x] dashboardRouter (indicators, sCurve, rundown)
- [x] ganttRouter (tasks, filters, criticalPath)
- [x] reindexRouter (importReindex, history, compare, restore)
- [x] exportRouter (exportPDF, exportCSV)

### Frontend - Admin
- [x] Página Admin com formulário de configuração de contrato
- [x] Upload de arquivo XER com validação
- [x] Histórico de importações XER
- [x] Visualização de estrutura importada

### Frontend - Dashboard
- [x] KPIs (progresso, desvio, valor realizado)
- [x] Curva S (planejada vs realizada)
- [x] Tabela de rundown de atividades
- [x] Alertas de desvios
- [x] Semana atual do contrato

### Frontend - Gantt
- [x] Visualização de cronograma em Gantt
- [x] Filtros por fase/WBS
- [x] Filtros por status
- [x] Destaque de caminho crítico
- [x] Zoom e scroll

### Frontend - Histórico
- [x] Listagem de importações XER
- [x] Listagem de reindexações
- [x] Comparação entre versões
- [x] Restauração de versão anterior

### Frontend - Exportação
- [x] Exportar dashboard como PDF
- [x] Exportar relatório de desvios
- [x] Exportar dados em CSV

### Autenticação e Autorização
- [x] Integração OAuth Manus
- [x] Controle de acesso (admin vs user)
- [x] Proteção de rotas

### Infraestrutura
- [x] Configuração de variáveis de ambiente (.env)
- [x] Integração S3 para armazenamento de arquivos
- [x] Testes unitários (Vitest)
- [x] Build e deploy

## Problemas Corrigidos do Projeto Anterior

- [x] Erro 404 na rota /admin (falta de serviço de arquivos estáticos)
- [x] Caminho incorreto dist/index.html (configuração de build)
- [x] Falta de arquivos .env e .env.local
- [x] package.json com scripts incorretos
- [x] Estrutura de projeto desorganizada


## Melhorias em Progresso

### Integração com Banco de Dados Real
- [x] Configurar conexão MySQL/TiDB com credenciais reais
- [x] Executar migrations de schema
- [x] Validar conexão e tabelas criadas

### Importação Efetiva de Arquivos XER
- [x] Implementar upload real de arquivos XER
- [x] Parser completo de estrutura XER (PROJWBS, TASK, RSRC, TASKPRED, TASKRSRC)
- [x] Armazenamento em S3 com metadados
- [ ] Testes com arquivos XER reais do Primavera

### Dashboard com Dados Reais
- [ ] Popular com dados de projeto importado
- [ ] Validar cálculos de curva S
- [ ] Validar indicadores de desempenho
- [ ] Testes de cenários reais

### Módulo de Reunião - Melhorias
- [x] Adicionar formulário de edição de programação semanal
- [x] Implementar registro de avanço diário com modal
- [ ] Adicionar filtros por WBS/Fase
- [x] Melhorar visualização de replanejamentos
- [x] Adicionar validações de datas
- [ ] Implementar sincronização com dashboard
- [ ] Adicionar alertas de desvios
- [ ] Exportação de relatório de programação


## Reparos Urgentes - Focar 100% em Excel

- [ ] Remover todas as referências ao Primavera P6 e XER
- [ ] Manter apenas indexação e reindexação via Excel
- [ ] Corrigir Dashboard para mostrar dados importados do Excel
- [ ] Corrigir Gantt para mostrar atividades importadas
- [ ] Corrigir Módulo de Reunião com:
  - [ ] Filtro por fase (excluir Z, P, S do Activity ID)
  - [ ] 6 weeks look ahead selecionáveis
  - [ ] Semana -1 para registro de avanço físico
  - [ ] Seleção de atividades para programação
- [ ] Corrigir exportação de relatórios
- [ ] Corrigir reindexação de versões
- [ ] Mostrar avanços físicos no Dashboard
- [ ] Mostrar status do projeto
- [ ] Mostrar semana do contrato
