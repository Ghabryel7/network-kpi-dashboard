import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './ProtectedRoute.css';

/**
 * Componente de proteção de rotas baseado em RBAC
 * Verifica permissões específicas ou roles antes de permitir acesso
 */
const RBACProtectedRoute = ({ 
  children, 
  permission, 
  permissions = [], 
  role, 
  roles = [], 
  requireAll = false,
  fallback = null,
  redirectTo = '/login' 
}) => {
  const { 
    loading, 
    isAuthenticated, 
    hasPermission, 
    hasAnyPermission, 
    hasRole, 
    user 
  } = useAuth();

  // Mostrar loading enquanto autentica
  if (loading) {
    return (
      <div className="protected-route-loading">
        <div className="spinner"></div>
        <p>Verificando autenticação...</p>
      </div>
    );
  }

  // Se não está autenticado, redirecionar para login
  if (!isAuthenticated()) {
    return <Navigate to={redirectTo} replace />;
  }

  // Verificação de permissões
  const checkPermissions = () => {
    // Se uma permissão específica foi fornecida
    if (permission) {
      return hasPermission(permission);
    }

    // Se múltiplas permissões foram fornecidas
    if (permissions.length > 0) {
      if (requireAll) {
        // Requer TODAS as permissões
        return permissions.every(perm => hasPermission(perm));
      } else {
        // Requer QUALQUER uma das permissões
        return hasAnyPermission(permissions);
      }
    }

    // Se um role específico foi fornecido
    if (role) {
      return hasRole(role);
    }

    // Se múltiplos roles foram fornecidos
    if (roles.length > 0) {
      if (requireAll) {
        // Requer TODOS os roles (raramente usado)
        return roles.every(r => hasRole(r));
      } else {
        // Requer QUALQUER um dos roles
        return roles.some(r => hasRole(r));
      }
    }

    // Se nenhuma verificação específica foi fornecida, apenas verificar autenticação
    return true;
  };

  const hasAccess = checkPermissions();

  // Se não tem acesso, mostrar fallback ou redirecionar
  if (!hasAccess) {
    if (fallback) {
      return fallback;
    }

    return (
      <div className="protected-route-access-denied">
        <div className="access-denied-container">
          <div className="access-denied-icon">🔒</div>
          <h2>Acesso Negado</h2>
          <p>Você não tem permissão para acessar esta página.</p>
          
          <div className="access-denied-details">
            <p><strong>Usuário:</strong> {user?.username}</p>
            <p><strong>Role:</strong> {user?.role}</p>
            
            {permission && (
              <p><strong>Permissão necessária:</strong> {permission}</p>
            )}
            
            {permissions.length > 0 && (
              <div>
                <p><strong>Permissões necessárias:</strong></p>
                <ul>
                  {permissions.map(perm => (
                    <li key={perm}>{perm}</li>
                  ))}
                </ul>
              </div>
            )}
            
            {role && (
              <p><strong>Role necessário:</strong> {role}</p>
            )}
            
            {roles.length > 0 && (
              <div>
                <p><strong>Roles necessários:</strong></p>
                <ul>
                  {roles.map(r => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="access-denied-actions">
            <button 
              onClick={() => window.history.back()}
              className="btn btn-secondary"
            >
              Voltar
            </button>
            <button 
              onClick={() => window.location.href = '/'}
              className="btn btn-primary"
            >
              Ir para Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Se tem acesso, renderizar o componente
  return children;
};

// Componentes de conveniência para casos comuns
export const AdminOnly = ({ children, fallback, redirectTo }) => (
  <RBACProtectedRoute role="admin" fallback={fallback} redirectTo={redirectTo}>
    {children}
  </RBACProtectedRoute>
);

export const GestaoOnly = ({ children, fallback, redirectTo }) => (
  <RBACProtectedRoute roles={['admin', 'gestao']} fallback={fallback} redirectTo={redirectTo}>
    {children}
  </RBACProtectedRoute>
);

export const AnalistaOnly = ({ children, fallback, redirectTo }) => (
  <RBACProtectedRoute roles={['admin', 'gestao', 'analista']} fallback={fallback} redirectTo={redirectTo}>
    {children}
  </RBACProtectedRoute>
);

export const RequirePermission = ({ permission, children, fallback, redirectTo }) => (
  <RBACProtectedRoute permission={permission} fallback={fallback} redirectTo={redirectTo}>
    {children}
  </RBACProtectedRoute>
);

export const RequireAnyPermission = ({ permissions, children, fallback, redirectTo }) => (
  <RBACProtectedRoute permissions={permissions} fallback={fallback} redirectTo={redirectTo}>
    {children}
  </RBACProtectedRoute>
);

export const RequireAllPermissions = ({ permissions, children, fallback, redirectTo }) => (
  <RBACProtectedRoute permissions={permissions} requireAll={true} fallback={fallback} redirectTo={redirectTo}>
    {children}
  </RBACProtectedRoute>
);

export default RBACProtectedRoute;