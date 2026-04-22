# Guia de Instalação e Execução Local

## Pré-requisitos

Antes de começar, certifique-se de ter instalado:

- **Node.js 18+**: [Download](https://nodejs.org/)
- **pnpm 10+**: `npm install -g pnpm`
- **MySQL 8.0+** ou **Docker**: [MySQL](https://dev.mysql.com/downloads/mysql/) ou [Docker](https://www.docker.com/)
- **Git**: [Download](https://git-scm.com/)

## Passo 1: Clonar ou Extrair o Projeto

```bash
# Se tiver o arquivo ZIP
unzip sistema_programacao_obra_fix.zip
cd sistema_programacao_obra_fix

# Ou se clonar do Git
git clone https://seu-repo/sistema_programacao_obra_fix.git
cd sistema_programacao_obra_fix
```

## Passo 2: Instalar Dependências

```bash
# Instalar todas as dependências do projeto
pnpm install

# Isso pode levar alguns minutos na primeira vez
```

## Passo 3: Configurar Banco de Dados

### Opção A: MySQL Local (Windows/macOS/Linux)

1. **Instalar MySQL**
   - Windows: [MySQL Installer](https://dev.mysql.com/downloads/installer/)
   - macOS: `brew install mysql && brew services start mysql`
   - Linux: `sudo apt-get install mysql-server && sudo systemctl start mysql`

2. **Criar banco de dados**
   ```bash
   mysql -u root -p
   ```
   
   No prompt do MySQL:
   ```sql
   CREATE DATABASE sistema_obra CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'obra_user'@'localhost' IDENTIFIED BY 'obra_password';
   GRANT ALL PRIVILEGES ON sistema_obra.* TO 'obra_user'@'localhost';
   FLUSH PRIVILEGES;
   EXIT;
   ```

### Opção B: MySQL Docker (Recomendado)

```bash
# Criar e iniciar container MySQL
docker run --name mysql-obra \
  -e MYSQL_ROOT_PASSWORD=root_password \
  -e MYSQL_DATABASE=sistema_obra \
  -e MYSQL_USER=obra_user \
  -e MYSQL_PASSWORD=obra_password \
  -p 3306:3306 \
  -d mysql:8.0

# Verificar se o container está rodando
docker ps | grep mysql-obra
```

## Passo 4: Configurar Variáveis de Ambiente

1. **Criar arquivo `.env.local`** na raiz do projeto:

```bash
# Copiar arquivo de exemplo (se existir)
cp .env.example .env.local

# Ou criar manualmente
cat > .env.local << 'EOF'
# Database
DATABASE_URL=mysql://obra_user:obra_password@localhost:3306/sistema_obra

# OAuth (Manus - deixar como está)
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
EOF
```

2. **Atualizar credenciais** se necessário:
   - `DATABASE_URL`: Ajustar usuário, senha e host conforme sua configuração
   - Outras variáveis podem ser deixadas como padrão para desenvolvimento

## Passo 5: Executar Migrations

```bash
# Gerar e executar migrations do banco de dados
pnpm db:push

# Isso criará todas as tabelas necessárias
```

## Passo 6: Iniciar o Servidor de Desenvolvimento

```bash
# Terminal 1: Iniciar servidor backend + frontend
pnpm dev

# Saída esperada:
# [vite] v7.1.7 dev server running at:
# > Local: http://localhost:5173
# > Server: http://localhost:3000
```

## Passo 7: Acessar a Aplicação

Abra seu navegador e acesse:

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3000/api

## Estrutura de Pastas

```
sistema_programacao_obra_fix/
├── client/                    # Frontend React
│   ├── src/
│   │   ├── pages/            # Páginas principais
│   │   ├── components/       # Componentes reutilizáveis
│   │   ├── lib/              # Utilitários
│   │   └── App.tsx           # Roteamento principal
│   └── index.html
├── server/                    # Backend Express + tRPC
│   ├── routers.ts            # Definição de rotas tRPC
│   ├── contractRouter.ts     # Router de contratos
│   ├── meetingRouter.ts      # Router de reuniões
│   ├── xerImporter.ts        # Importador XER
│   ├── db.ts                 # Helpers de banco de dados
│   └── _core/                # Configuração interna
├── drizzle/                  # Schema e migrations
│   └── schema.ts             # Definição de tabelas
├── package.json              # Dependências
├── vite.config.ts            # Configuração Vite
└── DATABASE_SETUP.md         # Guia de configuração do BD
```

## Funcionalidades Principais

### 1. Dashboard
- Visualizar curva S (planejada vs realizada)
- Indicadores de desempenho (progresso, desvio, valor realizado)
- Tabela de rundown de atividades

### 2. Reunião (Meeting)
- Lookahead de 6 semanas
- Registro de avanço diário
- Histórico de replanejamentos
- Filtros por status
- Alertas de desvios de programação

### 3. Gantt
- Visualização de cronograma
- Filtros por fase/WBS
- Destaque de caminho crítico

### 4. Admin
- Configuração de contrato (data, valor, pontos)
- Upload de arquivos XER
- Histórico de importações

### 5. Exportação
- Exportar dashboard em PDF
- Exportar dados em CSV

## Testando com Arquivo XER

1. **Preparar arquivo XER**
   - Obter arquivo XER do Primavera P6
   - Salvar em local acessível

2. **Importar via Admin**
   - Acessar página Admin
   - Clicar em "Importar XER"
   - Selecionar arquivo
   - Clicar em "Importar"

3. **Visualizar Dados**
   - Dados aparecem no Dashboard
   - Atividades aparecem em Reunião e Gantt

## Troubleshooting

### Erro: "Cannot find module"
```bash
# Reinstalar dependências
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

### Erro: "Connection refused" (Banco de dados)
```bash
# Verificar se MySQL está rodando
# Windows: Services > MySQL80 (ou versão)
# macOS: brew services list
# Linux: sudo systemctl status mysql

# Se Docker: docker ps | grep mysql
```

### Erro: "Table doesn't exist"
```bash
# Executar migrations novamente
pnpm db:push

# Ou manualmente
pnpm drizzle-kit generate
pnpm drizzle-kit migrate
```

### Porta 3000 já em uso
```bash
# Mudar porta em .env.local
PORT=3001

# Ou matar processo usando a porta
# Windows: netstat -ano | findstr :3000
# macOS/Linux: lsof -i :3000 | kill -9 <PID>
```

## Comandos Úteis

```bash
# Desenvolvimento
pnpm dev              # Iniciar servidor de desenvolvimento

# Testes
pnpm test             # Executar testes unitários
pnpm test:watch       # Executar testes em modo watch

# Build
pnpm build            # Compilar para produção
pnpm start            # Iniciar servidor de produção

# Banco de dados
pnpm db:push          # Gerar e executar migrations
pnpm db:studio        # Abrir Drizzle Studio (GUI do BD)

# Linting
pnpm format           # Formatar código
pnpm check            # Verificar tipos TypeScript
```

## Variáveis de Ambiente Importantes

| Variável | Descrição | Exemplo |
|----------|-----------|---------|
| `DATABASE_URL` | String de conexão do banco | `mysql://user:pass@localhost:3306/db` |
| `PORT` | Porta do servidor | `3000` |
| `NODE_ENV` | Ambiente | `development` ou `production` |
| `JWT_SECRET` | Secret para JWT | `seu-secret-aqui` |
| `OAUTH_SERVER_URL` | URL do servidor OAuth | `https://api.manus.im` |

## Próximos Passos

1. **Importar dados XER reais** para testar o parser
2. **Configurar alertas** de desvios de programação
3. **Integrar com Primavera P6** para sincronização automática
4. **Customizar dashboard** com KPIs específicos do projeto
5. **Adicionar usuários** e configurar permissões

## Suporte

Para dúvidas ou problemas:

1. Verificar logs: `tail -f .manus-logs/devserver.log`
2. Consultar documentação: [Drizzle ORM](https://orm.drizzle.team/), [tRPC](https://trpc.io/)
3. Verificar issues no repositório

## Licença

Este projeto é fornecido como está para uso interno.
