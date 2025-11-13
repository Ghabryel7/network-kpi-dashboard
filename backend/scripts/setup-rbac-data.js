#!/usr/bin/env node
/**
 * Script para inicializar dados básicos do sistema RBAC
 * Sistema de controle de acesso robusto para Surf Telecom Dashboard v3.0
 */

const { query, initDatabase } = require('../config/database');
const bcrypt = require('bcryptjs');

const setupRBACData = async () => {
  try {
    console.log('🚀 Iniciando configuração RBAC do Sistema...\n');
    
    await initDatabase();

    // 1. CRIAR ROLES BÁSICOS
    console.log('📋 Configurando Roles do Sistema...');
    
    const roles = [
      {
        role_name: 'assistente',
        role_display_name: 'Assistente',
        description: 'Acesso básico apenas ao dashboard principal',
        hierarchy_level: 4
      },
      {
        role_name: 'analista',
        role_display_name: 'Analista',
        description: 'Acesso ao dashboard e elementos detalhados',
        hierarchy_level: 3
      },
      {
        role_name: 'gerente',
        role_display_name: 'Gerente',
        description: 'Acesso completo ao dashboard, elementos e visualização de usuários',
        hierarchy_level: 2
      },
      {
        role_name: 'admin',
        role_display_name: 'Administrador',
        description: 'Acesso total ao sistema incluindo gerenciamento de usuários',
        hierarchy_level: 1
      }
    ];

    for (const role of roles) {
      try {
        await query(`
          INSERT IGNORE INTO roles (role_name, role_display_name, description, hierarchy_level, is_active)
          VALUES (?, ?, ?, ?, 1)
        `, [role.role_name, role.role_display_name, role.description, role.hierarchy_level]);
        console.log(`✅ Role "${role.role_display_name}" configurado`);
      } catch (roleError) {
        console.warn(`⚠️  Role "${role.role_name}" já existe ou erro:`, roleError.message);
      }
    }

    // 2. CRIAR PERMISSIONS BÁSICAS
    console.log('\n🔐 Configurando Permissões do Sistema...');
    
    const permissions = [
      // Dashboard permissions
      { name: 'dashboard.view', display: 'Visualizar Dashboard', resource: 'dashboard', action: 'view' },
      { name: 'dashboard.export', display: 'Exportar Dashboard', resource: 'dashboard', action: 'export' },
      
      // Metrics permissions  
      { name: 'metrics.view', display: 'Visualizar Métricas', resource: 'metrics', action: 'view' },
      { name: 'metrics.detailed', display: 'Métricas Detalhadas', resource: 'metrics', action: 'detailed' },
      { name: 'metrics.export', display: 'Exportar Métricas', resource: 'metrics', action: 'export' },
      
      // Elements permissions
      { name: 'elements.view', display: 'Visualizar Elementos', resource: 'elements', action: 'view' },
      { name: 'elements.detailed', display: 'Elementos Detalhados', resource: 'elements', action: 'detailed' },
      
      // Users permissions
      { name: 'users.view', display: 'Visualizar Usuários', resource: 'users', action: 'view' },
      { name: 'users.manage', display: 'Gerenciar Usuários', resource: 'users', action: 'manage' },
      { name: 'users.create', display: 'Criar Usuários', resource: 'users', action: 'create' },
      { name: 'users.edit', display: 'Editar Usuários', resource: 'users', action: 'edit' },
      { name: 'users.delete', display: 'Deletar Usuários', resource: 'users', action: 'delete' },
      
      // Access requests permissions
      { name: 'access_requests.view', display: 'Visualizar Solicitações', resource: 'access_requests', action: 'view' },
      { name: 'access_requests.approve', display: 'Aprovar Solicitações', resource: 'access_requests', action: 'approve' },
      { name: 'access_requests.reject', display: 'Rejeitar Solicitações', resource: 'access_requests', action: 'reject' },
      
      // System permissions
      { name: 'system.admin', display: 'Administração Sistema', resource: 'system', action: 'admin' },
      { name: 'system.logs', display: 'Visualizar Logs', resource: 'system', action: 'logs' },
      
      // PowerBI permissions
      { name: 'powerbi.view', display: 'Visualizar PowerBI', resource: 'powerbi', action: 'view' },
      { name: 'powerbi.export', display: 'Exportar PowerBI', resource: 'powerbi', action: 'export' }
    ];

    for (const perm of permissions) {
      try {
        await query(`
          INSERT IGNORE INTO permissions (permission_name, permission_display_name, resource, action, description, is_active)
          VALUES (?, ?, ?, ?, ?, 1)
        `, [perm.name, perm.display, perm.resource, perm.action, `Permissão para ${perm.display.toLowerCase()}`]);
        console.log(`✅ Permissão "${perm.display}" configurada`);
      } catch (permError) {
        console.warn(`⚠️  Permissão "${perm.name}" já existe ou erro:`, permError.message);
      }
    }

    // 3. CONFIGURAR ROLE PERMISSIONS
    console.log('\n🔗 Configurando Permissões por Role...');
    
    const rolePermissions = {
      'assistente': [
        'dashboard.view',
        'metrics.view'
      ],
      'analista': [
        'dashboard.view', 'dashboard.export',
        'metrics.view', 'metrics.detailed', 'metrics.export',
        'elements.view',
        'powerbi.view'
      ],
      'gerente': [
        'dashboard.view', 'dashboard.export',
        'metrics.view', 'metrics.detailed', 'metrics.export',
        'elements.view', 'elements.detailed',
        'users.view',
        'powerbi.view', 'powerbi.export',
        'system.logs'
      ],
      'admin': [
        'dashboard.view', 'dashboard.export',
        'metrics.view', 'metrics.detailed', 'metrics.export',
        'elements.view', 'elements.detailed',
        'users.view', 'users.manage', 'users.create', 'users.edit', 'users.delete',
        'access_requests.view', 'access_requests.approve', 'access_requests.reject',
        'powerbi.view', 'powerbi.export',
        'system.admin', 'system.logs'
      ]
    };

    // Buscar IDs de roles e permissions
    const rolesData = await query('SELECT id, role_name FROM roles');
    const permissionsData = await query('SELECT id, permission_name FROM permissions');
    
    const roleMap = rolesData.reduce((acc, role) => {
      acc[role.role_name] = role.id;
      return acc;
    }, {});
    
    const permissionMap = permissionsData.reduce((acc, perm) => {
      acc[perm.permission_name] = perm.id;
      return acc;
    }, {});

    // Inserir role permissions
    for (const [roleName, permissions] of Object.entries(rolePermissions)) {
      const roleId = roleMap[roleName];
      if (!roleId) {
        console.warn(`⚠️  Role "${roleName}" não encontrado`);
        continue;
      }

      console.log(`\n🎯 Configurando permissões para "${roleName}":`);
      
      for (const permissionName of permissions) {
        const permissionId = permissionMap[permissionName];
        if (!permissionId) {
          console.warn(`⚠️  Permissão "${permissionName}" não encontrada`);
          continue;
        }

        try {
          await query(`
            INSERT IGNORE INTO role_permissions (role_id, permission_id)
            VALUES (?, ?)
          `, [roleId, permissionId]);
          console.log(`   ✅ ${permissionName}`);
        } catch (rpError) {
          console.warn(`   ⚠️  Erro ao atribuir permissão ${permissionName}:`, rpError.message);
        }
      }
    }

    // 4. CRIAR USUÁRIO ADMIN PADRÃO
    console.log('\n👤 Configurando Usuário Admin Padrão...');
    
    const adminPassword = await bcrypt.hash('admin123', 12);
    const adminRoleId = roleMap['admin'];
    
    try {
      await query(`
        INSERT IGNORE INTO users (username, password_hash, full_name, email, role, role_id, active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, NOW())
      `, ['admin', adminPassword, 'Administrador do Sistema', 'admin@surf.com.br', 'admin', adminRoleId]);
      
      console.log('✅ Usuário admin criado com sucesso!');
      console.log('   Username: admin');
      console.log('   Password: admin123');
      console.log('   Email: admin@surf.com.br');
    } catch (adminError) {
      if (adminError.code === 'ER_DUP_ENTRY') {
        console.log('ℹ️  Usuário admin já existe - atualizando role...');
        try {
          await query(`
            UPDATE users SET role = ?, role_id = ?, password_hash = ? WHERE username = 'admin'
          `, ['admin', adminRoleId, adminPassword]);
          console.log('✅ Usuário admin atualizado!');
        } catch (updateError) {
          console.error('❌ Erro ao atualizar admin:', updateError.message);
        }
      } else {
        console.error('❌ Erro ao criar admin:', adminError.message);
      }
    }

    // 5. ATUALIZAR VIEW user_all_permissions
    console.log('\n🔄 Atualizando View de Permissões...');
    
    try {
      await query(`DROP VIEW IF EXISTS user_all_permissions`);
      
      await query(`
        CREATE VIEW user_all_permissions AS
        SELECT DISTINCT
          u.id as user_id,
          u.username,
          u.role,
          p.id as permission_id,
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
          u.role,
          p.id as permission_id,
          p.permission_name,
          p.permission_display_name,
          p.resource,
          p.action,
          'direct' as permission_source
        FROM users u
        JOIN user_permissions up ON u.id = up.user_id
        JOIN permissions p ON up.permission_id = p.id
        WHERE u.active = 1 AND p.is_active = 1
      `);
      
      console.log('✅ View user_all_permissions atualizada!');
    } catch (viewError) {
      console.warn('⚠️  Erro ao criar view:', viewError.message);
    }

    // 6. VERIFICAÇÃO FINAL
    console.log('\n📊 Verificação Final do Setup...');
    
    const stats = await query(`
      SELECT
        (SELECT COUNT(*) FROM roles WHERE is_active = 1) as total_roles,
        (SELECT COUNT(*) FROM permissions WHERE is_active = 1) as total_permissions,
        (SELECT COUNT(*) FROM role_permissions) as total_role_permissions,
        (SELECT COUNT(*) FROM users WHERE active = 1) as total_users
    `);
    
    console.log('\n🎉 Setup RBAC Concluído com Sucesso!');
    console.log('================================================');
    console.log(`📋 Roles Ativos: ${stats[0].total_roles}`);
    console.log(`🔐 Permissões Ativas: ${stats[0].total_permissions}`);
    console.log(`🔗 Role-Permissions: ${stats[0].total_role_permissions}`);
    console.log(`👥 Usuários Ativos: ${stats[0].total_users}`);
    console.log('================================================');
    
    console.log('\n📝 Próximos Passos:');
    console.log('1. Login: admin / admin123');
    console.log('2. Acessar /usuarios para gerenciamento');
    console.log('3. Configurar usuários adicionais');
    console.log('4. Revisar permissões conforme necessário');
    
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Erro no setup RBAC:', error);
    process.exit(1);
  }
};

// Executar se chamado diretamente
if (require.main === module) {
  setupRBACData();
}

module.exports = { setupRBACData };