const express = require('express');
const router = express.Router();
const RBACService = require('../services/rbac-service');
const RBACModels = require('../models/rbac');
const { authMiddleware, requireRBACAdmin, requireRBACPermission } = require('../middleware/auth');

/**
 * RBAC Routes - Gerenciamento de Roles, Permissions e Users
 * Todas as rotas requerem autenticação
 */

// Aplicar middleware de autenticação a todas as rotas
router.use(authMiddleware);

// =======================================================================================
// ROLES MANAGEMENT
// =======================================================================================

/**
 * GET /api/rbac/roles - Listar todos os roles
 * Permissão: users.view ou admin
 */
router.get('/roles', requireRBACPermission('users.view'), async (req, res) => {
  try {
    const result = await RBACService.getAllRolesWithStats();
    
    if (!result.success) {
      return res.status(500).json(result);
    }

    res.json({
      success: true,
      roles: result.data
    });
  } catch (error) {
    console.error('Erro ao buscar roles:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * POST /api/rbac/roles - Criar novo role
 * Permissão: admin apenas
 */
router.post('/roles', requireRBACAdmin, async (req, res) => {
  try {
    const result = await RBACService.createRole(req.body, req.user.id);
    
    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('Erro ao criar role:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * PUT /api/rbac/roles/:id/permissions - Atualizar permissões de um role
 * Permissão: admin apenas
 */
router.put('/roles/:id/permissions', requireRBACAdmin, async (req, res) => {
  try {
    const { permissionIds } = req.body;
    
    if (!Array.isArray(permissionIds)) {
      return res.status(400).json({
        success: false,
        error: 'permissionIds deve ser um array'
      });
    }

    const result = await RBACService.updateRolePermissions(
      parseInt(req.params.id), 
      permissionIds, 
      req.user.id
    );
    
    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json(result);
  } catch (error) {
    console.error('Erro ao atualizar permissões do role:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * GET /api/rbac/roles/:id/permissions - Obter permissões de um role
 * Permissão: users.view
 */
router.get('/roles/:id/permissions', requireRBACPermission('users.view'), async (req, res) => {
  try {
    const permissions = await RBACModels.getRolePermissions(parseInt(req.params.id));
    
    res.json({
      success: true,
      permissions: permissions
    });
  } catch (error) {
    console.error('Erro ao buscar permissões do role:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// =======================================================================================
// PERMISSIONS MANAGEMENT
// =======================================================================================

/**
 * GET /api/rbac/permissions - Listar todas as permissões
 * Permissão: users.view
 */
router.get('/permissions', requireRBACPermission('users.view'), async (req, res) => {
  try {
    const permissions = await RBACModels.getAllPermissions();
    const grouped = await RBACModels.getPermissionsByResourceGrouped();
    
    res.json({
      success: true,
      permissions: permissions,
      grouped: grouped
    });
  } catch (error) {
    console.error('Erro ao buscar permissões:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * GET /api/rbac/permissions/resource/:resource - Listar permissões por recurso
 * Permissão: users.view
 */
router.get('/permissions/resource/:resource', requireRBACPermission('users.view'), async (req, res) => {
  try {
    const permissions = await RBACModels.getPermissionsByResource(req.params.resource);
    
    res.json({
      success: true,
      permissions: permissions
    });
  } catch (error) {
    console.error('Erro ao buscar permissões por recurso:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// =======================================================================================
// USER MANAGEMENT
// =======================================================================================

/**
 * GET /api/rbac/users - Listar usuários com roles e permissões
 * Permissão: users.view
 */
router.get('/users', requireRBACPermission('users.view'), async (req, res) => {
  try {
    const result = await RBACService.getUsersWithRolesAndPermissions();
    
    if (!result.success) {
      return res.status(500).json(result);
    }

    res.json({
      success: true,
      users: result.data
    });
  } catch (error) {
    console.error('Erro ao buscar usuários:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * PUT /api/rbac/users/:id/role - Alterar role de um usuário
 * Permissão: users.manage_roles
 */
router.put('/users/:id/role', requireRBACPermission('users.manage_roles'), async (req, res) => {
  try {
    const { roleId } = req.body;
    
    if (!roleId) {
      return res.status(400).json({
        success: false,
        error: 'roleId é obrigatório'
      });
    }

    const result = await RBACService.changeUserRole(
      parseInt(req.params.id),
      parseInt(roleId),
      req.user.id,
      req.user.role
    );
    
    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json(result);
  } catch (error) {
    console.error('Erro ao alterar role do usuário:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * GET /api/rbac/users/:id/permissions - Obter permissões de um usuário
 * Permissão: users.view (ou próprio usuário)
 */
router.get('/users/:id/permissions', requireRBACPermission('users.view'), async (req, res) => {
  try {
    const targetUserId = parseInt(req.params.id);
    
    // Verificar se é o próprio usuário ou se tem permissão users.view
    if (req.user.id !== targetUserId) {
      const hasPermission = await RBACModels.userHasPermission(req.user.id, 'users.view');
      
      if (!hasPermission && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Acesso negado. Você só pode ver suas próprias permissões.'
        });
      }
    }

    const result = await RBACService.getUserPermissions(targetUserId);
    
    if (!result.success) {
      return res.status(500).json(result);
    }

    res.json(result);
  } catch (error) {
    console.error('Erro ao buscar permissões do usuário:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * POST /api/rbac/users/:id/permissions - Conceder permissão específica a usuário
 * Permissão: admin apenas
 */
router.post('/users/:id/permissions', requireRBACAdmin, async (req, res) => {
  try {
    const { permissionId, expiresAt } = req.body;
    
    if (!permissionId) {
      return res.status(400).json({
        success: false,
        error: 'permissionId é obrigatório'
      });
    }

    await RBACModels.grantPermissionToUser(
      parseInt(req.params.id),
      parseInt(permissionId),
      req.user.id,
      expiresAt ? new Date(expiresAt) : null
    );

    // Log da ação
    await RBACModels.logRBACAction(
      req.user.id,
      'permission_grant',
      'user',
      req.params.id,
      { permission_id: permissionId, expires_at: expiresAt }
    );

    res.json({
      success: true,
      message: 'Permissão concedida com sucesso'
    });
  } catch (error) {
    console.error('Erro ao conceder permissão:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * DELETE /api/rbac/users/:id/permissions/:permissionId - Remover permissão de usuário
 * Permissão: admin apenas
 */
router.delete('/users/:id/permissions/:permissionId', requireRBACAdmin, async (req, res) => {
  try {
    await RBACModels.revokePermissionFromUser(
      parseInt(req.params.id),
      parseInt(req.params.permissionId)
    );

    // Log da ação
    await RBACModels.logRBACAction(
      req.user.id,
      'permission_revoke',
      'user',
      req.params.id,
      { permission_id: req.params.permissionId }
    );

    res.json({
      success: true,
      message: 'Permissão removida com sucesso'
    });
  } catch (error) {
    console.error('Erro ao remover permissão:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// =======================================================================================
// PERMISSION CHECKING
// =======================================================================================

/**
 * POST /api/rbac/check-permission - Verificar se usuário tem permissão específica
 * Qualquer usuário autenticado pode verificar suas próprias permissões
 */
router.post('/check-permission', async (req, res) => {
  try {
    const { permission, userId } = req.body;
    
    if (!permission) {
      return res.status(400).json({
        success: false,
        error: 'permission é obrigatório'
      });
    }

    // Se userId for fornecido e for diferente do usuário atual, verificar permissão
    const targetUserId = userId || req.user.id;
    
    if (targetUserId !== req.user.id) {
      const canCheckOthers = await RBACModels.userHasPermission(req.user.id, 'users.view');
      
      if (!canCheckOthers && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Você só pode verificar suas próprias permissões'
        });
      }
    }

    const result = await RBACService.checkUserPermission(targetUserId, permission);
    res.json(result);
  } catch (error) {
    console.error('Erro ao verificar permissão:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * POST /api/rbac/check-permissions - Verificar múltiplas permissões
 * Qualquer usuário autenticado pode verificar suas próprias permissões
 */
router.post('/check-permissions', async (req, res) => {
  try {
    const { permissions, userId } = req.body;
    
    if (!Array.isArray(permissions)) {
      return res.status(400).json({
        success: false,
        error: 'permissions deve ser um array'
      });
    }

    const targetUserId = userId || req.user.id;
    
    if (targetUserId !== req.user.id) {
      const canCheckOthers = await RBACModels.userHasPermission(req.user.id, 'users.view');
      
      if (!canCheckOthers && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Você só pode verificar suas próprias permissões'
        });
      }
    }

    const result = await RBACService.checkUserPermissions(targetUserId, permissions);
    res.json(result);
  } catch (error) {
    console.error('Erro ao verificar permissões:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

// =======================================================================================
// AUDIT & REPORTING
// =======================================================================================

/**
 * GET /api/rbac/audit - Obter logs de auditoria
 * Permissão: admin apenas
 */
router.get('/audit', requireRBACAdmin, async (req, res) => {
  try {
    const {
      limit = 50,
      offset = 0,
      userId,
      action,
      resourceType
    } = req.query;

    const filters = {};
    if (userId) filters.userId = parseInt(userId);
    if (action) filters.action = action;
    if (resourceType) filters.resourceType = resourceType;

    const result = await RBACService.getAuditReport(
      filters,
      parseInt(limit),
      parseInt(offset)
    );
    
    res.json(result);
  } catch (error) {
    console.error('Erro ao buscar audit logs:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

/**
 * GET /api/rbac/stats - Obter estatísticas do sistema RBAC
 * Permissão: users.view
 */
router.get('/stats', requireRBACPermission('users.view'), async (req, res) => {
  try {
    const result = await RBACService.getRBACStats();
    res.json(result);
  } catch (error) {
    console.error('Erro ao buscar estatísticas:', error);
    res.status(500).json({
      success: false,
      error: 'Erro interno do servidor'
    });
  }
});

module.exports = router;