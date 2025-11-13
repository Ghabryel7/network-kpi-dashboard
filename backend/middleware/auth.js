const jwt = require('jsonwebtoken');
const RBACModels = require('../models/rbac');

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ 
        error: 'Token de acesso não fornecido',
        code: 'MISSING_TOKEN',
        details: 'Authorization header deve conter Bearer token'
      });
    }

    const token = authHeader.substring(7); // Remove 'Bearer '

    if (!token || token.trim() === '') {
      return res.status(401).json({ 
        error: 'Token inválido',
        code: 'EMPTY_TOKEN',
        details: 'Token não pode estar vazio'
      });
    }

    const decoded = jwt.verify(
      token, 
      process.env.JWT_SECRET
    );

    // Buscar permissões atualizadas do usuário
    let userPermissions = [];
    try {
      const permissions = await RBACModels.getUserAllPermissions(decoded.userId);
      userPermissions = permissions.map(p => p.permission_name);
    } catch (dbError) {
      console.warn('Erro ao buscar permissões do usuário:', dbError.message);
      // Usar permissões do token como fallback
      userPermissions = decoded.permissions || [];
    }

    // Validar dados essenciais do token
    if (!decoded.userId || !decoded.username || !decoded.role) {
      return res.status(401).json({ 
        error: 'Token inválido',
        code: 'INVALID_TOKEN_DATA',
        details: 'Token não contém dados essenciais do usuário'
      });
    }

    // Log de autenticação bem-sucedida (apenas em desenvolvimento)
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[AUTH] User ${decoded.username} authenticated successfully for ${req.method} ${req.path}`);
    }

    // Adicionar informações do usuário ao request
    req.user = {
      userId: decoded.userId, // Manter consistência com JWT
      id: decoded.userId,
      username: decoded.username,
      role: decoded.role,
      permissions: userPermissions,
      // Adicionar informações RBAC
      roleId: decoded.roleId,
      hierarchyLevel: decoded.hierarchyLevel
    };

    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        error: 'Token expirado',
        code: 'TOKEN_EXPIRED',
        expired: true,
        details: `Token expirou em: ${new Date(error.expiredAt * 1000).toISOString()}`
      });
    }
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ 
        error: 'Token inválido',
        code: 'INVALID_TOKEN',
        details: error.message
      });
    }

    if (error.name === 'NotBeforeError') {
      return res.status(401).json({ 
        error: 'Token não é válido ainda',
        code: 'TOKEN_NOT_ACTIVE',
        details: error.message
      });
    }

    console.error('Erro na autenticação:', {
      name: error.name,
      message: error.message,
      stack: error.stack,
      headers: req.headers.authorization ? 'Present' : 'Missing'
    });
    
    return res.status(500).json({ 
      error: 'Erro interno do servidor',
      code: 'INTERNAL_ERROR'
    });
  }
};

// Middleware para verificar permissões específicas (usando RBAC)
const requirePermission = (permission) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        error: 'Usuário não autenticado' 
      });
    }

    if (req.user.role === 'admin') {
      // Admin tem todas as permissões
      return next();
    }

    try {
      // Verificar permissão no banco de dados (mais preciso)
      const hasPermission = await RBACModels.userHasPermission(req.user.id, permission);
      
      if (!hasPermission) {
        // Log da tentativa de acesso negado
        await RBACModels.logRBACAction(
          req.user.id,
          'permission_denied',
          'endpoint',
          req.path,
          { required_permission: permission },
          req.ip,
          req.get('User-Agent')
        );

        return res.status(403).json({ 
          error: 'Permissão insuficiente',
          required: permission,
          current_role: req.user.role
        });
      }

      next();
    } catch (error) {
      console.error('Erro ao verificar permissão:', error);
      
      // Fallback: verificar nas permissões do token
      if (req.user.permissions.includes(permission)) {
        return next();
      }

      return res.status(500).json({ 
        error: 'Erro interno na verificação de permissão' 
      });
    }
  };
};

// Middleware para verificar role mínimo
const requireRole = (minRole) => {
  const roleHierarchy = {
    'user': 1,
    'operator': 2,
    'manager': 3,
    'admin': 4
  };

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        error: 'Usuário não autenticado' 
      });
    }

    const userLevel = roleHierarchy[req.user.role] || 0;
    const requiredLevel = roleHierarchy[minRole] || 0;

    if (userLevel < requiredLevel) {
      return res.status(403).json({ 
        error: 'Nível de acesso insuficiente',
        required: minRole,
        current: req.user.role
      });
    }

    next();
  };
};

// Middleware para autenticação Lambda via API Key
const lambdaAuthMiddleware = (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];
    const expectedKey = process.env.LAMBDA_API_KEY || 'surf_lambda_2025_secure_key';

    if (!apiKey) {
      return res.status(401).json({ 
        error: 'API key não fornecida',
        header: 'x-api-key'
      });
    }

    if (apiKey !== expectedKey) {
      return res.status(401).json({ 
        error: 'API key inválida' 
      });
    }

    // Log da requisição Lambda para auditoria
    console.log(`[Lambda] Request from IP: ${req.ip} - ${new Date().toISOString()}`);
    
    next();
  } catch (error) {
    console.error('Erro na autenticação Lambda:', error);
    return res.status(500).json({ 
      error: 'Erro interno do servidor' 
    });
  }
};

// Middleware para exigir admin
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ 
      error: 'Usuário não autenticado' 
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({ 
      error: 'Acesso restrito a administradores',
      current_role: req.user.role
    });
  }

  next();
};

// Importar RBACService para usar os middlewares mais avançados
const RBACService = require('../services/rbac-service');

module.exports = {
  authMiddleware,
  authenticateToken: authMiddleware, // Alias
  requirePermission,
  requireRole,
  requireAdmin,
  lambdaAuthMiddleware,
  
  // Novos middlewares RBAC
  requireRBACPermission: RBACService.requirePermission,
  requireAnyPermission: RBACService.requireAnyPermission,
  
  // Middleware para verificar se é admin usando RBAC
  requireRBACAdmin: async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        error: 'Usuário não autenticado' 
      });
    }

    try {
      const isAdmin = await RBACModels.isUserAdmin(req.user.id);
      
      if (!isAdmin) {
        return res.status(403).json({ 
          error: 'Acesso restrito a administradores',
          current_role: req.user.role
        });
      }

      next();
    } catch (error) {
      console.error('Erro ao verificar admin:', error);
      
      // Fallback para verificação por role
      if (req.user.role === 'admin') {
        return next();
      }

      return res.status(500).json({ 
        error: 'Erro interno na verificação de administrador' 
      });
    }
  }
};