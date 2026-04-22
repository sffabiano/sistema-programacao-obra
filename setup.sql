-- Criar banco de dados
CREATE DATABASE sistema_obra CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Criar usuário
CREATE USER 'obra_user'@'localhost' IDENTIFIED BY 'obra_password';

-- Conceder permissões
GRANT ALL PRIVILEGES ON sistema_obra.* TO 'obra_user'@'localhost';

-- Aplicar mudanças
FLUSH PRIVILEGES;

-- Verificar
SHOW DATABASES;
SELECT User, Host FROM mysql.user WHERE User = 'obra_user';
