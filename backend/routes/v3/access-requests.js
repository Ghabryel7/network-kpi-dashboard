/**
 * API v3 - Access Requests Management
 * Sistema robusto de solicitações de acesso para Surf Telecom Dashboard v3.0
 * 
 * Endpoints:
 * - GET /api/v3/access-requests - Listar solicitações (admin only)
 * - PUT /api/v3/access-requests/:id/approve - Aprovar solicitação (admin only)
 * - PUT /api/v3/access-requests/:id/reject - Rejeitar solicitação (admin only)
 * - GET /api/v3/access-requests/stats - Estatísticas (admin only)
 */

const express = require('express');
const router = express.Router();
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
  }
});

const moderateRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutos
  max: 20, // 20 tentativas por IP
  message: {
    error: 'Muitas tentativas. Tente novamente em 5 minutos.',
    code: 'RATE_LIMIT_EXCEEDED'
  }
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
const approveRejectValidators = [
  param('id').isInt({ min: 1 }).withMessage('ID da solicitação inválido'),
  body('role_name')
    .optional()
    .isIn(['assistente', 'analista', 'gerente'])
    .withMessage('Role deve ser: assistente, analista ou gerente'),
  body('notes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Notas muito longas (max 500 caracteres)')
];

// GET /api/v3/access-requests - Listar solicitações (admin only)
router.get('/', authMiddleware, requireAdmin, moderateRateLimit, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = (page - 1) * limit;
    const status = req.query.status || 'all';
    const search = req.query.search || '';

    // Construir query dinamicamente baseado nos filtros
    let querySQL = `
      SELECT
        ar.id,
        ar.username,
        ar.full_name,
        ar.email,
        ar.status,
        ar.requested_at,
        ar.reviewed_at,
        ar.reviewed_by,
        ar.notes,
        u.username as reviewed_by_username,
        u.full_name as reviewed_by_name,
        TIMESTAMPDIFF(HOUR, ar.requested_at, NOW()) as hours_pending
      FROM access_requests ar
      LEFT JOIN users u ON ar.reviewed_by = u.id
      WHERE 1=1
    `;

    let countSQL = `
      SELECT COUNT(*) as total
      FROM access_requests ar
      WHERE 1=1
    `;

    let queryParams = [];
    let countParams = [];

    // Filtrar por status
    if (status !== 'all') {
      querySQL += ' AND ar.status = ?';
      countSQL += ' AND ar.status = ?';
      queryParams.push(status);
      countParams.push(status);
    }

    // Filtrar por busca
    if (search) {
      const searchTerm = `%${search}%`;
      querySQL += ' AND (ar.username LIKE ? OR ar.full_name LIKE ? OR ar.email LIKE ?)';
      countSQL += ' AND (ar.username LIKE ? OR ar.full_name LIKE ? OR ar.email LIKE ?)';
      queryParams.push(searchTerm, searchTerm, searchTerm);
      countParams.push(searchTerm, searchTerm, searchTerm);
    }

    querySQL += `
      ORDER BY
        CASE ar.status
          WHEN 'pending' THEN 1
          WHEN 'approved' THEN 2
          WHEN 'rejected' THEN 3
        END,
        ar.requested_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `;

    // Query principal com dados enriquecidos
    const requests = await query(querySQL, queryParams);

    // Count total para paginação
    const totalResult = await query(countSQL, countParams);

    const total = totalResult[0].total;
    const totalPages = Math.ceil(total / limit);

    // Estatísticas rápidas
    const stats = await query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected,
        AVG(CASE WHEN status != 'pending' 
          THEN TIMESTAMPDIFF(HOUR, requested_at, reviewed_at) 
          ELSE NULL 
        END) as avg_review_hours
      FROM access_requests
    `);

    await auditLog(req, 'access_requests_list', 'access_requests', {
      status,
      search,
      page,
      total_found: requests.length
    });

    res.json({
      success: true,
      requests: requests.map(request => ({
        ...request,
        requested_at: new Date(request.requested_at).toISOString(),
        reviewed_at: request.reviewed_at ? new Date(request.reviewed_at).toISOString() : null,
        password_hash: undefined // Nunca retornar hash da senha
      })),
      pagination: {
        current_page: page,
        total_pages: totalPages,
        total_items: total,
        items_per_page: limit,
        has_next: page < totalPages,
        has_prev: page > 1
      },
      stats: {
        total: stats[0].total,
        pending: stats[0].pending,
        approved: stats[0].approved,
        rejected: stats[0].rejected,
        avg_review_hours: Math.round(stats[0].avg_review_hours || 0)
      }
    });

  } catch (error) {
    console.error('Erro ao listar solicitações:', error);
    await auditLog(req, 'access_requests_list_error', 'access_requests', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao listar solicitações',
      code: 'INTERNAL_ERROR'
    });
  }
});

// PUT /api/v3/access-requests/:id/approve - Aprovar solicitação (admin only)
router.put('/:id/approve', authMiddleware, requireAdmin, strictRateLimit, approveRejectValidators, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const requestId = parseInt(req.params.id);
    const { role_name = 'analista', notes = '' } = req.body;

    // Buscar solicitação
    const requests = await query(`
      SELECT * FROM access_requests WHERE id = ? AND status = 'pending'
    `, [requestId]);

    if (requests.length === 0) {
      return res.status(404).json({
        error: 'Solicitação não encontrada ou já processada',
        code: 'REQUEST_NOT_FOUND'
      });
    }

    const request = requests[0];

    // Verificar se username/email já existem na tabela users
    const existingUsers = await query(`
      SELECT id, username, email FROM users WHERE username = ? OR email = ?
    `, [request.username, request.email]);

    if (existingUsers.length > 0) {
      const conflicts = [];
      existingUsers.forEach(user => {
        if (user.username === request.username) conflicts.push('username');
        if (user.email === request.email) conflicts.push('email');
      });

      await auditLog(req, 'access_request_approve_conflict', 'access_requests', {
        request_id: requestId,
        username: request.username,
        email: request.email,
        conflicts
      });

      return res.status(400).json({
        error: 'Usuário já existe no sistema',
        code: 'USER_ALREADY_EXISTS',
        conflicts,
        existing_user: existingUsers[0].id
      });
    }

    // Buscar role_id (coluna 'name' na tabela roles)
    const roles = await query('SELECT id FROM roles WHERE name = ?', [role_name]);
    if (roles.length === 0) {
      return res.status(400).json({
        error: 'Role inválido',
        code: 'INVALID_ROLE'
      });
    }

    const roleId = roles[0].id;

    // Usar conexão direta para transação (prepared statements não suportam START TRANSACTION)
    const { mysqlPool: getMysqlPool } = require('../../config/database');
    const pool = getMysqlPool();
    const connection = await pool.getConnection();

    try {
      // Iniciar transação
      await connection.query('START TRANSACTION');

      // Criar usuário na tabela users
      const [userResult] = await connection.execute(`
        INSERT INTO users (username, full_name, email, password_hash, role_id, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'active', NOW())
      `, [request.username, request.full_name, request.email, request.password_hash, roleId]);

      const newUserId = userResult.insertId;

      // Atualizar status da solicitação
      await connection.execute(`
        UPDATE access_requests
        SET status = 'approved', reviewed_at = NOW(), reviewed_by = ?, notes = ?
        WHERE id = ?
      `, [req.user.id, notes, requestId]);

      // Confirmar transação
      await connection.query('COMMIT');

      // Liberar conexão
      connection.release();

      // Invalidar cache de usuários e access requests
      await unifiedCache.invalidate('dashboard:/users*');
      await unifiedCache.invalidate('dashboard:/access-requests*');

      await auditLog(req, 'access_request_approve', 'access_requests', {
        request_id: requestId,
        created_user_id: newUserId,
        username: request.username,
        email: request.email,
        role: role_name,
        notes
      });

      res.json({
        success: true,
        message: `Solicitação de ${request.username} aprovada com sucesso!`,
        approval: {
          request_id: requestId,
          created_user_id: newUserId,
          username: request.username,
          full_name: request.full_name,
          email: request.email,
          assigned_role: role_name,
          approved_by: req.user.username,
          approved_at: new Date().toISOString(),
          notes
        }
      });

    } catch (transactionError) {
      // Rollback em caso de erro
      await connection.query('ROLLBACK');
      connection.release();
      throw transactionError;
    }

  } catch (error) {
    console.error('Erro ao aprovar solicitação:', error);
    await auditLog(req, 'access_request_approve_error', 'access_requests', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao aprovar solicitação',
      code: 'INTERNAL_ERROR'
    });
  }
});

// PUT /api/v3/access-requests/:id/reject - Rejeitar solicitação (admin only)
router.put('/:id/reject', authMiddleware, requireAdmin, strictRateLimit, approveRejectValidators, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors.array()
      });
    }

    const requestId = parseInt(req.params.id);
    const { notes = '' } = req.body;

    // Buscar solicitação
    const requests = await query(`
      SELECT * FROM access_requests WHERE id = ? AND status = 'pending'
    `, [requestId]);

    if (requests.length === 0) {
      return res.status(404).json({
        error: 'Solicitação não encontrada ou já processada',
        code: 'REQUEST_NOT_FOUND'
      });
    }

    const request = requests[0];

    // Atualizar status da solicitação
    await query(`
      UPDATE access_requests
      SET status = 'rejected', reviewed_at = NOW(), reviewed_by = ?, notes = ?
      WHERE id = ?
    `, [req.user.id, notes, requestId]);

    // Invalidar cache de access requests
    await unifiedCache.invalidate('dashboard:/access-requests*');

    await auditLog(req, 'access_request_reject', 'access_requests', {
      request_id: requestId,
      username: request.username,
      email: request.email,
      notes
    });

    res.json({
      success: true,
      message: `Solicitação de ${request.username} rejeitada.`,
      rejection: {
        request_id: requestId,
        username: request.username,
        full_name: request.full_name,
        email: request.email,
        rejected_by: req.user.username,
        rejected_at: new Date().toISOString(),
        notes
      }
    });

  } catch (error) {
    console.error('Erro ao rejeitar solicitação:', error);
    await auditLog(req, 'access_request_reject_error', 'access_requests', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao rejeitar solicitação',
      code: 'INTERNAL_ERROR'
    });
  }
});

// GET /api/v3/access-requests/stats - Estatísticas detalhadas (admin only)
router.get('/stats', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const timeframe = req.query.timeframe || '30'; // dias
    
    // Estatísticas gerais
    const generalStats = await query(`
      SELECT 
        COUNT(*) as total_requests,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_requests,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_requests,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_requests,
        AVG(CASE WHEN status != 'pending' 
          THEN TIMESTAMPDIFF(HOUR, requested_at, reviewed_at) 
          ELSE NULL 
        END) as avg_review_hours,
        MIN(requested_at) as first_request,
        MAX(requested_at) as latest_request
      FROM access_requests
      WHERE requested_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
    `, [timeframe]);

    // Estatísticas por período
    const timeSeriesStats = await query(`
      SELECT 
        DATE(requested_at) as date,
        COUNT(*) as requests_count,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_count,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_count
      FROM access_requests
      WHERE requested_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
      GROUP BY DATE(requested_at)
      ORDER BY date DESC
      LIMIT 30
    `, [timeframe]);

    // Estatísticas por reviewer
    const reviewerStats = await query(`
      SELECT 
        u.username as reviewer,
        u.full_name as reviewer_name,
        COUNT(*) as reviews_count,
        SUM(CASE WHEN ar.status = 'approved' THEN 1 ELSE 0 END) as approved_count,
        SUM(CASE WHEN ar.status = 'rejected' THEN 1 ELSE 0 END) as rejected_count,
        AVG(TIMESTAMPDIFF(HOUR, ar.requested_at, ar.reviewed_at)) as avg_review_time_hours
      FROM access_requests ar
      JOIN users u ON ar.reviewed_by = u.id
      WHERE ar.reviewed_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
        AND ar.status IN ('approved', 'rejected')
      GROUP BY ar.reviewed_by, u.username, u.full_name
      ORDER BY reviews_count DESC
    `, [timeframe]);

    // Solicitações pendentes mais antigas
    const oldestPending = await query(`
      SELECT 
        id,
        username,
        full_name,
        email,
        requested_at,
        TIMESTAMPDIFF(HOUR, requested_at, NOW()) as hours_waiting
      FROM access_requests
      WHERE status = 'pending'
      ORDER BY requested_at ASC
      LIMIT 10
    `);

    await auditLog(req, 'access_requests_stats', 'access_requests', {
      timeframe: parseInt(timeframe)
    });

    res.json({
      success: true,
      stats: {
        timeframe_days: parseInt(timeframe),
        general: {
          ...generalStats[0],
          avg_review_hours: Math.round(generalStats[0].avg_review_hours || 0),
          approval_rate: generalStats[0].total_requests > 0 
            ? Math.round((generalStats[0].approved_requests / (generalStats[0].approved_requests + generalStats[0].rejected_requests)) * 100)
            : 0,
          first_request: generalStats[0].first_request ? new Date(generalStats[0].first_request).toISOString() : null,
          latest_request: generalStats[0].latest_request ? new Date(generalStats[0].latest_request).toISOString() : null
        },
        time_series: timeSeriesStats.map(stat => ({
          ...stat,
          date: new Date(stat.date).toISOString().split('T')[0]
        })),
        reviewers: reviewerStats.map(reviewer => ({
          ...reviewer,
          avg_review_time_hours: Math.round(reviewer.avg_review_time_hours || 0),
          approval_rate: reviewer.reviews_count > 0 
            ? Math.round((reviewer.approved_count / reviewer.reviews_count) * 100)
            : 0
        })),
        oldest_pending: oldestPending.map(request => ({
          ...request,
          requested_at: new Date(request.requested_at).toISOString(),
          days_waiting: Math.floor(request.hours_waiting / 24),
          hours_waiting: request.hours_waiting % 24
        }))
      },
      generated_at: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro ao obter estatísticas:', error);
    await auditLog(req, 'access_requests_stats_error', 'access_requests', { error: error.message });
    res.status(500).json({
      error: 'Erro interno ao obter estatísticas',
      code: 'INTERNAL_ERROR'
    });
  }
});

module.exports = router;