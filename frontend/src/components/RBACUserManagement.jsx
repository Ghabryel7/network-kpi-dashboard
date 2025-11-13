import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { AdminOnly } from './RBACProtectedRoute';
import { formatHistoricalTimestamp } from '../utils/dateUtils';
import { API_BASE_URL } from '../config/api';
import '../pages/UserManagementPage.css';

/**
 * Componente de Gerenciamento de Usuários RBAC
 * Interface para administradores gerenciarem usuários, roles e permissões
 */
const RBACUserManagement = () => {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState('users');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Estados para Users
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  
  // Estados para Roles
  const [roles, setRoles] = useState([]);
  const [selectedRole, setSelectedRole] = useState(null);
  
  // Estados para Permissions
  const [permissions, setPermissions] = useState([]);
  const [groupedPermissions, setGroupedPermissions] = useState({});
  
  // Estados para Audit
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditFilters, setAuditFilters] = useState({});
  
  // Estados para modais
  const [showUserModal, setShowUserModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);

  const API_BASE = API_BASE_URL;

  useEffect(() => {
    loadInitialData();
  }, [token]);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadUsers(),
        loadRoles(), 
        loadPermissions(),
        loadStats()
      ]);
    } catch (err) {
      setError('Erro ao carregar dados iniciais');
    } finally {
      setLoading(false);
    }
  };

  const apiCall = async (url, options = {}) => {
    const response = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }
    
    return await response.json();
  };

  // =============================================================================
  // USERS MANAGEMENT
  // =============================================================================

  const loadUsers = async () => {
    try {
      const data = await apiCall('/api/rbac/users');
      setUsers(data.users || []);
    } catch (err) {
      console.error('Erro ao carregar usuários:', err);
    }
  };

  const changeUserRole = async (userId, newRoleId) => {
    try {
      await apiCall(`/api/rbac/users/${userId}/role`, {
        method: 'PUT',
        body: JSON.stringify({ roleId: newRoleId })
      });
      
      await loadUsers();
      setError(null);
    } catch (err) {
      setError('Erro ao alterar role do usuário');
    }
  };

  const UserCard = ({ user }) => (
    <div className="user-card">
      <div className="user-info">
        <h4>{user.full_name}</h4>
        <p className="username">@{user.username}</p>
        <p className="email">{user.email}</p>
        <span className={`role-badge role-${user.role_name}`}>
          {user.role_display_name}
        </span>
      </div>
      
      <div className="user-permissions">
        <p><strong>Permissões:</strong> {user.permissions?.length || 0}</p>
        <div className="permissions-preview">
          {user.permissions?.slice(0, 3).map(perm => (
            <span key={perm.permission_name} className="permission-tag">
              {perm.resource}
            </span>
          ))}
          {user.permissions?.length > 3 && (
            <span className="permission-tag more">+{user.permissions.length - 3}</span>
          )}
        </div>
      </div>

      <div className="user-actions">
        <select 
          value={user.role_id || ''}
          onChange={(e) => changeUserRole(user.id, parseInt(e.target.value))}
          className="role-selector"
        >
          {roles.map(role => (
            <option key={role.id} value={role.id}>
              {role.role_display_name}
            </option>
          ))}
        </select>
        
        <button 
          className="btn btn-sm btn-secondary"
          onClick={() => setSelectedUser(user)}
        >
          Detalhes
        </button>
      </div>
    </div>
  );

  // =============================================================================
  // ROLES MANAGEMENT  
  // =============================================================================

  const loadRoles = async () => {
    try {
      const data = await apiCall('/api/rbac/roles');
      setRoles(data.roles || []);
    } catch (err) {
      console.error('Erro ao carregar roles:', err);
    }
  };

  const updateRolePermissions = async (roleId, permissionIds) => {
    try {
      await apiCall(`/api/rbac/roles/${roleId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissionIds })
      });
      
      await loadRoles();
      setError(null);
    } catch (err) {
      setError('Erro ao atualizar permissões do role');
    }
  };

  const RoleCard = ({ role }) => (
    <div className="role-card">
      <div className="role-header">
        <h4>{role.role_display_name}</h4>
        <span className="hierarchy-badge">Nível {role.hierarchy_level}</span>
      </div>
      
      <p className="role-description">{role.description}</p>
      
      <div className="role-stats">
        <div className="stat">
          <span className="stat-number">{role.user_count}</span>
          <span className="stat-label">Usuários</span>
        </div>
        <div className="stat">
          <span className="stat-number">{role.permission_count}</span>
          <span className="stat-label">Permissões</span>
        </div>
      </div>

      <div className="role-actions">
        <button 
          className="btn btn-sm btn-primary"
          onClick={() => setSelectedRole(role)}
        >
          Gerenciar Permissões
        </button>
      </div>
    </div>
  );

  // =============================================================================
  // PERMISSIONS MANAGEMENT
  // =============================================================================

  const loadPermissions = async () => {
    try {
      const data = await apiCall('/api/rbac/permissions');
      setPermissions(data.permissions || []);
      setGroupedPermissions(data.grouped || {});
    } catch (err) {
      console.error('Erro ao carregar permissões:', err);
    }
  };

  const PermissionGroup = ({ resource, permissions: resourcePermissions }) => (
    <div className="permission-group">
      <h4 className="resource-title">{resource}</h4>
      <div className="permissions-grid">
        {resourcePermissions.map(permission => (
          <div key={permission.id} className="permission-item">
            <span className="permission-name">{permission.permission_display_name}</span>
            <span className="permission-action">{permission.action}</span>
            <p className="permission-description">{permission.description}</p>
          </div>
        ))}
      </div>
    </div>
  );

  // =============================================================================
  // AUDIT LOGS
  // =============================================================================

  const loadAuditLogs = async (filters = {}) => {
    try {
      const queryParams = new URLSearchParams(filters).toString();
      const data = await apiCall(`/api/rbac/audit?${queryParams}`);
      setAuditLogs(data.data || []);
    } catch (err) {
      console.error('Erro ao carregar audit logs:', err);
    }
  };

  const AuditLogEntry = ({ log }) => (
    <div className="audit-entry">
      <div className="audit-header">
        <span className="audit-action">{log.action}</span>
        <span className="audit-timestamp">
          {formatHistoricalTimestamp(log.created_at)}
        </span>
      </div>
      
      <div className="audit-details">
        <p><strong>Usuário:</strong> {log.username || 'Sistema'}</p>
        <p><strong>Recurso:</strong> {log.resource_type} #{log.resource_id}</p>
        {log.details && (
          <div className="audit-json">
            <pre>{JSON.stringify(log.details, null, 2)}</pre>
          </div>
        )}
      </div>
    </div>
  );

  // =============================================================================
  // STATS
  // =============================================================================

  const [stats, setStats] = useState({});

  const loadStats = async () => {
    try {
      const data = await apiCall('/api/rbac/stats');
      setStats(data.data || {});
    } catch (err) {
      console.error('Erro ao carregar estatísticas:', err);
    }
  };

  const StatsOverview = () => (
    <div className="stats-overview">
      <div className="stat-card">
        <h3>{stats.total_users}</h3>
        <p>Total de Usuários</p>
      </div>
      <div className="stat-card">
        <h3>{stats.total_roles}</h3>
        <p>Roles Ativos</p>
      </div>
      <div className="stat-card">
        <h3>{stats.total_permissions}</h3>
        <p>Permissões</p>
      </div>
    </div>
  );

  // =============================================================================
  // RENDER
  // =============================================================================

  if (loading) {
    return (
      <div className="rbac-management loading">
        <div className="spinner"></div>
        <p>Carregando gerenciamento RBAC...</p>
      </div>
    );
  }

  return (
    <AdminOnly>
      <div className="rbac-management">
        <div className="rbac-header">
          <h1>Gerenciamento RBAC</h1>
          <p>Controle de Acesso Baseado em Papéis</p>
          
          {error && (
            <div className="error-banner">
              <span>⚠️ {error}</span>
              <button onClick={() => setError(null)}>×</button>
            </div>
          )}
        </div>

        <StatsOverview />

        <div className="rbac-tabs">
          <button 
            className={`tab ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            Usuários ({users.length})
          </button>
          <button 
            className={`tab ${activeTab === 'roles' ? 'active' : ''}`}
            onClick={() => setActiveTab('roles')}
          >
            Roles ({roles.length})
          </button>
          <button 
            className={`tab ${activeTab === 'permissions' ? 'active' : ''}`}
            onClick={() => setActiveTab('permissions')}
          >
            Permissões ({permissions.length})
          </button>
          <button 
            className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('audit');
              loadAuditLogs();
            }}
          >
            Auditoria
          </button>
        </div>

        <div className="rbac-content">
          {activeTab === 'users' && (
            <div className="users-section">
              <div className="section-header">
                <h2>Gerenciamento de Usuários</h2>
                <button className="btn btn-primary" onClick={() => setShowUserModal(true)}>
                  Novo Usuário
                </button>
              </div>
              
              <div className="users-grid">
                {users.map(user => (
                  <UserCard key={user.id} user={user} />
                ))}
              </div>
            </div>
          )}

          {activeTab === 'roles' && (
            <div className="roles-section">
              <div className="section-header">
                <h2>Gerenciamento de Roles</h2>
                <button className="btn btn-primary" onClick={() => setShowRoleModal(true)}>
                  Novo Role
                </button>
              </div>
              
              <div className="roles-grid">
                {roles.map(role => (
                  <RoleCard key={role.id} role={role} />
                ))}
              </div>
            </div>
          )}

          {activeTab === 'permissions' && (
            <div className="permissions-section">
              <h2>Sistema de Permissões</h2>
              
              {Object.entries(groupedPermissions).map(([resource, resourcePermissions]) => (
                <PermissionGroup 
                  key={resource}
                  resource={resource}
                  permissions={resourcePermissions}
                />
              ))}
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="audit-section">
              <div className="section-header">
                <h2>Logs de Auditoria</h2>
                <div className="audit-filters">
                  <input 
                    type="text"
                    placeholder="Filtrar por ação..."
                    onChange={(e) => setAuditFilters({...auditFilters, action: e.target.value})}
                  />
                  <button onClick={() => loadAuditLogs(auditFilters)}>
                    Filtrar
                  </button>
                </div>
              </div>
              
              <div className="audit-logs">
                {auditLogs.map(log => (
                  <AuditLogEntry key={log.id} log={log} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminOnly>
  );
};

export default RBACUserManagement;