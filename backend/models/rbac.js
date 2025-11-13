const { query } = require('../config/database');

/**
 * RBAC Models - Role-Based Access Control
 * Modelos para gerenciamento de papéis e permissões
 */

class RBACModels {
  // =======================================================================================
  // ROLES
  // =======================================================================================

  /**
   * Buscar todos os roles
   */
  static async getAllRoles() {
    return await query(`
      SELECT 
        r.*,
        COUNT(DISTINCT rp.permission_id) as permission_count,
        COUNT(DISTINCT u.id) as user_count
      FROM roles r
      LEFT JOIN role_permissions rp ON r.id = rp.role_id
      LEFT JOIN users u ON r.id = u.role_id AND u.status = 'active'
      WHERE r.id IS NOT NULL
      GROUP BY r.id
      ORDER BY r.level DESC
    `);
  }

  /**
   * Buscar role por ID
   */
  static async getRoleById(roleId) {
    const roles = await query('SELECT * FROM roles WHERE id = ?', [roleId]);
    return roles[0] || null;
  }

  /**
   * Buscar role por nome
   */
  static async getRoleByName(roleName) {
    const roles = await query('SELECT * FROM roles WHERE name = ?', [roleName]);
    return roles[0] || null;
  }

  /**
   * Criar novo role
   */
  static async createRole(roleData) {
    const { name, description, level } = roleData;

    const result = await query(`
      INSERT INTO roles (name, description, level)
      VALUES (?, ?, ?)
    `, [name, description, level]);
    
    return { id: result.insertId, ...roleData };
  }

  /**
   * Atualizar role
   */
  static async updateRole(roleId, roleData) {
    const { description, level } = roleData;

    await query(`
      UPDATE roles
      SET description = ?, level = ?
      WHERE id = ?
    `, [description, level, roleId]);
    
    return await this.getRoleById(roleId);
  }

  /**
   * Desativar role (soft delete)
   */
  static async deactivateRole(roleId) {
    await query('UPDATE roles SET is_active = 0, updated_at = NOW() WHERE id = ?', [roleId]);
    return true;
  }

  // =======================================================================================
  // PERMISSIONS
  // =======================================================================================

  /**
   * Buscar todas as permissões
   */
  static async getAllPermissions() {
    return await query(`
      SELECT * FROM permissions 
      WHERE is_active = 1 
      ORDER BY resource, action
    `);
  }

  /**
   * Buscar permissões por recurso
   */
  static async getPermissionsByResource(resource) {
    return await query(`
      SELECT * FROM permissions 
      WHERE resource = ? 
      ORDER BY action
    `, [resource]);
  }

  /**
   * Buscar permissão por nome
   */
  static async getPermissionByName(permissionName) {
    const permissions = await query(
      'SELECT * FROM permissions WHERE name = ?', 
      [permissionName]
    );
    return permissions[0] || null;
  }

  /**
   * Criar nova permissão
   */
  static async createPermission(permissionData) {
    const { name, description, resource, action } = permissionData;

    const result = await query(`
      INSERT INTO permissions (name, description, resource, action)
      VALUES (?, ?, ?, ?)
    `, [name, description, resource, action]);
    
    return { id: result.insertId, ...permissionData };
  }

  // =======================================================================================
  // ROLE-PERMISSIONS
  // =======================================================================================

  /**
   * Buscar permissões de um role
   */
  static async getRolePermissions(roleId) {
    return await query(`
      SELECT p.*, rp.granted_at 
      FROM permissions p
      JOIN role_permissions rp ON p.id = rp.permission_id
      WHERE rp.role_id = ?      ORDER BY p.resource, p.action
    `, [roleId]);
  }

  /**
   * Verificar se role tem permissão específica
   */
  static async roleHasPermission(roleId, permissionName) {
    const result = await query(`
      SELECT COUNT(*) as count 
      FROM role_permissions rp
      JOIN permissions p ON rp.permission_id = p.id
      WHERE rp.role_id = ? AND p.name = ?    `, [roleId, permissionName]);
    
    return result[0].count > 0;
  }

  /**
   * Conceder permissão a role
   */
  static async grantPermissionToRole(roleId, permissionId, grantedBy = null) {
    await query(`
      INSERT IGNORE INTO role_permissions (role_id, permission_id, granted_by)
      VALUES (?, ?, ?)
    `, [roleId, permissionId, grantedBy]);
    
    return true;
  }

  /**
   * Remover permissão de role
   */
  static async revokePermissionFromRole(roleId, permissionId) {
    await query('DELETE FROM role_permissions WHERE role_id = ? AND permission_id = ?', 
                [roleId, permissionId]);
    return true;
  }

  /**
   * Definir permissões completas de um role (substitui todas)
   */
  static async setRolePermissions(roleId, permissionIds, grantedBy = null) {
    // Iniciar transação
    await query('START TRANSACTION');
    
    try {
      // Remover permissões existentes
      await query('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
      
      // Adicionar novas permissões
      if (permissionIds.length > 0) {
        const values = permissionIds.map(permId => `(${roleId}, ${permId}, ${grantedBy || 'NULL'})`).join(',');
        await query(`INSERT INTO role_permissions (role_id, permission_id, granted_by) VALUES ${values}`);
      }
      
      await query('COMMIT');
      return true;
    } catch (error) {
      await query('ROLLBACK');
      throw error;
    }
  }

  // =======================================================================================
  // USER-PERMISSIONS
  // =======================================================================================

  /**
   * Buscar todas as permissões de um usuário (role + user specific)
   */
  static async getUserAllPermissions(userId) {
    return await query(`
      SELECT DISTINCT
        p.id,
        p.name as permission_name,
        p.description as permission_display_name,
        p.resource,
        p.action,
        p.description,
        'role' as source,
        r.name as role_name,
        r.description as role_display_name
      FROM users u
      JOIN roles r ON u.role_id = r.id
      JOIN role_permissions rp ON r.id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE u.id = ? AND u.status = 'active'      UNION

      SELECT DISTINCT
        p.id,
        p.name as permission_name,
        p.description as permission_display_name,
        p.resource,
        p.action,
        p.description,
        'user' as source,
        r.name as role_name,
        r.description as role_display_name
      FROM users u
      JOIN roles r ON u.role_id = r.id
      JOIN user_permissions up ON u.id = up.user_id
      JOIN permissions p ON up.permission_id = p.id
      WHERE u.id = ? AND u.status = 'active'
      
      ORDER BY resource, action
    `, [userId, userId]);
  }

  /**
   * Verificar se usuário tem permissão específica
   */
  static async userHasPermission(userId, permissionName) {
    const result = await query(`
      SELECT COUNT(*) as count FROM (
        SELECT 1
        FROM users u
        JOIN roles r ON u.role_id = r.id
        JOIN role_permissions rp ON r.id = rp.role_id
        JOIN permissions p ON rp.permission_id = p.id
        WHERE u.id = ? AND p.name = ? AND u.status = 'active'        UNION

        SELECT 1
        FROM users u
        JOIN user_permissions up ON u.id = up.user_id
        JOIN permissions p ON up.permission_id = p.id
        WHERE u.id = ? AND p.name = ? AND u.status = 'active'
      ) as permissions
    `, [userId, permissionName, userId, permissionName]);
    
    return result[0].count > 0;
  }

  /**
   * Conceder permissão específica a usuário
   */
  static async grantPermissionToUser(userId, permissionId, grantedBy = null, expiresAt = null) {
    await query(`
      INSERT IGNORE INTO user_permissions (user_id, permission_id, granted_by)
      VALUES (?, ?, ?)
    `, [userId, permissionId, grantedBy]);
    
    return true;
  }

  /**
   * Remover permissão específica de usuário
   */
  static async revokePermissionFromUser(userId, permissionId) {
    await query('DELETE FROM user_permissions WHERE user_id = ? AND permission_id = ?', 
                [userId, permissionId]);
    return true;
  }

  // =======================================================================================
  // USERS & ROLES
  // =======================================================================================

  /**
   * Buscar usuários com seus roles
   */
  static async getUsersWithRoles() {
    return await query(`
      SELECT
        u.id,
        u.username,
        u.full_name,
        u.email,
        u.status,
        u.created_at,
        r.id as role_id,
        r.name as role_name,
        r.description as role_display_name,
        r.level as hierarchy_level
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.status = 'active'
      ORDER BY r.level DESC, u.username
    `);
  }

  /**
   * Alterar role de um usuário
   */
  static async changeUserRole(userId, newRoleId, changedBy = null) {
    await query('UPDATE users SET role_id = ? WHERE id = ?', [newRoleId, userId]);
    
    // Log da mudança
    await this.logRBACAction(changedBy, 'role_change', 'user', userId, {
      new_role_id: newRoleId,
      user_id: userId
    });
    
    return true;
  }

  // =======================================================================================
  // AUDIT & LOGGING
  // =======================================================================================

  /**
   * Registrar ação no audit log
   */
  static async logRBACAction(userId, action, resourceType, resourceId, details, ipAddress = null, userAgent = null) {
    await query(`
      INSERT INTO rbac_audit_log (user_id, action, resource_type, resource_id, details, ip_address, user_agent)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [userId, action, resourceType, resourceId, JSON.stringify(details), ipAddress, userAgent]);
    
    return true;
  }

  /**
   * Buscar logs de auditoria
   */
  static async getAuditLogs(limit = 100, offset = 0, filters = {}) {
    let whereClause = '1 = 1';
    let params = [];
    
    if (filters.userId) {
      whereClause += ' AND user_id = ?';
      params.push(filters.userId);
    }
    
    if (filters.action) {
      whereClause += ' AND action = ?';
      params.push(filters.action);
    }
    
    if (filters.resourceType) {
      whereClause += ' AND resource_type = ?';
      params.push(filters.resourceType);
    }
    
    params.push(limit, offset);
    
    return await query(`
      SELECT 
        al.*,
        u.username,
        u.full_name
      FROM rbac_audit_log al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE ${whereClause}
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `, params);
  }

  // =======================================================================================
  // UTILITY METHODS
  // =======================================================================================

  /**
   * Verificar se usuário é admin
   */
  static async isUserAdmin(userId) {
    const result = await query(`
      SELECT COUNT(*) as count
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.id = ? AND r.name = 'admin' AND u.status = 'active'
    `, [userId]);
    
    return result[0].count > 0;
  }

  /**
   * Buscar hierarquia de roles
   */
  static async getRoleHierarchy() {
    return await query(`
      SELECT name as role_name, description as role_display_name, level as hierarchy_level
      FROM roles
      ORDER BY level DESC
    `);
  }

  /**
   * Buscar permissões agrupadas por recurso
   */
  static async getPermissionsByResourceGrouped() {
    const permissions = await this.getAllPermissions();
    
    const grouped = {};
    permissions.forEach(perm => {
      if (!grouped[perm.resource]) {
        grouped[perm.resource] = [];
      }
      grouped[perm.resource].push(perm);
    });
    
    return grouped;
  }
}

module.exports = RBACModels;