import { Navigate } from 'react-router-dom';
import { usePermissions } from '../contexts/PermissionsContext';
import { HiLockClosed, HiExclamation } from 'react-icons/hi';
import './ProtectedRoute.css';

const ProtectedRoute = ({ 
  children, 
  requiredPermission, 
  requiredRoute, 
  requiredUIPermission,
  fallbackPath = "/",
  showAccessDenied = true 
}) => {
  const { 
    hasPermission, 
    canAccessRoute, 
    hasUIPermission, 
    loading, 
    getRoleInfo 
  } = usePermissions();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Verificando permissões...</p>
      </div>
    );
  }

  let hasAccess = true;

  // Verificar permissão específica
  if (requiredPermission && !hasPermission(requiredPermission)) {
    hasAccess = false;
  }

  // Verificar acesso a rota
  if (requiredRoute && !canAccessRoute(requiredRoute)) {
    hasAccess = false;
  }

  // Verificar permissão de UI
  if (requiredUIPermission && !hasUIPermission(requiredUIPermission)) {
    hasAccess = false;
  }

  if (!hasAccess) {
    if (showAccessDenied) {
      return <AccessDenied roleInfo={getRoleInfo()} />;
    } else {
      return <Navigate to={fallbackPath} replace />;
    }
  }

  return children;
};

const AccessDenied = ({ roleInfo }) => {
  return (
    <div className="access-denied-container">
      <div className="access-denied-card">
        <div className="access-denied-icon">
          <HiLockClosed />
        </div>
        <h1>Acesso Negado</h1>
        <p>Você não tem permissão para acessar esta página.</p>
        
        <div className="user-role-info">
          <div className="role-badge">
            <HiExclamation />
            <span>Seu cargo atual: {roleInfo.label}</span>
          </div>
          <p className="role-description">{roleInfo.description}</p>
        </div>
        
        <div className="access-denied-actions">
          <button 
            className="btn btn-primary"
            onClick={() => window.history.back()}
          >
            Voltar
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => window.location.href = '/'}
          >
            Ir para Home
          </button>
        </div>
        
        <div className="contact-support">
          <p>
            Precisa de mais acesso? Entre em contato com o administrador do sistema.
          </p>
        </div>
      </div>
    </div>
  );
};

export default ProtectedRoute;