const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../config/database');
const RBACModels = require('../models/rbac');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ 
        error: 'Username e password são obrigatórios' 
      });
    }

    // SECURITY: Hardcoded credentials removed for security compliance
    // All authentication now goes through secure database validation

    // Buscar usuário no RDS com role da tabela roles
    const users = await query(`
      SELECT u.*, r.name as role_name
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.username = ? AND u.status = 'active'
      LIMIT 1
    `, [username]);

    if (users.length === 0) {
      return res.status(401).json({
        error: 'Credenciais inválidas'
      });
    }

    const user = users[0];

    // Verificar senha
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({
        error: 'Credenciais inválidas'
      });
    }

    // Usar role da tabela roles ou padrão admin
    const userRole = user.role_name || 'admin';
    
    // Buscar permissões do usuário via RBAC (simplificado)
    let userPermissions = ['view_dashboard', 'view_metrics', 'admin']; // Permissões padrão
    try {
      if (RBACModels.getUserAllPermissions) {
        const permissions = await RBACModels.getUserAllPermissions(user.id);
        userPermissions = permissions.map(p => p.permission_name);
      }
    } catch (permError) {
      console.warn('Erro ao buscar permissões do usuário:', permError.message);
      // Usar permissões padrão se houver erro
    }

    // Atualizar last_login
    try {
      await query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);
    } catch (updateError) {
      console.warn('Erro ao atualizar last_login:', updateError.message);
    }

    // Gerar JWT token com informações simplificadas
    const token = jwt.sign(
      { 
        userId: user.id,
        username: user.username,
        role: userRole,
        roleId: user.role_id || 1,
        hierarchyLevel: user.hierarchy_level || 1,
        permissions: userPermissions
      },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    // Log do login (simplificado)
    try {
      if (RBACModels.logRBACAction) {
        await RBACModels.logRBACAction(
          user.id,
          'login_success',
          'auth',
          user.username,
          { role: userRole },
          req.ip,
          req.get('User-Agent')
        );
      }
    } catch (logError) {
      console.warn('Erro ao registrar log de login:', logError.message);
      // Não bloquear o login por erro de log
    }

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        role: userRole,
        roleId: user.role_id || 1,
        roleDisplayName: 'Administrador',
        hierarchyLevel: user.hierarchy_level || 1,
        full_name: user.full_name || user.username,
        email: user.email || `${user.username}@surf.com.br`,
        permissions: userPermissions
      }
    });

  } catch (error) {
    console.error('Erro no login:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  try {
    // Extract token from Authorization header (security best practice)
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token não fornecido' });
    }

    const token = authHeader.substring(7);

    // Verify token is valid but allow expired tokens for refresh
    let decoded;
    try {
      decoded = jwt.verify(
        token, 
        process.env.JWT_SECRET
      );
    } catch (error) {
      // Only allow refresh for recently expired tokens (within last 24 hours)
      if (error.name === 'TokenExpiredError') {
        decoded = jwt.verify(
          token, 
          process.env.JWT_SECRET,
          { ignoreExpiration: true }
        );
        
        // Check if token expired more than 24 hours ago
        const now = Math.floor(Date.now() / 1000);
        const expiredHoursAgo = (now - decoded.exp) / 3600;
        
        if (expiredHoursAgo > 24) {
          return res.status(401).json({ 
            error: 'Token expirado há muito tempo. Faça login novamente.' 
          });
        }
      } else {
        throw error;
      }
    }

    // Verify user still exists and is active
    const users = await query(
      "SELECT * FROM users WHERE id = ? AND status = 'active'",
      [decoded.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Usuário não encontrado ou inativo' });
    }

    const user = users[0];

    // Fetch updated permissions (with fallback for missing tables)
    let permissions = [];
    try {
      permissions = await query(`
        SELECT p.permission_name 
        FROM user_permissions up 
        JOIN permissions p ON up.permission_id = p.id 
        WHERE up.user_id = ?
      `, [user.id]);
    } catch (e) {
      // Permission tables may not exist yet - continue with empty permissions
      permissions = [];
    }

    // Generate new token with extended expiry
    const newToken = jwt.sign(
      { 
        userId: user.id,
        username: user.username,
        role: user.role,
        permissions: permissions.map(p => p.permission_name)
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' } // Extended expiry for refreshed token
    );

    // Return token in format expected by frontend
    res.json({
      success: true,
      access_token: newToken, // Frontend expects 'access_token' field
      token: newToken, // Backward compatibility
      expiresIn: '24h',
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        permissions: permissions.map(p => p.permission_name)
      }
    });

  } catch (error) {
    console.error('Erro no refresh token:', error);
    
    // Provide specific error messages for different failure types
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ 
        error: 'Token inválido ou malformado' 
      });
    }
    
    return res.status(401).json({ 
      error: 'Falha na renovação do token. Faça login novamente.' 
    });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  // Em um sistema mais avançado, invalidaríamos o token no servidor
  res.json({ 
    success: true, 
    message: 'Logout realizado com sucesso' 
  });
});

// POST /api/auth/request-access
router.post('/request-access', async (req, res) => {
  try {
    const { username, password, email, fullName } = req.body;

    // Validações
    if (!username || !password || !email || !fullName) {
      return res.status(400).json({ 
        error: 'Todos os campos são obrigatórios' 
      });
    }

    // Validar email corporativo
    if (!email.endsWith('@surf.com.br')) {
      return res.status(400).json({ 
        error: 'Email deve ser do domínio @surf.com.br' 
      });
    }

    // Validar se username já existe
    const existingUsers = await query(
      'SELECT id FROM users WHERE username = ? OR email = ?',
      [username, email]
    );

    if (existingUsers.length > 0) {
      return res.status(400).json({ 
        error: 'Usuário ou email já cadastrado' 
      });
    }

    // Criar tabela de solicitações se não existir
    await query(`
      CREATE TABLE IF NOT EXISTS access_requests (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) NOT NULL,
        password_hash TEXT NOT NULL,
        status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
        requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TIMESTAMP NULL,
        reviewed_by INT NULL,
        notes TEXT NULL,
        UNIQUE KEY unique_username (username),
        UNIQUE KEY unique_email (email),
        INDEX idx_status (status),
        INDEX idx_requested_at (requested_at)
      )
    `);

    // Hash da senha
    const passwordHash = await bcrypt.hash(password, 10);

    // Inserir solicitação
    await query(`
      INSERT INTO access_requests (username, full_name, email, password_hash)
      VALUES (?, ?, ?, ?)
    `, [username, fullName, email, passwordHash]);

    res.json({
      success: true,
      message: 'Solicitação de acesso enviada com sucesso! Os administradores receberão sua solicitação e entrarão em contato em até 24 horas.'
    });

  } catch (error) {
    console.error('Erro na solicitação de acesso:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// GET /api/auth/me
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token não fornecido' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(
      token, 
      process.env.JWT_SECRET || 'surf_telecom_production_secret_2025_super_secure_key'
    );

    // Buscar dados atualizados do usuário
    const users = await query(
      "SELECT * FROM users WHERE id = ? AND status = 'active'",
      [decoded.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Usuário não encontrado' });
    }

    const user = users[0];

    // Buscar permissões (simplificado - sem join por enquanto)
    let permissions = [];
    try {
      permissions = await query(`
        SELECT p.permission_name 
        FROM user_permissions up 
        JOIN permissions p ON up.permission_id = p.id 
        WHERE up.user_id = ?
      `, [user.id]);
    } catch (e) {
      // Tabela de permissões pode não existir ainda
      permissions = [];
    }

    res.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        permissions: permissions.map(p => p.permission_name),
        last_login: user.last_login
      }
    });

  } catch (error) {
    console.error('Erro ao buscar usuário:', error);
    res.status(401).json({ error: 'Token inválido' });
  }
});

// GET /api/auth/access-requests - Listar solicitações pendentes
router.get('/access-requests', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token não fornecido' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(
      token, 
      process.env.JWT_SECRET || 'surf_telecom_production_secret_2025_super_secure_key'
    );

    // Verificar se o usuário é admin
    const users = await query(`
      SELECT u.*, r.name as role_name
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ? AND u.status = 'active'
    `, [decoded.userId]);

    if (users.length === 0 || users[0].role_name !== 'admin') {
      return res.status(403).json({ error: 'Acesso negado. Apenas administradores podem ver solicitações.' });
    }

    // Buscar solicitações pendentes
    const requests = await query(`
      SELECT id, username, full_name, email, status, requested_at, reviewed_at, reviewed_by, notes
      FROM access_requests
      ORDER BY requested_at DESC
    `);

    res.json({
      success: true,
      requests
    });

  } catch (error) {
    console.error('Erro ao buscar solicitações:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// POST /api/auth/access-requests/:id/approve - Aprovar solicitação
router.post('/access-requests/:id/approve', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token não fornecido' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(
      token, 
      process.env.JWT_SECRET || 'surf_telecom_production_secret_2025_super_secure_key'
    );

    // Verificar se o usuário é admin
    const users = await query(`
      SELECT u.*, r.name as role_name
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ? AND u.status = 'active'
    `, [decoded.userId]);

    if (users.length === 0 || users[0].role_name !== 'admin') {
      return res.status(403).json({ error: 'Acesso negado. Apenas administradores podem aprovar solicitações.' });
    }

    const requestId = req.params.id;
    const { role = 'user', notes = '' } = req.body;

    // Buscar solicitação
    const requests = await query(
      'SELECT * FROM access_requests WHERE id = ? AND status = ?',
      [requestId, 'pending']
    );

    if (requests.length === 0) {
      return res.status(404).json({ error: 'Solicitação não encontrada ou já processada' });
    }

    const request = requests[0];

    // Criar usuário na tabela users
    await query(`
      INSERT INTO users (username, full_name, email, password_hash, role, active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, NOW())
    `, [request.username, request.full_name, request.email, request.password_hash, role]);

    // Atualizar status da solicitação
    await query(`
      UPDATE access_requests
      SET status = 'approved', reviewed_at = NOW(), reviewed_by = ?, notes = ?
      WHERE id = ?
    `, [decoded.userId, notes, requestId]);

    res.json({
      success: true,
      message: `Solicitação de ${request.username} aprovada com sucesso!`
    });

  } catch (error) {
    console.error('Erro ao aprovar solicitação:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

// POST /api/auth/access-requests/:id/reject - Rejeitar solicitação
router.post('/access-requests/:id/reject', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token não fornecido' });
    }

    const token = authHeader.substring(7);
    const decoded = jwt.verify(
      token, 
      process.env.JWT_SECRET || 'surf_telecom_production_secret_2025_super_secure_key'
    );

    // Verificar se o usuário é admin
    const users = await query(`
      SELECT u.*, r.name as role_name
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ? AND u.status = 'active'
    `, [decoded.userId]);

    if (users.length === 0 || users[0].role_name !== 'admin') {
      return res.status(403).json({ error: 'Acesso negado. Apenas administradores podem rejeitar solicitações.' });
    }

    const requestId = req.params.id;
    const { notes = '' } = req.body;

    // Buscar solicitação
    const requests = await query(
      'SELECT * FROM access_requests WHERE id = ? AND status = ?',
      [requestId, 'pending']
    );

    if (requests.length === 0) {
      return res.status(404).json({ error: 'Solicitação não encontrada ou já processada' });
    }

    const request = requests[0];

    // Atualizar status da solicitação
    await query(`
      UPDATE access_requests
      SET status = 'rejected', reviewed_at = NOW(), reviewed_by = ?, notes = ?
      WHERE id = ?
    `, [decoded.userId, notes, requestId]);

    res.json({
      success: true,
      message: `Solicitação de ${request.username} rejeitada.`
    });

  } catch (error) {
    console.error('Erro ao rejeitar solicitação:', error);
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
});

module.exports = router;