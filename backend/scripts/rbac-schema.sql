-- =======================================================================================
-- RBAC (Role-Based Access Control) Schema Implementation
-- Sistema de Controle de Acesso Baseado em Papéis
-- =======================================================================================

-- Criar tabelas de RBAC se não existirem
-- Manter compatibilidade com sistema atual

-- 1. Tabela de Roles (Papéis)
CREATE TABLE IF NOT EXISTS roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE,
    role_display_name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    hierarchy_level INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_role_name (role_name),
    INDEX idx_hierarchy_level (hierarchy_level),
    INDEX idx_is_active (is_active)
);

-- 2. Tabela de Permissions (Permissões)
CREATE TABLE IF NOT EXISTS permissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    permission_name VARCHAR(100) NOT NULL UNIQUE,
    permission_display_name VARCHAR(150) NOT NULL,
    resource VARCHAR(50) NOT NULL,
    action VARCHAR(50) NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_permission_name (permission_name),
    INDEX idx_resource (resource),
    INDEX idx_action (action),
    INDEX idx_is_active (is_active),
    UNIQUE KEY unique_resource_action (resource, action)
);

-- 3. Tabela de Role_Permissions (Associação Role-Permission)
CREATE TABLE IF NOT EXISTS role_permissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_id INT NOT NULL,
    permission_id INT NOT NULL,
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by INT NULL,
    
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE,
    FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL,
    
    UNIQUE KEY unique_role_permission (role_id, permission_id),
    INDEX idx_role_id (role_id),
    INDEX idx_permission_id (permission_id)
);

-- 4. Atualizar tabela Users para incluir role_id (manter compatibilidade)
-- Primeiro, verificar se a coluna role já existe
SET @col_exists = 0;
SELECT COUNT(*) INTO @col_exists 
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'users' 
  AND COLUMN_NAME = 'role';

-- Se não existir, adicionar a coluna role
SET @sql = IF(@col_exists = 0, 
    'ALTER TABLE users ADD COLUMN role VARCHAR(50) DEFAULT "user"', 
    'SELECT "Coluna role já existe"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Adicionar role_id com referência à tabela roles
SET @col_exists = 0;
SELECT COUNT(*) INTO @col_exists 
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'users' 
  AND COLUMN_NAME = 'role_id';

SET @sql = IF(@col_exists = 0, 
    'ALTER TABLE users ADD COLUMN role_id INT NULL AFTER role, ADD INDEX idx_role_id (role_id)', 
    'SELECT "Coluna role_id já existe"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5. Tabela de User_Permissions (Permissões específicas por usuário - opcional)
CREATE TABLE IF NOT EXISTS user_permissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    permission_id INT NOT NULL,
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by INT NULL,
    expires_at TIMESTAMP NULL,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE,
    FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL,
    
    UNIQUE KEY unique_user_permission (user_id, permission_id),
    INDEX idx_user_id (user_id),
    INDEX idx_permission_id (permission_id),
    INDEX idx_expires_at (expires_at)
);

-- 6. Tabela de Audit Log para RBAC
CREATE TABLE IF NOT EXISTS rbac_audit_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    resource_id VARCHAR(100) NULL,
    details JSON NULL,
    ip_address VARCHAR(45) NULL,
    user_agent TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    
    INDEX idx_user_id (user_id),
    INDEX idx_action (action),
    INDEX idx_resource_type (resource_type),
    INDEX idx_created_at (created_at)
);

-- =======================================================================================
-- INSERIR DADOS INICIAIS DO RBAC
-- =======================================================================================

-- Inserir Roles Padrão
INSERT INTO roles (role_name, role_display_name, description, hierarchy_level) VALUES
('admin', 'Administrador', 'Acesso total ao sistema, gerenciamento de usuários e configurações', 4),
('gestao', 'Gestão', 'Acesso a dashboards, relatórios e configurações limitadas', 3),
('analista', 'Analista', 'Acesso a dashboards, PowerBI e análise de dados', 2),
('user', 'Usuário', 'Acesso básico limitado', 1)
ON DUPLICATE KEY UPDATE 
    role_display_name = VALUES(role_display_name),
    description = VALUES(description),
    hierarchy_level = VALUES(hierarchy_level);

-- Inserir Permissions Padrão
INSERT INTO permissions (permission_name, permission_display_name, resource, action, description) VALUES
-- Dashboard Permissions
('dashboard.view', 'Visualizar Dashboard', 'dashboard', 'view', 'Acesso para visualizar dashboards'),
('dashboard.edit', 'Editar Dashboard', 'dashboard', 'edit', 'Permissão para editar configurações do dashboard'),

-- User Management Permissions
('users.view', 'Listar Usuários', 'users', 'view', 'Ver lista de usuários'),
('users.create', 'Criar Usuários', 'users', 'create', 'Criar novos usuários'),
('users.edit', 'Editar Usuários', 'users', 'edit', 'Editar dados de usuários'),
('users.delete', 'Excluir Usuários', 'users', 'delete', 'Excluir usuários do sistema'),
('users.manage_roles', 'Gerenciar Papéis', 'users', 'manage_roles', 'Alterar papéis dos usuários'),

-- Access Request Permissions
('access_requests.view', 'Ver Solicitações', 'access_requests', 'view', 'Visualizar solicitações de acesso'),
('access_requests.approve', 'Aprovar Solicitações', 'access_requests', 'approve', 'Aprovar solicitações de acesso'),
('access_requests.reject', 'Rejeitar Solicitações', 'access_requests', 'reject', 'Rejeitar solicitações de acesso'),

-- PowerBI Permissions
('powerbi.view', 'Visualizar PowerBI', 'powerbi', 'view', 'Acesso ao editor PowerBI'),
('powerbi.edit', 'Editar PowerBI', 'powerbi', 'edit', 'Editar configurações PowerBI'),

-- Metrics Permissions
('metrics.view', 'Visualizar Métricas', 'metrics', 'view', 'Acesso a métricas e KPIs'),
('metrics.realtime', 'Métricas Tempo Real', 'metrics', 'realtime', 'Acesso a métricas em tempo real'),
('metrics.export', 'Exportar Métricas', 'metrics', 'export', 'Exportar dados e relatórios'),

-- System Configuration Permissions
('config.view', 'Ver Configurações', 'config', 'view', 'Visualizar configurações do sistema'),
('config.edit', 'Editar Configurações', 'config', 'edit', 'Modificar configurações do sistema'),

-- Profile Permissions
('profile.view', 'Ver Perfil', 'profile', 'view', 'Visualizar próprio perfil'),
('profile.edit', 'Editar Perfil', 'profile', 'edit', 'Editar próprio perfil'),

-- Help and Support
('help.view', 'Visualizar Ajuda', 'help', 'view', 'Acesso à documentação e ajuda')

ON DUPLICATE KEY UPDATE 
    permission_display_name = VALUES(permission_display_name),
    description = VALUES(description);

-- =======================================================================================
-- ASSOCIAR PERMISSIONS ÀS ROLES
-- =======================================================================================

-- ADMIN: Todas as permissões
INSERT INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id 
FROM roles r 
CROSS JOIN permissions p 
WHERE r.role_name = 'admin'
ON DUPLICATE KEY UPDATE role_id = role_id;

-- GESTÃO: Permissões limitadas (sem gerenciamento de usuários)
INSERT INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id 
FROM roles r 
CROSS JOIN permissions p 
WHERE r.role_name = 'gestao'
  AND p.permission_name IN (
    'dashboard.view', 'dashboard.edit',
    'metrics.view', 'metrics.realtime', 'metrics.export',
    'config.view',
    'profile.view', 'profile.edit',
    'help.view'
  )
ON DUPLICATE KEY UPDATE role_id = role_id;

-- ANALISTA: Permissões de análise
INSERT INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id 
FROM roles r 
CROSS JOIN permissions p 
WHERE r.role_name = 'analista'
  AND p.permission_name IN (
    'dashboard.view',
    'powerbi.view', 'powerbi.edit',
    'metrics.view', 'metrics.realtime', 'metrics.export',
    'config.view',
    'profile.view', 'profile.edit',
    'help.view'
  )
ON DUPLICATE KEY UPDATE role_id = role_id;

-- USER: Permissões básicas
INSERT INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id 
FROM roles r 
CROSS JOIN permissions p 
WHERE r.role_name = 'user'
  AND p.permission_name IN (
    'dashboard.view',
    'metrics.view',
    'profile.view', 'profile.edit',
    'help.view'
  )
ON DUPLICATE KEY UPDATE role_id = role_id;

-- =======================================================================================
-- ATUALIZAR USUÁRIOS EXISTENTES COM ROLE_ID
-- =======================================================================================

-- Sincronizar role_id baseado na coluna role existente
UPDATE users u 
JOIN roles r ON u.role = r.role_name 
SET u.role_id = r.id 
WHERE u.role_id IS NULL;

-- Definir role_id padrão para usuários sem role definido
UPDATE users u 
JOIN roles r ON r.role_name = 'user'
SET u.role_id = r.id 
WHERE u.role IS NULL OR u.role = '' OR u.role_id IS NULL;

-- Adicionar constraint AFTER sincronização para evitar problemas
SET @fk_exists = 0;
SELECT COUNT(*) INTO @fk_exists 
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'users' 
  AND COLUMN_NAME = 'role_id'
  AND CONSTRAINT_NAME LIKE 'fk_%';

SET @sql = IF(@fk_exists = 0, 
    'ALTER TABLE users ADD CONSTRAINT fk_users_role_id FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL', 
    'SELECT "FK já existe"');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- =======================================================================================
-- VIEWS ÚTEIS PARA RBAC
-- =======================================================================================

-- View: User Permissions (todas as permissões de um usuário)
CREATE OR REPLACE VIEW user_all_permissions AS
SELECT DISTINCT
    u.id as user_id,
    u.username,
    u.full_name,
    r.role_name,
    r.role_display_name,
    p.permission_name,
    p.permission_display_name,
    p.resource,
    p.action,
    'role' as permission_source
FROM users u
JOIN roles r ON u.role_id = r.id
JOIN role_permissions rp ON r.id = rp.role_id
JOIN permissions p ON rp.permission_id = p.id
WHERE u.active = 1 AND r.is_active = 1 AND p.is_active = 1

UNION

SELECT DISTINCT
    u.id as user_id,
    u.username,
    u.full_name,
    r.role_name,
    r.role_display_name,
    p.permission_name,
    p.permission_display_name,
    p.resource,
    p.action,
    'user' as permission_source
FROM users u
JOIN roles r ON u.role_id = r.id
JOIN user_permissions up ON u.id = up.user_id
JOIN permissions p ON up.permission_id = p.id
WHERE u.active = 1 
  AND p.is_active = 1 
  AND (up.expires_at IS NULL OR up.expires_at > NOW());

-- View: Role Summary
CREATE OR REPLACE VIEW role_summary AS
SELECT 
    r.id,
    r.role_name,
    r.role_display_name,
    r.hierarchy_level,
    COUNT(DISTINCT rp.permission_id) as total_permissions,
    COUNT(DISTINCT u.id) as total_users,
    r.is_active
FROM roles r
LEFT JOIN role_permissions rp ON r.id = rp.role_id
LEFT JOIN users u ON r.id = u.role_id AND u.active = 1
GROUP BY r.id, r.role_name, r.role_display_name, r.hierarchy_level, r.is_active;

-- =======================================================================================
-- ÍNDICES ADICIONAIS PARA PERFORMANCE
-- =======================================================================================

-- Índices compostos para queries frequentes
CREATE INDEX IF NOT EXISTS idx_users_active_role ON users(active, role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_active ON role_permissions(role_id, permission_id);
CREATE INDEX IF NOT EXISTS idx_user_permissions_active ON user_permissions(user_id, permission_id, expires_at);

-- =======================================================================================
-- COMPLETE
-- =======================================================================================

SELECT 'RBAC Schema implementado com sucesso!' as status;
SELECT COUNT(*) as total_roles FROM roles;
SELECT COUNT(*) as total_permissions FROM permissions;
SELECT COUNT(*) as total_role_permissions FROM role_permissions;