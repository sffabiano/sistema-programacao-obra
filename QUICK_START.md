# 🚀 Guia Rápido - Passo a Passo para Rodar no Seu PC

## ⏱️ Tempo Estimado: 15-20 minutos

## 📋 Pré-requisitos (Instale se não tiver)

### 1. Node.js 18+
- **Windows/macOS**: [nodejs.org](https://nodejs.org/) - Download LTS
- **Linux**: `sudo apt-get install nodejs npm`
- Verificar: `node --version` (deve ser v18+)

### 2. pnpm (Gerenciador de Pacotes)
```bash
npm install -g pnpm
pnpm --version  # Deve ser 10+
```

### 3. MySQL 8.0+ (Banco de Dados)

#### Windows
1. Baixe: [MySQL Installer](https://dev.mysql.com/downloads/installer/)
2. Execute o instalador
3. Configure: Porta 3306, Usuário root, Senha segura
4. Conclua instalação

#### macOS (com Homebrew)
```bash
brew install mysql
brew services start mysql
```

#### Linux (Ubuntu/Debian)
```bash
sudo apt-get install mysql-server
sudo systemctl start mysql
```

#### Alternativa: Docker (Mais Fácil)
```bash
docker run --name mysql-obra \
  -e MYSQL_ROOT_PASSWORD=root123 \
  -e MYSQL_DATABASE=sistema_obra \
  -e MYSQL_USER=obra_user \
  -e MYSQL_PASSWORD=obra123 \
  -p 3306:3306 \
  -d mysql:8.0
```

---

## 🎯 Passos de Instalação

### Passo 1: Extrair Projeto
```bash
# Windows (PowerShell)
Expand-Archive sistema_programacao_obra_fix.zip
cd sistema_programacao_obra_fix

# macOS/Linux
unzip sistema_programacao_obra_fix.zip
cd sistema_programacao_obra_fix
```

### Passo 2: Instalar Dependências
```bash
pnpm install

# ⏳ Isso pode levar 3-5 minutos na primeira vez
```

### Passo 3: Criar Banco de Dados

**Abra terminal MySQL:**
```bash
mysql -u root -p
# Digite sua senha
```

**Copie e execute no MySQL:**
```sql
CREATE DATABASE sistema_obra CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'obra_user'@'localhost' IDENTIFIED BY 'obra123';
GRANT ALL PRIVILEGES ON sistema_obra.* TO 'obra_user'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

### Passo 4: Configurar Variáveis de Ambiente

**Crie arquivo `.env.local` na raiz do projeto:**

Windows (PowerShell):
```powershell
@"
DATABASE_URL=mysql://obra_user:obra123@localhost:3306/sistema_obra
JWT_SECRET=seu-secret-jwt-aqui
OAUTH_SERVER_URL=https://api.manus.im
OWNER_OPEN_ID=seu-owner-id
OWNER_NAME=Administrador
BUILT_IN_FORGE_API_URL=https://api.manus.im
BUILT_IN_FORGE_API_KEY=sua-chave-api
VITE_APP_ID=seu-app-id
VITE_OAUTH_PORTAL_URL=https://login.manus.im
VITE_FRONTEND_FORGE_API_URL=https://api.manus.im
VITE_FRONTEND_FORGE_API_KEY=sua-chave-frontend
NODE_ENV=development
PORT=3000
"@ | Out-File -Encoding UTF8 .env.local
```

macOS/Linux:
```bash
cat > .env.local << 'EOF'
DATABASE_URL=mysql://obra_user:obra123@localhost:3306/sistema_obra
JWT_SECRET=seu-secret-jwt-aqui
OAUTH_SERVER_URL=https://api.manus.im
OWNER_OPEN_ID=seu-owner-id
OWNER_NAME=Administrador
BUILT_IN_FORGE_API_URL=https://api.manus.im
BUILT_IN_FORGE_API_KEY=sua-chave-api
VITE_APP_ID=seu-app-id
VITE_OAUTH_PORTAL_URL=https://login.manus.im
VITE_FRONTEND_FORGE_API_URL=https://api.manus.im
VITE_FRONTEND_FORGE_API_KEY=sua-chave-frontend
NODE_ENV=development
PORT=3000
EOF
```

### Passo 5: Executar Migrations (Criar Tabelas)
```bash
pnpm db:push

# ✓ Deve exibir: "Migrations completed successfully"
```

### Passo 6: Iniciar o Servidor
```bash
pnpm dev

# ✓ Deve exibir:
# > Local: http://localhost:5173
# > Server: http://localhost:3000
```

### Passo 7: Acessar a Aplicação
Abra seu navegador:
- **Frontend**: http://localhost:5173
- **Backend**: http://localhost:3000/api

---

## 🧪 Testando a Aplicação

### 1. Testar Importação XER

1. Vá para **Admin** (http://localhost:5173/admin)
2. Clique em "Importar XER"
3. Selecione arquivo `examples/projeto_exemplo.xer`
4. Clique "Importar"
5. ✓ Deve aparecer mensagem de sucesso

### 2. Visualizar Dados Importados

1. Vá para **Dashboard** (http://localhost:5173/dashboard)
2. Deve exibir:
   - Curva S (gráfico)
   - Indicadores de progresso
   - Tabela de atividades

### 3. Testar Reunião

1. Vá para **Reunião** (http://localhost:5173/meeting)
2. Visualize:
   - Lookahead de 6 semanas
   - Atividades programadas
   - Clique em "+" para registrar avanço

### 4. Testar Gantt

1. Vá para **Gantt** (http://localhost:5173/gantt)
2. Visualize cronograma completo
3. Teste filtros

---

## 🆘 Troubleshooting

### ❌ Erro: "Cannot find module"
```bash
# Solução
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

### ❌ Erro: "Connection refused" (Banco de dados)
```bash
# Verificar se MySQL está rodando
# Windows: Services > MySQL80
# macOS: brew services list
# Linux: sudo systemctl status mysql

# Se Docker: docker ps | grep mysql-obra
```

### ❌ Erro: "Table doesn't exist"
```bash
# Solução
pnpm db:push
```

### ❌ Porta 3000 já em uso
```bash
# Opção 1: Mudar porta em .env.local
PORT=3001

# Opção 2: Matar processo (Windows)
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# Opção 2: Matar processo (macOS/Linux)
lsof -i :3000
kill -9 <PID>
```

### ❌ Erro: "EACCES: permission denied"
```bash
# Linux: Adicionar permissão
sudo chown -R $USER:$USER .
```

---

## 📁 Estrutura de Arquivos Importante

```
sistema_programacao_obra_fix/
├── .env.local              ← Variáveis de ambiente (CRIAR)
├── client/                 ← Frontend React
│   └── src/pages/
│       ├── Home.tsx        ← Página inicial
│       ├── Admin.tsx       ← Admin
│       ├── Dashboard.tsx   ← Dashboard
│       ├── Meeting.tsx     ← Reunião
│       └── Gantt.tsx       ← Gantt
├── server/                 ← Backend
│   ├── routers.ts          ← Rotas tRPC
│   ├── xerImporter.ts      ← Importador XER
│   └── db.ts               ← Banco de dados
├── drizzle/
│   └── schema.ts           ← Schema do BD
├── examples/
│   └── projeto_exemplo.xer ← Arquivo XER para teste
├── package.json            ← Dependências
└── vite.config.ts          ← Configuração Vite
```

---

## 📚 Documentação Completa

- **DATABASE_SETUP.md** - Configuração detalhada do banco
- **INSTALLATION_GUIDE.md** - Guia completo de instalação
- **SAMPLE_XER_GUIDE.md** - Como testar com XER
- **README.md** - Documentação geral do projeto

---

## 🎮 Comandos Úteis

```bash
# Desenvolvimento
pnpm dev              # Iniciar servidor
pnpm build            # Build para produção
pnpm start            # Iniciar produção

# Banco de dados
pnpm db:push          # Executar migrations
pnpm db:studio        # Abrir GUI do banco (Drizzle Studio)

# Testes
pnpm test             # Executar testes
pnpm test:watch       # Modo watch

# Linting
pnpm format           # Formatar código
pnpm check            # Verificar tipos
```

---

## ✅ Checklist de Verificação

- [ ] Node.js instalado (v18+)
- [ ] pnpm instalado (v10+)
- [ ] MySQL rodando
- [ ] Banco de dados criado
- [ ] `.env.local` configurado
- [ ] `pnpm install` executado
- [ ] `pnpm db:push` executado
- [ ] `pnpm dev` rodando sem erros
- [ ] Frontend acessível em http://localhost:5173
- [ ] Backend acessível em http://localhost:3000
- [ ] Arquivo XER importado com sucesso
- [ ] Dashboard exibindo dados

---

## 🚀 Próximos Passos

1. **Importar seu arquivo XER real** do Primavera P6
2. **Registrar avanços** na seção Reunião
3. **Visualizar dashboard** com dados reais
4. **Exportar relatórios** em PDF/CSV
5. **Configurar alertas** de desvios

---

## 📞 Suporte Rápido

| Problema | Solução |
|----------|---------|
| Servidor não inicia | Verificar porta 3000 disponível |
| BD não conecta | Verificar credenciais em `.env.local` |
| Tabelas não existem | Executar `pnpm db:push` |
| Módulos não encontrados | Executar `pnpm install` |
| Porta em uso | Mudar `PORT` em `.env.local` |

---

## 💡 Dicas

- Manter terminal aberto com `pnpm dev` rodando
- Usar Ctrl+C para parar servidor
- Arquivo `.env.local` é local (não compartilhar)
- Logs disponíveis em `.manus-logs/`
- Testar primeiro com arquivo de exemplo fornecido

---

**Versão:** 1.0.0  
**Última atualização:** Abril 2026  
**Status:** ✅ Pronto para usar

Qualquer dúvida, consulte a documentação completa em `INSTALLATION_GUIDE.md`
