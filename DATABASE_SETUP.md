# Configuração do Banco de Dados

## Opções de Banco de Dados

Este projeto suporta **MySQL 8.0+** ou **TiDB** (compatível com MySQL).

### Opção 1: MySQL Local (Recomendado para Desenvolvimento)

#### Windows
1. Baixe e instale [MySQL Community Server](https://dev.mysql.com/downloads/mysql/)
2. Durante a instalação, configure:
   - Porta: `3306` (padrão)
   - Usuário: `root`
   - Senha: `sua_senha_segura`

#### macOS (com Homebrew)
```bash
brew install mysql
brew services start mysql
mysql -u root -p
```

#### Linux (Ubuntu/Debian)
```bash
sudo apt-get install mysql-server
sudo mysql_secure_installation
sudo systemctl start mysql
```

### Opção 2: MySQL Docker

```bash
docker run --name mysql-obra \
  -e MYSQL_ROOT_PASSWORD=sua_senha \
  -e MYSQL_DATABASE=sistema_obra \
  -p 3306:3306 \
  -d mysql:8.0
```

## Criar Banco de Dados

```bash
# Conectar ao MySQL
mysql -u root -p

# Executar no MySQL CLI
CREATE DATABASE sistema_obra CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'obra_user'@'localhost' IDENTIFIED BY 'obra_password';
GRANT ALL PRIVILEGES ON sistema_obra.* TO 'obra_user'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

## Configurar Variáveis de Ambiente

Crie um arquivo `.env.local` na raiz do projeto:

```env
# Database
DATABASE_URL=mysql://obra_user:obra_password@localhost:3306/sistema_obra

# OAuth (Manus - já pré-configurado)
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

## Executar Migrations

```bash
# Gerar migrations baseado no schema
pnpm db:push

# Ou manualmente
pnpm drizzle-kit generate
pnpm drizzle-kit migrate
```

## Verificar Conexão

```bash
# Testar conexão
mysql -u obra_user -p -h localhost -D sistema_obra

# Ver tabelas criadas
SHOW TABLES;
```

## Dados de Teste

Você pode popular o banco com dados de teste executando:

```bash
pnpm seed
```

(Arquivo `server/seed.ts` contém dados de exemplo)

## Troubleshooting

### Erro: "Access denied for user"
- Verifique as credenciais em `.env.local`
- Confirme que o usuário foi criado corretamente

### Erro: "Unknown database"
- Execute `CREATE DATABASE sistema_obra;` novamente
- Verifique o nome do banco em `DATABASE_URL`

### Erro: "Connection refused"
- Confirme que MySQL está rodando: `systemctl status mysql` (Linux) ou `brew services list` (macOS)
- Verifique a porta (padrão: 3306)

### Erro: "Table doesn't exist"
- Execute `pnpm db:push` para criar as tabelas
- Verifique se as migrations foram executadas
