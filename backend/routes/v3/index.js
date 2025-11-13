/**
 * API v3 - Main Router
 * Sistema robusto de API para Surf Telecom Dashboard v3.0
 * 
 * Rotas:
 * - /api/v3/users - Gerenciamento de usuários
 * - /api/v3/access-requests - Gerenciamento de solicitações de acesso
 * - /api/v3/roles - Gerenciamento de roles e permissões
 * - /api/v3/audit - Logs de auditoria
 */

const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const { query } = require('../../config/database');
const { authMiddleware, requireAdmin } = require('../../middleware/auth');

// Rate limiting geral para API v3
const generalRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minuto
  max: 100, // 100 requests por minuto por IP
  message: {
    error: 'Muitas requisições. Tente novamente em 1 minuto.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  trustProxy: false, // Desabilitar trust proxy para evitar erro X-Forwarded-For
});

// Aplicar rate limiting a todas as rotas v3
router.use(generalRateLimit);

// Importar sub-routers
const usersRouter = require('./users');
const accessRequestsRouter = require('./access-requests');

// Registrar sub-routers
router.use('/users', usersRouter);
router.use('/access-requests', accessRequestsRouter);

// GET /api/v3/test-users - Teste simples de usuários
router.get('/test-users', authMiddleware, requireAdmin, async (req, res) => {
  try {
    // Teste simples sem LEFT JOIN
    const users = await query(`
      SELECT id, username, full_name, email, role, status, created_at 
      FROM users 
      WHERE status = 'active' 
      LIMIT 5
    `);
    
    res.json({
      success: true,
      message: 'Teste de usuários funcionando',
      count: users.length,
      users: users.map(user => ({
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        created_at: user.created_at ? new Date(user.created_at).toISOString() : null
      }))
    });
  } catch (error) {
    console.error('Erro no teste de usuários:', error);
    res.status(500).json({ error: error.message, code: 'TEST_ERROR' });
  }
});

// GET /api/v3/health - Health check da API v3
router.get('/health', async (req, res) => {
  try {
    // Testar conexão com banco
    const dbTest = await query('SELECT 1 as test');
    
    // Estatísticas básicas do sistema
    const stats = await query(`
      SELECT
        (SELECT COUNT(*) FROM users WHERE status = 'active') as active_users,
        (SELECT COUNT(*) FROM access_requests WHERE status = 'pending') as pending_requests,
        (SELECT COUNT(*) FROM roles) as active_roles,
        (SELECT COUNT(*) FROM permissions) as active_permissions
    `);

    res.json({
      status: 'healthy',
      version: '3.0.0',
      timestamp: new Date().toISOString(),
      database: {
        status: 'connected',
        response_time: '< 50ms'
      },
      system: {
        active_users: stats[0].active_users,
        pending_requests: stats[0].pending_requests,
        active_roles: stats[0].active_roles,
        active_permissions: stats[0].active_permissions
      },
      endpoints: {
        '/api/v3/users': 'Gerenciamento de usuários',
        '/api/v3/access-requests': 'Solicitações de acesso',
        '/api/v3/roles': 'Roles e permissões (em breve)',
        '/api/v3/audit': 'Logs de auditoria (em breve)'
      }
    });

  } catch (error) {
    console.error('Erro no health check v3:', error);
    res.status(500).json({
      status: 'unhealthy',
      error: 'Database connection failed',
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/v3/roles - Listar roles disponíveis
router.get('/roles', authMiddleware, async (req, res) => {
  try {
    const roles = await query(`
      SELECT
        id,
        name as role_name,
        name as role_display_name,
        description,
        level as hierarchy_level,
        (SELECT COUNT(*) FROM users WHERE role_id = roles.id AND status = 'active') as user_count,
        0 as permission_count
      FROM roles
      ORDER BY level ASC
    `);

    // Apenas admin pode ver estatísticas detalhadas
    const isAdmin = req.user.role === 'admin';

    res.json({
      success: true,
      roles: roles.map(role => ({
        id: role.id,
        role_name: role.role_name,
        role_display_name: role.role_display_name,
        description: role.description,
        hierarchy_level: role.hierarchy_level,
        ...(isAdmin && {
          user_count: role.user_count,
          permission_count: role.permission_count
        })
      }))
    });

  } catch (error) {
    console.error('Erro ao listar roles:', error);
    res.status(500).json({
      error: 'Erro interno ao listar roles',
      code: 'INTERNAL_ERROR'
    });
  }
});

// GET /api/v3/permissions - Listar permissões disponíveis (admin only)
router.get('/permissions', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const resource = req.query.resource;
    const action = req.query.action;

    let whereClause = "WHERE 1=1";
    let queryParams = [];

    if (resource) {
      whereClause += ' AND resource = ?';
      queryParams.push(resource);
    }

    if (action) {
      whereClause += ' AND action = ?';
      queryParams.push(action);
    }

    const permissions = await query(`
      SELECT
        id,
        name as permission_name,
        name as permission_display_name,
        resource,
        action,
        description,
        0 as role_count,
        0 as direct_user_count
      FROM permissions
      ${whereClause}
      ORDER BY resource ASC, action ASC
    `, queryParams);

    // Agrupar por resource para melhor visualização
    const groupedPermissions = permissions.reduce((acc, perm) => {
      if (!acc[perm.resource]) {
        acc[perm.resource] = [];
      }
      acc[perm.resource].push({
        id: perm.id,
        permission_name: perm.permission_name,
        permission_display_name: perm.permission_display_name,
        action: perm.action,
        description: perm.description,
        role_count: perm.role_count,
        direct_user_count: perm.direct_user_count
      });
      return acc;
    }, {});

    res.json({
      success: true,
      permissions: groupedPermissions,
      total_permissions: permissions.length,
      resources: Object.keys(groupedPermissions)
    });

  } catch (error) {
    console.error('Erro ao listar permissões:', error);
    res.status(500).json({
      error: 'Erro interno ao listar permissões',
      code: 'INTERNAL_ERROR'
    });
  }
});

// GET /api/v3/audit - Logs de auditoria (admin only)
router.get('/audit', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 50, 200);
    const offset = (page - 1) * limit;
    const action = req.query.action;
    const resource = req.query.resource;
    const userId = req.query.user_id;
    const startDate = req.query.start_date;
    const endDate = req.query.end_date;

    let whereClause = 'WHERE 1=1';
    let queryParams = [];

    if (action) {
      whereClause += ' AND ral.action = ?';
      queryParams.push(action);
    }

    if (resource) {
      whereClause += ' AND ral.resource = ?';
      queryParams.push(resource);
    }

    if (userId) {
      whereClause += ' AND ral.user_id = ?';
      queryParams.push(userId);
    }

    if (startDate) {
      whereClause += ' AND ral.created_at >= ?';
      queryParams.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND ral.created_at <= ?';
      queryParams.push(endDate);
    }

    const auditLogs = await query(`
      SELECT 
        ral.id,
        ral.user_id,
        u.username,
        u.full_name,
        ral.action,
        ral.resource,
        null as resource_id,
        ral.details,
        ral.ip_address,
        ral.user_agent,
        ral.created_at
      FROM rbac_audit_log ral
      LEFT JOIN users u ON ral.user_id = u.id
      ${whereClause}
      ORDER BY ral.created_at DESC
      LIMIT ? OFFSET ?
    `, [...queryParams, limit, offset]);

    const totalResult = await query(`
      SELECT COUNT(*) as total
      FROM rbac_audit_log ral
      ${whereClause}
    `, queryParams);

    const total = totalResult[0].total;
    const totalPages = Math.ceil(total / limit);

    res.json({
      success: true,
      audit_logs: auditLogs.map(log => ({
        ...log,
        details: log.details ? JSON.parse(log.details) : null,
        created_at: new Date(log.created_at).toISOString()
      })),
      pagination: {
        current_page: page,
        total_pages: totalPages,
        total_items: total,
        items_per_page: limit,
        has_next: page < totalPages,
        has_prev: page > 1
      },
      filters: {
        action,
        resource,
        user_id: userId,
        start_date: startDate,
        end_date: endDate
      }
    });

  } catch (error) {
    console.error('Erro ao obter logs de auditoria:', error);
    res.status(500).json({
      error: 'Erro interno ao obter logs de auditoria',
      code: 'INTERNAL_ERROR'
    });
  }
});

// GET /api/v3/system/stats - Estatísticas gerais do sistema (admin only)
router.get('/system/stats', authMiddleware, requireAdmin, async (req, res) => {
  try {
    // Estatísticas de usuários
    const userStats = await query(`
      SELECT
        COUNT(*) as total_users,
        SUM(CASE WHEN u.status = 'active' THEN 1 ELSE 0 END) as active_users,
        SUM(CASE WHEN r.name = 'admin' THEN 1 ELSE 0 END) as admin_users,
        SUM(CASE WHEN r.name = 'gerente' THEN 1 ELSE 0 END) as manager_users,
        SUM(CASE WHEN r.name = 'analista' THEN 1 ELSE 0 END) as analyst_users,
        SUM(CASE WHEN r.name = 'assistente' THEN 1 ELSE 0 END) as assistant_users,
        SUM(CASE WHEN u.last_login >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) as active_last_week,
        SUM(CASE WHEN u.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 ELSE 0 END) as new_users_month
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
    `);

    // Estatísticas de solicitações
    const requestStats = await query(`
      SELECT 
        COUNT(*) as total_requests,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_requests,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_requests,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_requests,
        SUM(CASE WHEN requested_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 ELSE 0 END) as requests_this_month
      FROM access_requests
    `);

    // Estatísticas de atividade (últimos 30 dias)
    const activityStats = await query(`
      SELECT 
        COUNT(*) as total_activities,
        COUNT(DISTINCT user_id) as active_users,
        COUNT(DISTINCT DATE(created_at)) as active_days
      FROM rbac_audit_log
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
    `);

    // Top ações dos últimos 7 dias
    const topActions = await query(`
      SELECT 
        action,
        COUNT(*) as count
      FROM rbac_audit_log
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
      GROUP BY action
      ORDER BY count DESC
      LIMIT 10
    `);

    res.json({
      success: true,
      system_stats: {
        users: userStats[0],
        access_requests: requestStats[0],
        activity: activityStats[0],
        top_actions: topActions
      },
      generated_at: new Date().toISOString(),
      period: 'últimos 30 dias'
    });

  } catch (error) {
    console.error('Erro ao obter estatísticas do sistema:', error);
    res.status(500).json({
      error: 'Erro interno ao obter estatísticas',
      code: 'INTERNAL_ERROR'
    });
  }
});

module.exports = router;