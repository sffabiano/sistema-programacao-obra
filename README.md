# Sistema de Programação de Obra

Plataforma web para gestão e acompanhamento de contratos de engenharia baseados em cronogramas do Primavera P6.

## 🎯 Funcionalidades Principais

### 1. **Importação XER**
- Importação e parsing de arquivos XER do Primavera P6
- Validação automática de estrutura
- Armazenamento de projetos, WBS, tarefas, recursos e dependências
- Histórico de importações com versionamento

### 2. **Painel Administrativo**
- Configuração de contrato (data de assinatura, valor total, pontos programados)
- Cálculo automático de valor por ponto
- Upload de arquivos XER
- Visualização de histórico de importações

### 3. **Reunião de Programação**
- Lookahead de 6 semanas
- Registro de avanço diário
- Replanejamento de atividades
- Filtros por status
- Alertas automáticos de desvios de programação
- Histórico de replanejamentos

### 4. **Dashboard**
- Indicadores de progresso, desvio e valor realizado
- Curva S (planejada vs realizada)
- Tabela de rundown de atividades
- Semana atual do contrato
- Alertas de desvios

### 5. **Cronograma Gantt**
- Visualização interativa do cronograma
- Filtros por fase/WBS e status
- Destaque de caminho crítico
- Zoom e scroll

### 6. **Reindexação via Excel**
- Upload de planilhas CSV/Excel
- Atualização de avanços físicos
- Atualização de datas das atividades
- Histórico de reindexações com comparação de versões

### 7. **Exportação**
- Exportar dashboard em PDF
- Exportar relatório de desvios
- Exportar dados em CSV

### 8. **Autenticação e Autorização**
- Integração OAuth Manus
- Controle de acesso (admin vs usuário)
- Proteção de rotas

## 🚀 Quick Start

### Pré-requisitos
- Node.js 18+
- pnpm 10+
- MySQL 8.0+ ou Docker

### Instalação Rápida

```bash
# 1. Clonar/extrair projeto
unzip sistema_programacao_obra_fix.zip
cd sistema_programacao_obra_fix

# 2. Instalar dependências
pnpm install

# 3. Configurar banco de dados
# Criar .env.local com DATABASE_URL
# Ver DATABASE_SETUP.md para instruções detalhadas

# 4. Executar migrations
pnpm db:push

# 5. Iniciar servidor
pnpm dev

# 6. Acessar
# Frontend: http://localhost:5173
# Backend: http://localhost:3000
```

## 📚 Documentação

- **[INSTALLATION_GUIDE.md](./INSTALLATION_GUIDE.md)** - Guia completo de instalação e configuração
- **[DATABASE_SETUP.md](./DATABASE_SETUP.md)** - Configuração de banco de dados
- **[SAMPLE_XER_GUIDE.md](./SAMPLE_XER_GUIDE.md)** - Como testar com arquivos XER

## 🏗️ Arquitetura

### Stack Tecnológico

**Frontend:**
- React 19
- Tailwind CSS 4
- shadcn/ui
- tRPC Client
- Vite

**Backend:**
- Express 4
- tRPC 11
- Drizzle ORM
- MySQL 8.0

**Banco de Dados:**
- MySQL 8.0 ou TiDB
- Drizzle Kit para migrations

### Estrutura de Pastas

```
sistema_programacao_obra_fix/
├── client/                    # Frontend React
│   ├── src/
│   │   ├── pages/            # Páginas principais
│   │   │   ├── Home.tsx
│   │   │   ├── Admin.tsx
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Meeting.tsx
│   │   │   ├── Gantt.tsx
│   │   │   └── ...
│   │   ├── components/       # Componentes reutilizáveis
│   │   ├── lib/              # Utilitários
│   │   └── App.tsx           # Roteamento
│   └── index.html
├── server/                    # Backend Express + tRPC
│   ├── routers.ts            # Agregação de routers
│   ├── contractRouter.ts     # Router de contratos
│   ├── meetingRouter.ts      # Router de reuniões
│   ├── dashboardRouter.ts    # Router de dashboard
│   ├── ganttRouter.ts        # Router de Gantt
│   ├── reindexRouter.ts      # Router de reindexação
│   ├── exportRouter.ts       # Router de exportação
│   ├── xerImporter.ts        # Importador XER
│   ├── xerParser.ts          # Parser XER
│   ├── excelParser.ts        # Parser Excel/CSV
│   ├── calculationEngine.ts  # Engine de cálculos
│   ├── db.ts                 # Helpers de BD
│   ├── dbHelpers.ts          # Helpers específicos
│   └── _core/                # Configuração interna
├── drizzle/                  # Schema e migrations
│   ├── schema.ts             # Definição de tabelas
│   └── migrations/           # Histórico de migrations
├── shared/                   # Código compartilhado
├── package.json              # Dependências
├── vite.config.ts            # Configuração Vite
├── tsconfig.json             # Configuração TypeScript
└── todo.md                   # Rastreamento de tarefas
```

## 📊 Schema do Banco de Dados

### Tabelas Principais

- **users** - Usuários do sistema
- **contract_config** - Configuração do contrato
- **xer_imports** - Histórico de importações XER
- **projects** - Projetos importados
- **wbs** - Estrutura WBS (fases)
- **tasks** - Atividades/tarefas
- **task_resources** - Alocação de recursos
- **task_predecessors** - Dependências entre tarefas
- **daily_progress** - Avanço diário registrado
- **weekly_planning** - Programação semanal
- **rescheduling** - Histórico de replanejamentos
- **s_curve_data** - Dados da curva S

## 🧪 Testes

```bash
# Executar testes
pnpm test

# Modo watch
pnpm test:watch

# Cobertura
pnpm test:coverage
```

**Testes Disponíveis:**
- ✓ XER Parser (5 testes)
- ✓ Excel Parser (6 testes)
- ✓ Calculation Engine (5 testes)
- ✓ Auth Logout (1 teste)
- ✓ Meeting Router (5 testes)

**Total: 22 testes passando**

## 🔧 Comandos Úteis

```bash
# Desenvolvimento
pnpm dev              # Iniciar servidor de desenvolvimento
pnpm build            # Build para produção
pnpm start            # Iniciar servidor de produção

# Banco de dados
pnpm db:push          # Gerar e executar migrations
pnpm db:studio        # Abrir Drizzle Studio (GUI)

# Linting e formatação
pnpm format           # Formatar código
pnpm check            # Verificar tipos TypeScript

# Testes
pnpm test             # Executar testes
pnpm test:watch       # Modo watch
```

## 📝 Variáveis de Ambiente

Criar arquivo `.env.local`:

```env
# Database
DATABASE_URL=mysql://obra_user:obra_password@localhost:3306/sistema_obra

# OAuth
JWT_SECRET=seu-secret-jwt-aqui
OAUTH_SERVER_URL=https://api.manus.im
OWNER_OPEN_ID=seu-owner-id
OWNER_NAME=Administrador

# Manus APIs
BUILT_IN_FORGE_API_URL=https://api.manus.im
BUILT_IN_FORGE_API_KEY=sua-chave-api

# Frontend
VITE_APP_ID=seu-app-id
VITE_OAUTH_PORTAL_URL=https://login.manus.im
VITE_FRONTEND_FORGE_API_URL=https://api.manus.im
VITE_FRONTEND_FORGE_API_KEY=sua-chave-frontend

# App
NODE_ENV=development
PORT=3000
```

## 🚨 Troubleshooting

### Erro: "Cannot find module"
```bash
pnpm install
```

### Erro: "Connection refused" (Banco de dados)
```bash
# Verificar se MySQL está rodando
# Windows: Services > MySQL80
# macOS: brew services list
# Linux: sudo systemctl status mysql
```

### Erro: "Table doesn't exist"
```bash
pnpm db:push
```

### Porta 3000 já em uso
```bash
# Mudar em .env.local ou matar processo
PORT=3001
```

## 📖 Documentação Adicional

- [Drizzle ORM](https://orm.drizzle.team/)
- [tRPC](https://trpc.io/)
- [React](https://react.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- [shadcn/ui](https://ui.shadcn.com/)

## 🤝 Contribuindo

1. Criar branch para feature: `git checkout -b feature/nova-funcionalidade`
2. Commit changes: `git commit -am 'Adiciona nova funcionalidade'`
3. Push para branch: `git push origin feature/nova-funcionalidade`
4. Abrir Pull Request

## 📄 Licença

Este projeto é fornecido como está para uso interno.

## 📞 Suporte

Para dúvidas ou problemas:

1. Verificar documentação em `INSTALLATION_GUIDE.md`
2. Consultar logs em `.manus-logs/devserver.log`
3. Verificar seção de Troubleshooting neste README

---

**Versão:** 1.0.0  
**Última atualização:** Abril 2026  
**Status:** ✅ Pronto para uso
