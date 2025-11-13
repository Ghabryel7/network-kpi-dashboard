/**
 * API v3 - Users Management
 * Sistema robusto de gerenciamento de usuários para Surf Telecom Dashboard v3.0
 * 
 * Endpoints:
 * - GET /api/v3/users - Listar usuários (admin only)
 * - GET /api/v3/users/:id - Obter usuário específico
 * - PUT /api/v3/users/:id/role - Alterar role (admin only)  
 * - DELETE /api/v3/users/:id - Deletar usuário (admin only)
 * - GET /api/v3/users/profile - Perfil do usuário logado
 * - PUT /api/v3/users/profile - Atualizar perfil próprio
 * - POST /api/v3/users - Criar usuário (admin only)
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { body, param, validationResult } = require('express-validator');
const { query } = require('../../config/database');
const { authMiddleware, requireAdmin } = require('../../middleware/auth');
const unifiedCache = require('../../middleware/unifiedCache');

// Rate limiting para operações sensíveis
const strictRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10, // 10 tentativas por IP
  message: {
    error: 'Muitas tentativas. Tente novamente em 15 minutos.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  trustProxy: false, // Desabilitar trust proxy para evitar erro X-Forwarded-For
});

const moderateRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutos
  max: 20, // 20 tentativas por IP
  message: {
    error: 'Muitas tentativas. Tente novamente em 5 minutos.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  trustProxy: false, // Desabilitar trust proxy para evitar erro X-Forwarded-For
});

// Middleware para logs de auditoria
const auditLog = async (req, action, resource, details = {}) => {
  try {
    await query(`
      INSERT INTO rbac_audit_log (user_id, action, resource, details, ip_address, user_agent, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NOW())
    `, [
      req.user?.id || null,
      action,
      resource,
      JSON.stringify(details),
      req.ip,
      req.get('User-Agent')
    ]);
  } catch (error) {
    console.warn('Erro no log de auditoria:', error.message);
  }
};

// Validadores
const createUserValidators = [
  body('username')
    .isLength({ min: 3, max: 50 })
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username deve ter 3-50 caracteres e conter apenas letras, números e _'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Email inválido'),
  body('full_name')
    .isLength({ min: 2, max: 100 })
    .withMessage('Nome completo deve ter 2-100 caracteres'),
  body('password')
    .isLength({ min: 8 })
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('Senha deve ter min 8 caracteres com maiúscula, minúscula, número e símbolo'),
  body('role_name')
    .isIn(['assistente', 'analista', 'gerente', 'admin'])
    .withMessage('Role inválido')
];

const updateRoleValidators = [
  param('id').isInt({ min: 1 }).withMessage('ID do usuário inválido'),
  body('role_name')
    .isIn(['assistente', 'analista', 'gerente', 'admin'])
    .withMessage('Role inválido'),
  body('notes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Notas muito longas (max 500 caracteres)')
];

const updateProfileValidators = [
  body('full_name')
    .optional()
    .isLength({ min: 2, max: 100 })
    .withMessage('Nome completo deve ter 2-100 caracteres'),
  body('email')
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage('Email inválido'),
  body('current_password')
    .optional()
    .isLength({ min: 1 })
    .withMessage('Senha atual obrigatória para alterações'),
  body('new_password')
    .optional()
    .isLength({ min: 8 })
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage('Nova senha deve ter min 8 caracteres com maiúscula, minúscula, número e símbolo')
];

// GET /api/v3/users - Listar usuários (admin only)
router.get('/', authMiddleware, requireAdmin, moderateRateLimit, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = (page - 1) * limit;
    const search = req.query.search || '';
    const roleFilter = req.query.role || '';

    let whereClause = 'WHERE u.id != ?'; // Excluir o próprio admin
    let queryParams = [req.user.id];

    if (search) {
      whereClause += ' AND (u.username LIKE ? OR u.full_name LIKE ? OR u.email LIKE ?)';
      const searchTerm = `%${search}%`;
      queryParams.push(searchTerm, searchTerm, searchTerm);
    }

    if (roleFilter) {
      whereClause += ' AND r.name = ?';
      queryParams.push(roleFilter);
    }

    // Query principal
    const users = await query(`
      SELECT
        u.id,
        u.username,
        u.full_name,
        u.email,
        u.role_id,
        r.name as role,
        r.name as role_display_name,
        r.level as hierarchy_level,
        u.status as active,
        u.created_at,
        u.last_login
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      ${whereClause}
      ORDER BY u.created_at DESC
      LIMIT ? OFFSET ?
    `, [...queryParams, limit, offset]);

    // Count total para paginação
    const totalResult = await query(`
      SELECT COUNT(*) as total
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      ${whereClause}
    `, queryParams);

    const total = totalResult[0].total;
    const totalPages = Math.ceil(total / limit);

    // Log da consulta
    await auditLog(req, 'users_list', 'users', {
      search,
      role_filter: roleFilter,
      page,
      total_found: users.length
    });

    res.json({
      success: true,
      users: users.map(user => ({
        ...user,
        password_hash: undefined, // Nunca retornar hash da senha
        last_login: user.last_login ? new Date(user.last_login).toISOString() : null,
        created_at: new Date(user.created_at).toISOString(),
        activity_count: 0, // Placeholder - será implementado depois
        last_activity: null // Placeholder - será implementado depois
      })),
      pagination: {
        current_page: page,
        total_pages: totalPages,
        total_items: total,
        items_per_page: limit,
        has_next: page < totalPages,
        has_prev: page > 1
      }
    });

  } catch (error) {
    console.error('Erro ao listar usuários:', error);
    await auditLog(req, 'users_list_error', 'users', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao listar usuários',
      code: 'INTERNAL_ERROR'
    });
  }
});

// GET /api/v3/users/:id - Obter usuário específico
router.get('/:id', authMiddleware, param('id').isInt(), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const userId = parseInt(req.params.id);
    
    // Verificar permissões: admin pode ver qualquer usuário, outros apenas a si mesmos
    if (req.user.role !== 'admin' && req.user.id !== userId) {
      await auditLog(req, 'users_view_denied', 'users', { target_user_id: userId });
      return res.status(403).json({
        error: 'Acesso negado. Você só pode visualizar seu próprio perfil.',
        code: 'ACCESS_DENIED'
      });
    }

    const users = await query(`
      SELECT
        u.id,
        u.username,
        u.full_name,
        u.email,
        u.role_id,
        r.name as role,
        r.name as role_display_name,
        r.level as hierarchy_level,
        u.status as active,
        u.created_at,
        u.last_login
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `, [userId]);

    if (users.length === 0) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
        code: 'USER_NOT_FOUND'
      });
    }

    const user = users[0];

    await auditLog(req, 'users_view', 'users', { target_user_id: userId });

    res.json({
      success: true,
      user: {
        ...user,
        password_hash: undefined,
        hierarchyLevel: user.hierarchy_level, // Adicionar hierarchyLevel
        last_login: user.last_login ? new Date(user.last_login).toISOString() : null,
        created_at: new Date(user.created_at).toISOString()
      }
    });

  } catch (error) {
    console.error('Erro ao obter usuário:', error);
    await auditLog(req, 'users_view_error', 'users', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao obter usuário',
      code: 'INTERNAL_ERROR'
    });
  }
});

// POST /api/v3/users - Criar usuário (admin only)
router.post('/', authMiddleware, requireAdmin, strictRateLimit, createUserValidators, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const { username, email, full_name, password, role_name } = req.body;

    // Verificar se username/email já existem
    const existing = await query(`
      SELECT id, username, email FROM users WHERE username = ? OR email = ?
    `, [username, email]);

    if (existing.length > 0) {
      const conflicts = [];
      existing.forEach(user => {
        if (user.username === username) conflicts.push('username');
        if (user.email === email) conflicts.push('email');
      });

      await auditLog(req, 'users_create_conflict', 'users', { username, email, conflicts });

      return res.status(400).json({
        error: 'Usuário já existe',
        code: 'USER_ALREADY_EXISTS',
        conflicts
      });
    }

    // Buscar role_id
    const roles = await query('SELECT id FROM roles WHERE name = ?', [role_name]);
    if (roles.length === 0) {
      return res.status(400).json({
        error: 'Role inválido',
        code: 'INVALID_ROLE'
      });
    }

    const roleId = roles[0].id;

    // Hash da senha
    const passwordHash = await bcrypt.hash(password, 12);

    // Criar usuário
    const result = await query(`
      INSERT INTO users (username, password_hash, full_name, email, role_id, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', NOW())
    `, [username, passwordHash, full_name, email, roleId]);

    const newUserId = result.insertId;

    await auditLog(req, 'users_create', 'users', {
      created_user_id: newUserId,
      username,
      email,
      role: role_name
    });

    res.status(201).json({
      success: true,
      message: `Usuário ${username} criado com sucesso!`,
      user: {
        id: newUserId,
        username,
        full_name,
        email,
        role: role_name,
        active: true,
        created_at: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Erro ao criar usuário:', error);
    await auditLog(req, 'users_create_error', 'users', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao criar usuário',
      code: 'INTERNAL_ERROR'
    });
  }
});

// PUT /api/v3/users/:id - Atualizar usuário específico (admin only)
router.put('/:id', authMiddleware, requireAdmin, strictRateLimit, [
  param('id').isInt({ min: 1 }).withMessage('ID do usuário inválido'),
  body('full_name')
    .optional()
    .isLength({ min: 2, max: 100 })
    .withMessage('Nome completo deve ter 2-100 caracteres'),
  body('email')
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage('Email inválido'),
  body('role')
    .optional()
    .isIn(['assistente', 'analista', 'gerente', 'admin'])
    .withMessage('Role inválido'),
  body('hierarchyLevel')
    .optional()
    .isInt({ min: 1, max: 4 })
    .withMessage('Nível hierárquico inválido')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const userId = parseInt(req.params.id);
    const { full_name, email, role, hierarchyLevel } = req.body;

    // Não permitir alterar a si mesmo
    if (userId === req.user.id) {
      await auditLog(req, 'users_update_self_denied', 'users', { target_user_id: userId });
      return res.status(400).json({
        error: 'Use o endpoint /profile/me para alterar seu próprio perfil',
        code: 'CANNOT_UPDATE_SELF'
      });
    }

    // Buscar usuário atual
    const users = await query(`
      SELECT u.id, u.username, u.full_name, u.email, u.role_id, r.name as role
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `, [userId]);

    if (users.length === 0) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
        code: 'USER_NOT_FOUND'
      });
    }

    const currentUser = users[0];
    const updateFields = [];
    const updateValues = [];
    const changes = {};

    // Atualizar nome se fornecido
    if (full_name && full_name !== currentUser.full_name) {
      updateFields.push('full_name = ?');
      updateValues.push(full_name);
      changes.full_name = { old: currentUser.full_name, new: full_name };
    }

    // Atualizar email se fornecido
    if (email && email !== currentUser.email) {
      // Verificar se email já existe
      const existingEmail = await query('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
      if (existingEmail.length > 0) {
        return res.status(400).json({
          error: 'Email já está em uso por outro usuário',
          code: 'EMAIL_ALREADY_EXISTS'
        });
      }

      updateFields.push('email = ?');
      updateValues.push(email);
      changes.email = { old: currentUser.email, new: email };
    }

    // Atualizar role se fornecido
    if (role && role !== currentUser.role) {
      // Buscar novo role_id
      const roles = await query('SELECT id FROM roles WHERE name = ?', [role]);
      if (roles.length === 0) {
        return res.status(400).json({
          error: 'Role inválido',
          code: 'INVALID_ROLE'
        });
      }

      const newRoleId = roles[0].id;
      updateFields.push('role_id = ?');
      updateValues.push(newRoleId);
      changes.role = { old: currentUser.role, new: role };
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        error: 'Nenhuma alteração fornecida',
        code: 'NO_CHANGES'
      });
    }

    // Executar update
    updateFields.push('updated_at = NOW()');
    updateValues.push(userId);

    await query(`
      UPDATE users SET ${updateFields.join(', ')} WHERE id = ?
    `, updateValues);

    // Invalidar cache de usuários
    await unifiedCache.invalidate('dashboard:/users*');
    await unifiedCache.invalidate(`dashboard:/users/${userId}*`);

    await auditLog(req, 'users_update', 'users', {
      target_user_id: userId,
      target_username: currentUser.username,
      changes: Object.keys(changes)
    });

    // Buscar dados atualizados
    const updatedUsers = await query(`
      SELECT
        u.id,
        u.username,
        u.full_name,
        u.email,
        u.role_id,
        r.name as role,
        r.name as role_display_name,
        r.level as hierarchy_level,
        u.status as active,
        u.created_at,
        u.last_login
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `, [userId]);

    const updatedUser = updatedUsers[0];

    res.json({
      success: true,
      message: `Usuário ${currentUser.username} atualizado com sucesso`,
      user: {
        ...updatedUser,
        last_login: updatedUser.last_login ? new Date(updatedUser.last_login).toISOString() : null,
        created_at: new Date(updatedUser.created_at).toISOString()
      },
      changes: Object.keys(changes),
      updated_at: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro ao atualizar usuário:', error);
    await auditLog(req, 'users_update_error', 'users', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao atualizar usuário',
      code: 'INTERNAL_ERROR'
    });
  }
});

// PUT /api/v3/users/:id/role - Alterar role (admin only)
router.put('/:id/role', authMiddleware, requireAdmin, strictRateLimit, updateRoleValidators, async (req, res) => {
  try {
    console.log('🔧 [ROLE CHANGE] Requisição recebida:', {
      userId: req.params.id,
      body: req.body,
      user: req.user.username
    });

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.log('❌ [ROLE CHANGE] Erros de validação:', errors.array());
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const userId = parseInt(req.params.id);
    const { role_name, notes = '' } = req.body;

    console.log('🔧 [ROLE CHANGE] Processando:', { userId, role_name, notes });

    // Não permitir alterar próprio role
    if (userId === req.user.id) {
      await auditLog(req, 'users_role_change_self_denied', 'users', { target_user_id: userId });
      return res.status(400).json({
        error: 'Não é possível alterar seu próprio role',
        code: 'CANNOT_CHANGE_OWN_ROLE'
      });
    }

    // Buscar usuário atual
    const users = await query(`
      SELECT u.id, u.username, r.name as role
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `, [userId]);
    if (users.length === 0) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
        code: 'USER_NOT_FOUND'
      });
    }

    const currentUser = users[0];
    console.log('🔧 [ROLE CHANGE] Usuário atual:', currentUser);

    if (currentUser.role === role_name) {
      console.log('⚠️ [ROLE CHANGE] Role já é o mesmo:', { current: currentUser.role, requested: role_name });
      return res.status(400).json({
        error: 'Usuário já possui este role',
        code: 'ROLE_UNCHANGED'
      });
    }

    // Buscar novo role_id
    const roles = await query('SELECT id FROM roles WHERE name = ?', [role_name]);
    console.log('🔧 [ROLE CHANGE] Roles encontrados:', roles);
    if (roles.length === 0) {
      console.log('❌ [ROLE CHANGE] Role inválido:', role_name);
      return res.status(400).json({
        error: 'Role inválido',
        code: 'INVALID_ROLE'
      });
    }

    const newRoleId = roles[0].id;
    console.log('✅ [ROLE CHANGE] Atualizando para role_id:', newRoleId);

    // Atualizar role
    await query(`
      UPDATE users
      SET role_id = ?, updated_at = NOW()
      WHERE id = ?
    `, [newRoleId, userId]);

    console.log('✅ [ROLE CHANGE] Atualização executada com sucesso!');

    // Invalidar cache de usuários
    await unifiedCache.invalidate('dashboard:/users*');
    await unifiedCache.invalidate(`dashboard:/users/${userId}*`);

    await auditLog(req, 'users_role_change', 'users', {
      target_user_id: userId,
      target_username: currentUser.username,
      old_role: currentUser.role,
      new_role: role_name,
      notes
    });

    res.json({
      success: true,
      message: `Role do usuário ${currentUser.username} alterado de ${currentUser.role} para ${role_name}`,
      changes: {
        user_id: userId,
        username: currentUser.username,
        old_role: currentUser.role,
        new_role: role_name,
        changed_by: req.user.username,
        changed_at: new Date().toISOString(),
        notes
      }
    });

  } catch (error) {
    console.error('Erro ao alterar role:', error);
    await auditLog(req, 'users_role_change_error', 'users', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao alterar role',
      code: 'INTERNAL_ERROR'
    });
  }
});

// DELETE /api/v3/users/:id - Deletar usuário (admin only)
router.delete('/:id', authMiddleware, requireAdmin, strictRateLimit, param('id').isInt(), async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const userId = parseInt(req.params.id);

    // Não permitir deletar a si mesmo
    if (userId === req.user.id) {
      await auditLog(req, 'users_delete_self_denied', 'users', { target_user_id: userId });
      return res.status(400).json({
        error: 'Não é possível deletar seu próprio usuário',
        code: 'CANNOT_DELETE_SELF'
      });
    }

    // Buscar usuário
    const users = await query(`
      SELECT u.id, u.username, r.name as role
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `, [userId]);
    if (users.length === 0) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
        code: 'USER_NOT_FOUND'
      });
    }

    const targetUser = users[0];

    // Soft delete (desativar) ao invés de delete físico
    await query('UPDATE users SET status = "inactive", updated_at = NOW() WHERE id = ?', [userId]);

    // Invalidar cache de usuários
    await unifiedCache.invalidate('dashboard:/users*');
    await unifiedCache.invalidate(`dashboard:/users/${userId}*`);

    await auditLog(req, 'users_delete', 'users', {
      target_user_id: userId,
      target_username: targetUser.username,
      target_role: targetUser.role,
      action_type: 'soft_delete'
    });

    res.json({
      success: true,
      message: `Usuário ${targetUser.username} foi desativado com sucesso`,
      deleted_user: {
        id: userId,
        username: targetUser.username,
        role: targetUser.role,
        deleted_by: req.user.username,
        deleted_at: new Date().toISOString(),
        action: 'desativado'
      }
    });

  } catch (error) {
    console.error('Erro ao deletar usuário:', error);
    await auditLog(req, 'users_delete_error', 'users', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao deletar usuário',
      code: 'INTERNAL_ERROR'
    });
  }
});

// GET /api/v3/users/profile - Perfil do usuário logado
router.get('/profile/me', authMiddleware, async (req, res) => {
  try {
    const users = await query(`
      SELECT
        u.id,
        u.username,
        u.full_name,
        u.email,
        u.role_id,
        r.name as role,
        r.name as role_display_name,
        r.level as hierarchy_level,
        u.created_at,
        u.last_login
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `, [req.user.id]);

    if (users.length === 0) {
      return res.status(404).json({
        error: 'Perfil não encontrado',
        code: 'PROFILE_NOT_FOUND'
      });
    }

    const user = users[0];

    res.json({
      success: true,
      profile: {
        ...user,
        hierarchyLevel: user.hierarchy_level,
        last_login: user.last_login ? new Date(user.last_login).toISOString() : null,
        created_at: new Date(user.created_at).toISOString()
      }
    });

  } catch (error) {
    console.error('Erro ao obter perfil:', error);
    res.status(500).json({
      error: 'Erro interno ao obter perfil',
      code: 'INTERNAL_ERROR'
    });
  }
});

// PUT /api/v3/users/profile - Atualizar perfil próprio
router.put('/profile/me', authMiddleware, moderateRateLimit, updateProfileValidators, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const { full_name, email, current_password, new_password } = req.body;
    const updateFields = [];
    const updateValues = [];
    const changes = {};

    // Buscar dados atuais do usuário
    const users = await query('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (users.length === 0) {
      return res.status(404).json({
        error: 'Usuário não encontrado',
        code: 'USER_NOT_FOUND'
      });
    }

    const currentUser = users[0];

    // Atualizar nome se fornecido
    if (full_name && full_name !== currentUser.full_name) {
      updateFields.push('full_name = ?');
      updateValues.push(full_name);
      changes.full_name = { old: currentUser.full_name, new: full_name };
    }

    // Atualizar email se fornecido
    if (email && email !== currentUser.email) {
      // Verificar se email já existe
      const existingEmail = await query('SELECT id FROM users WHERE email = ? AND id != ?', [email, req.user.id]);
      if (existingEmail.length > 0) {
        return res.status(400).json({
          error: 'Email já está em uso por outro usuário',
          code: 'EMAIL_ALREADY_EXISTS'
        });
      }

      updateFields.push('email = ?');
      updateValues.push(email);
      changes.email = { old: currentUser.email, new: email };
    }

    // Atualizar senha se fornecida
    if (new_password) {
      if (!current_password) {
        return res.status(400).json({
          error: 'Senha atual obrigatória para alterar senha',
          code: 'CURRENT_PASSWORD_REQUIRED'
        });
      }

      // Verificar senha atual
      const isCurrentPasswordValid = await bcrypt.compare(current_password, currentUser.password_hash);
      if (!isCurrentPasswordValid) {
        await auditLog(req, 'profile_update_wrong_password', 'users', {
          user_id: req.user.id
        });

        return res.status(400).json({
          error: 'Senha atual incorreta',
          code: 'INVALID_CURRENT_PASSWORD'
        });
      }

      const newPasswordHash = await bcrypt.hash(new_password, 12);
      updateFields.push('password_hash = ?');
      updateValues.push(newPasswordHash);
      changes.password = { changed: true };
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        error: 'Nenhuma alteração fornecida',
        code: 'NO_CHANGES'
      });
    }

    // Executar update
    updateFields.push('updated_at = NOW()');
    updateValues.push(req.user.id);

    await query(`
      UPDATE users SET ${updateFields.join(', ')} WHERE id = ?
    `, updateValues);

    await auditLog(req, 'profile_update', 'users', {
      user_id: req.user.id,
      changes: Object.keys(changes)
    });

    res.json({
      success: true,
      message: 'Perfil atualizado com sucesso!',
      changes: Object.keys(changes),
      updated_at: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro ao atualizar perfil:', error);
    await auditLog(req, 'profile_update_error', 'users', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao atualizar perfil',
      code: 'INTERNAL_ERROR'
    });
  }
});

module.exports = router;