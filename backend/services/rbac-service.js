const RBACModels = require('../models/rbac');

/**
 * RBAC Service - Serviços de negócio para controle de acesso
 * Implementa a lógica de negócio para o sistema RBAC
 */

class RBACService {
  // =======================================================================================
  // ROLE MANAGEMENT
  // =======================================================================================

  /**
   * Obter todos os roles com estatísticas
   */
  static async getAllRolesWithStats() {
    try {
      const roles = await RBACModels.getAllRoles();
      
      // Enriquecer com permissões detalhadas
      for (const role of roles) {
        role.permissions = await RBACModels.getRolePermissions(role.id);
      }
      
      return {
        success: true,
        data: roles
      };
    } catch (error) {
      console.error('Erro ao buscar roles:', error);
      return {
        success: false,
        error: 'Erro interno ao buscar roles'
      };
    }
  }

  /**
   * Criar novo role com validações
   */
  static async createRole(roleData, createdBy = null) {
    try {
      // Validações
      if (!roleData.role_name || !roleData.role_display_name) {
        return {
          success: false,
          error: 'Nome do role é obrigatório'
        };
      }

      // Verificar se role já existe
      const existing = await RBACModels.getRoleByName(roleData.role_name);
      if (existing) {
        return {
          success: false,
          error: 'Role com esse nome já existe'
        };
      }

      // Criar role
      const newRole = await RBACModels.createRole(roleData);

      // Log da criação
      await RBACModels.logRBACAction(
        createdBy,
        'role_create',
        'role',
        newRole.id,
        { role_name: roleData.role_name, role_display_name: roleData.role_display_name }
      );

      return {
        success: true,
        data: newRole,
        message: 'Role criado com sucesso'
      };
    } catch (error) {
      console.error('Erro ao criar role:', error);
      return {
        success: false,
        error: 'Erro interno ao criar role'
      };
    }
  }

  /**
   * Atualizar permissões de um role
   */
  static async updateRolePermissions(roleId, permissionIds, updatedBy = null) {
    try {
      const role = await RBACModels.getRoleById(roleId);
      if (!role) {
        return {
          success: false,
          error: 'Role não encontrado'
        };
      }

      // Obter permissões atuais para log
      const oldPermissions = await RBACModels.getRolePermissions(roleId);

      // Atualizar permissões
      await RBACModels.setRolePermissions(roleId, permissionIds, updatedBy);

      // Obter novas permissões
      const newPermissions = await RBACModels.getRolePermissions(roleId);

      // Log da alteração
      await RBACModels.logRBACAction(
        updatedBy,
        'role_permissions_update',
        'role',
        roleId,
        {
          role_name: role.role_name,
          old_permissions: oldPermissions.length,
          new_permissions: newPermissions.length,
          permission_ids: permissionIds
        }
      );

      return {
        success: true,
        data: {
          role: role,
          permissions: newPermissions
        },
        message: 'Permissões atualizadas com sucesso'
      };
    } catch (error) {
      console.error('Erro ao atualizar permissões do role:', error);
      return {
        success: false,
        error: 'Erro interno ao atualizar permissões'
      };
    }
  }

  // =======================================================================================
  // USER MANAGEMENT
  // =======================================================================================

  /**
   * Obter usuários com roles e permissões
   */
  static async getUsersWithRolesAndPermissions() {
    try {
      const users = await RBACModels.getUsersWithRoles();
      
      // Enriquecer com permissões
      for (const user of users) {
        if (user.id) {
          user.permissions = await RBACModels.getUserAllPermissions(user.id);
        }
      }
      
      return {
        success: true,
        data: users
      };
    } catch (error) {
      console.error('Erro ao buscar usuários:', error);
      return {
        success: false,
        error: 'Erro interno ao buscar usuários'
      };
    }
  }

  /**
   * Alterar role de usuário com validações de segurança
   */
  static async changeUserRole(userId, newRoleId, changedBy, requesterRole = 'user') {
    try {
      // Validar se o role de destino existe
      const targetRole = await RBACModels.getRoleById(newRoleId);
      if (!targetRole) {
        return {
          success: false,
          error: 'Role de destino não encontrado'
        };
      }

      // Validar hierarquia: usuário não pode promover para nível superior ao seu
      if (requesterRole !== 'admin') {
        const requesterRoleData = await RBACModels.getRoleByName(requesterRole);
        
        if (!requesterRoleData || targetRole.hierarchy_level >= requesterRoleData.hierarchy_level) {
          return {
            success: false,
            error: 'Não é possível atribuir role de nível igual ou superior ao seu'
          };
        }
      }

      // Executar mudança
      await RBACModels.changeUserRole(userId, newRoleId, changedBy);

      return {
        success: true,
        message: `Usuário promovido para ${targetRole.role_display_name} com sucesso`
      };
    } catch (error) {
      console.error('Erro ao alterar role do usuário:', error);
      return {
        success: false,
        error: 'Erro interno ao alterar role'
      };
    }
  }

  // =======================================================================================
  // PERMISSION CHECKING
  // =======================================================================================

  /**
   * Verificar se usuário tem permissão específica
   */
  static async checkUserPermission(userId, permissionName) {
    try {
      const hasPermission = await RBACModels.userHasPermission(userId, permissionName);
      
      return {
        success: true,
        hasPermission,
        permission: permissionName
      };
    } catch (error) {
      console.error('Erro ao verificar permissão:', error);
      return {
        success: false,
        hasPermission: false,
        error: 'Erro interno ao verificar permissão'
      };
    }
  }

  /**
   * Verificar múltiplas permissões de uma vez
   */
  static async checkUserPermissions(userId, permissionNames) {
    try {
      const results = {};
      
      for (const permission of permissionNames) {
        results[permission] = await RBACModels.userHasPermission(userId, permission);
      }
      
      return {
        success: true,
        permissions: results
      };
    } catch (error) {
      console.error('Erro ao verificar permissões:', error);
      return {
        success: false,
        error: 'Erro interno ao verificar permissões'
      };
    }
  }

  /**
   * Obter todas as permissões de um usuário
   */
  static async getUserPermissions(userId) {
    try {
      const permissions = await RBACModels.getUserAllPermissions(userId);
      
      // Agrupar por recurso para facilitar o uso no frontend
      const grouped = {};
      const all = [];
      
      permissions.forEach(perm => {
        all.push(perm.permission_name);
        
        if (!grouped[perm.resource]) {
          grouped[perm.resource] = [];
        }
        grouped[perm.resource].push(perm);
      });
      
      return {
        success: true,
        data: {
          all_permissions: all,
          grouped_permissions: grouped,
          detailed_permissions: permissions
        }
      };
    } catch (error) {
      console.error('Erro ao obter permissões do usuário:', error);
      return {
        success: false,
        error: 'Erro interno ao obter permissões'
      };
    }
  }

  // =======================================================================================
  // MIDDLEWARE HELPERS
  // =======================================================================================

  /**
   * Gerar middleware de verificação de permissão
   */
  static requirePermission(permissionName) {
    return async (req, res, next) => {
      try {
        if (!req.user || !req.user.id) {
          return res.status(401).json({
            success: false,
            error: 'Usuário não autenticado'
          });
        }

        // Admin sempre tem todas as permissões
        if (req.user.role === 'admin') {
          return next();
        }

        const hasPermission = await RBACModels.userHasPermission(req.user.id, permissionName);
        
        if (!hasPermission) {
          await RBACModels.logRBACAction(
            req.user.id,
            'permission_denied',
            'endpoint',
            req.path,
            { required_permission: permissionName },
            req.ip,
            req.get('User-Agent')
          );

          return res.status(403).json({
            success: false,
            error: 'Permissão insuficiente',
            required_permission: permissionName
          });
        }

        next();
      } catch (error) {
        console.error('Erro na verificação de permissão:', error);
        return res.status(500).json({
          success: false,
          error: 'Erro interno na verificação de permissão'
        });
      }
    };
  }

  /**
   * Gerar middleware de verificação de múltiplas permissões (OR)
   */
  static requireAnyPermission(permissionNames) {
    return async (req, res, next) => {
      try {
        if (!req.user || !req.user.id) {
          return res.status(401).json({
            success: false,
            error: 'Usuário não autenticado'
          });
        }

        // Admin sempre tem todas as permissões
        if (req.user.role === 'admin') {
          return next();
        }

        let hasAnyPermission = false;
        for (const permission of permissionNames) {
          if (await RBACModels.userHasPermission(req.user.id, permission)) {
            hasAnyPermission = true;
            break;
          }
        }
        
        if (!hasAnyPermission) {
          await RBACModels.logRBACAction(
            req.user.id,
            'permission_denied',
            'endpoint',
            req.path,
            { required_permissions: permissionNames },
            req.ip,
            req.get('User-Agent')
          );

          return res.status(403).json({
            success: false,
            error: 'Permissão insuficiente',
            required_permissions: permissionNames
          });
        }

        next();
      } catch (error) {
        console.error('Erro na verificação de permissões:', error);
        return res.status(500).json({
          success: false,
          error: 'Erro interno na verificação de permissões'
        });
      }
    };
  }

  // =======================================================================================
  // AUDIT & REPORTING
  // =======================================================================================

  /**
   * Obter relatório de auditoria
   */
  static async getAuditReport(filters = {}, limit = 100, offset = 0) {
    try {
      const logs = await RBACModels.getAuditLogs(limit, offset, filters);
      
      return {
        success: true,
        data: logs,
        pagination: {
          limit,
          offset,
          count: logs.length
        }
      };
    } catch (error) {
      console.error('Erro ao obter relatório de auditoria:', error);
      return {
        success: false,
        error: 'Erro interno ao obter relatório'
      };
    }
  }

  /**
   * Obter estatísticas do sistema RBAC
   */
  static async getRBACStats() {
    try {
      const [roles, permissions, users] = await Promise.all([
        RBACModels.getAllRoles(),
        RBACModels.getAllPermissions(),
        RBACModels.getUsersWithRoles()
      ]);

      // Estatísticas por role
      const roleStats = {};
      users.forEach(user => {
        if (user.role_name) {
          if (!roleStats[user.role_name]) {
            roleStats[user.role_name] = 0;
          }
          roleStats[user.role_name]++;
        }
      });

      return {
        success: true,
        data: {
          total_roles: roles.length,
          total_permissions: permissions.length,
          total_users: users.length,
          users_by_role: roleStats,
          roles: roles.map(r => ({
            name: r.role_name,
            display_name: r.role_display_name,
            user_count: r.user_count,
            permission_count: r.permission_count
          }))
        }
      };
    } catch (error) {
      console.error('Erro ao obter estatísticas RBAC:', error);
      return {
        success: false,
        error: 'Erro interno ao obter estatísticas'
      };
    }
  }

  // =======================================================================================
  // UTILITY FUNCTIONS
  // =======================================================================================

  /**
   * Inicializar usuário admin se não existir
   */
  static async initializeAdminUser(adminData) {
    try {
      const { query } = require('../config/database');
      
      // Verificar se já existe admin
      const admins = await query(`
        SELECT COUNT(*) as count
        FROM users u
        JOIN roles r ON u.role_id = r.id
        WHERE r.name = 'admin' AND u.status = 'active'
      `);
      
      if (admins[0].count > 0) {
        return {
          success: true,
          message: 'Admin já existe no sistema'
        };
      }

      // Buscar role admin
      const adminRole = await RBACModels.getRoleByName('admin');
      if (!adminRole) {
        return {
          success: false,
          error: 'Role admin não encontrado'
        };
      }

      // Criar usuário admin
      const bcrypt = require('bcryptjs');
      const hashedPassword = await bcrypt.hash(adminData.password, 12);

      await query(`
        INSERT INTO users (username, full_name, email, password_hash, role_id, active)
        VALUES (?, ?, ?, ?, ?, 1)
      `, [adminData.username, adminData.full_name, adminData.email, hashedPassword, adminRole.id]);

      await RBACModels.logRBACAction(
        null,
        'admin_user_created',
        'user',
        adminData.username,
        { username: adminData.username }
      );

      return {
        success: true,
        message: 'Usuário admin criado com sucesso'
      };
    } catch (error) {
      console.error('Erro ao criar usuário admin:', error);
      return {
        success: false,
        error: 'Erro interno ao criar admin'
      };
    }
  }
}

module.exports = RBACService;