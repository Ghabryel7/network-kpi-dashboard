-- =======================================================================================
-- RBAC Schema Simplificado (Sem comandos dinâmicos)
-- =======================================================================================

-- 1. Tabela de Roles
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

-- 2. Tabela de Permissions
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

-- 3. Tabela Role_Permissions
CREATE TABLE IF NOT EXISTS role_permissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    role_id INT NOT NULL,
    permission_id INT NOT NULL,
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by INT NULL,
    
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE,
    
    UNIQUE KEY unique_role_permission (role_id, permission_id),
    INDEX idx_role_id (role_id),
    INDEX idx_permission_id (permission_id)
);

-- 4. Tabela User_Permissions (opcional)
CREATE TABLE IF NOT EXISTS user_permissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    permission_id INT NOT NULL,
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by INT NULL,
    expires_at TIMESTAMP NULL,
    
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE,
    
    UNIQUE KEY unique_user_permission (user_id, permission_id),
    INDEX idx_user_id (user_id),
    INDEX idx_permission_id (permission_id),
    INDEX idx_expires_at (expires_at)
);

-- 5. Tabela Audit Log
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
    
    INDEX idx_user_id (user_id),
    INDEX idx_action (action),
    INDEX idx_resource_type (resource_type),
    INDEX idx_created_at (created_at)
);

-- =======================================================================================
-- DADOS INICIAIS
-- =======================================================================================

-- Inserir Roles
INSERT IGNORE INTO roles (role_name, role_display_name, description, hierarchy_level) VALUES
('admin', 'Administrador', 'Acesso total ao sistema', 4),
('gestao', 'Gestão', 'Acesso gerencial limitado', 3),
('analista', 'Analista', 'Acesso de análise', 2),
('user', 'Usuário', 'Acesso básico', 1);

-- Inserir Permissions
INSERT IGNORE INTO permissions (permission_name, permission_display_name, resource, action, description) VALUES
-- Dashboard
('dashboard.view', 'Visualizar Dashboard', 'dashboard', 'view', 'Acesso aos dashboards'),
('dashboard.edit', 'Editar Dashboard', 'dashboard', 'edit', 'Editar configurações de dashboard'),

-- Users
('users.view', 'Listar Usuários', 'users', 'view', 'Visualizar usuários'),
('users.create', 'Criar Usuários', 'users', 'create', 'Criar novos usuários'),
('users.edit', 'Editar Usuários', 'users', 'edit', 'Editar dados de usuários'),
('users.delete', 'Excluir Usuários', 'users', 'delete', 'Excluir usuários'),
('users.manage_roles', 'Gerenciar Papéis', 'users', 'manage_roles', 'Alterar papéis dos usuários'),

-- Access Requests
('access_requests.view', 'Ver Solicitações', 'access_requests', 'view', 'Visualizar solicitações'),
('access_requests.approve', 'Aprovar Solicitações', 'access_requests', 'approve', 'Aprovar solicitações'),
('access_requests.reject', 'Rejeitar Solicitações', 'access_requests', 'reject', 'Rejeitar solicitações'),

-- PowerBI
('powerbi.view', 'Visualizar PowerBI', 'powerbi', 'view', 'Acesso ao PowerBI'),
('powerbi.edit', 'Editar PowerBI', 'powerbi', 'edit', 'Editar configurações PowerBI'),

-- Metrics
('metrics.view', 'Visualizar Métricas', 'metrics', 'view', 'Acesso a métricas'),
('metrics.realtime', 'Métricas Tempo Real', 'metrics', 'realtime', 'Métricas em tempo real'),
('metrics.export', 'Exportar Métricas', 'metrics', 'export', 'Exportar dados'),

-- Config
('config.view', 'Ver Configurações', 'config', 'view', 'Visualizar configurações'),
('config.edit', 'Editar Configurações', 'config', 'edit', 'Editar configurações'),

-- Profile
('profile.view', 'Ver Perfil', 'profile', 'view', 'Visualizar próprio perfil'),
('profile.edit', 'Editar Perfil', 'profile', 'edit', 'Editar próprio perfil'),

-- Help
('help.view', 'Visualizar Ajuda', 'help', 'view', 'Acesso à documentação');

-- =======================================================================================
-- ASSOCIAÇÕES ROLE-PERMISSIONS
-- =======================================================================================

-- ADMIN: Todas as permissões
INSERT IGNORE INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.role_name = 'admin';

-- GESTÃO: Permissões gerenciais (sem user management)
INSERT IGNORE INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id FROM roles r, permissions p 
WHERE r.role_name = 'gestao' AND p.permission_name IN (
    'dashboard.view', 'dashboard.edit',
    'metrics.view', 'metrics.realtime', 'metrics.export',
    'config.view',
    'profile.view', 'profile.edit',
    'help.view'
);

-- ANALISTA: Permissões de análise
INSERT IGNORE INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id FROM roles r, permissions p 
WHERE r.role_name = 'analista' AND p.permission_name IN (
    'dashboard.view',
    'powerbi.view', 'powerbi.edit',
    'metrics.view', 'metrics.realtime', 'metrics.export',
    'config.view',
    'profile.view', 'profile.edit',
    'help.view'
);

-- USER: Permissões básicas
INSERT IGNORE INTO role_permissions (role_id, permission_id) 
SELECT r.id, p.id FROM roles r, permissions p 
WHERE r.role_name = 'user' AND p.permission_name IN (
    'dashboard.view',
    'metrics.view',
    'profile.view', 'profile.edit',
    'help.view'
);

-- =======================================================================================
-- VIEWS
-- =======================================================================================

-- View: User All Permissions
CREATE OR REPLACE VIEW user_all_permissions AS
SELECT DISTINCT
    u.id as user_id,
    u.username,
    u.full_name,
    COALESCE(u.role, 'user') as role_name,
    r.role_display_name,
    p.permission_name,
    p.permission_display_name,
    p.resource,
    p.action,
    'role' as permission_source
FROM users u
LEFT JOIN roles r ON (u.role = r.role_name)
LEFT JOIN role_permissions rp ON (r.id = rp.role_id)
LEFT JOIN permissions p ON (rp.permission_id = p.id)
WHERE u.active = 1 AND (r.is_active = 1 OR r.is_active IS NULL) AND (p.is_active = 1 OR p.is_active IS NULL)

UNION

SELECT DISTINCT
    u.id as user_id,
    u.username,
    u.full_name,
    COALESCE(u.role, 'user') as role_name,
    r.role_display_name,
    p.permission_name,
    p.permission_display_name,
    p.resource,
    p.action,
    'user' as permission_source
FROM users u
LEFT JOIN roles r ON (u.role = r.role_name)
LEFT JOIN user_permissions up ON (u.id = up.user_id)
LEFT JOIN permissions p ON (up.permission_id = p.id)
WHERE u.active = 1 
  AND p.is_active = 1 
  AND (up.expires_at IS NULL OR up.expires_at > NOW());