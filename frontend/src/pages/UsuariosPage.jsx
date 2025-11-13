/**
 * Página de Gerenciamento de Usuários - Admin Only
 * Sistema robusto de controle de acesso para Surf Telecom Dashboard v3.0
 *
 * Funcionalidades:
 * - Listagem de usuários com paginação e filtros
 * - Criação de novos usuários
 * - Edição de roles e informações
 * - Gerenciamento de solicitações de acesso
 * - Logs de auditoria e estatísticas
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getUserInitials } from '../utils/userUtils';
import {
  Users, Plus, Search, Filter, Edit, Trash2, Shield, Clock,
  UserPlus, AlertCircle, CheckCircle, XCircle, Eye, Activity,
  MoreHorizontal, Settings, Download, RefreshCw, Calendar,
  BarChart3
} from 'lucide-react';
import './UserManagementPage.css';

// API Service usando endpoints RBAC existentes
const apiService = {
  async request(endpoint, options = {}) {
    const token = localStorage.getItem('access_token');

    if (!token) {
      throw new Error('Token de acesso não encontrado');
    }

    const response = await fetch(endpoint, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        ...options.headers
      },
      ...options
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Endpoint não encontrado' }));
      throw new Error(error.message || error.error || 'Endpoint não encontrado');
    }

    return response.json();
  },

  // Users endpoints (API v3.0)
  async getUsers(params = {}) {
    const result = await this.request('/api/v3/users');
    return { users: result.users || [] };
  },

  async createUser(userData) {
    return this.request('/api/v3/users', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
  },

  async updateUserRole(userId, roleData) {
    return this.request(`/api/v3/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify(roleData)
    });
  },

  async deleteUser(userId) {
    return this.request(`/api/v3/users/${userId}`, {
      method: 'DELETE'
    });
  },

  // Access requests endpoints (API v3.0)
  async getAccessRequests(params = {}) {
    try {
      const result = await this.request('/api/v3/access-requests');
      return { requests: result.requests || [] };
    } catch (error) {
      console.warn('Access requests não disponível:', error.message);
      return { requests: [] };
    }
  },

  async approveRequest(requestId, approvalData) {
    return this.request(`/api/v3/access-requests/${requestId}/approve`, {
      method: 'PUT',
      body: JSON.stringify(approvalData)
    });
  },

  async rejectRequest(requestId, rejectionData) {
    return this.request(`/api/v3/access-requests/${requestId}/reject`, {
      method: 'PUT',
      body: JSON.stringify(rejectionData)
    });
  },

  // System endpoints (API v3.0)
  async getRoles() {
    const result = await this.request('/api/v3/roles');
    return { roles: result.roles || [] };
  },

  async getSystemStats() {
    try {
      const result = await this.request('/api/v3/system/stats');
      return { system_stats: result.stats || null };
    } catch (error) {
      console.warn('Stats não disponível:', error.message);
      return { system_stats: null };
    }
  }
};

// Components
const StatCard = ({ icon: Icon, title, value, subtitle }) => (
  <div className="stat-card">
    <div className="stat-icon">
      <Icon />
    </div>
    <div className="stat-content">
      <h3>{value}</h3>
      <p>{title}</p>
      {subtitle && <span>{subtitle}</span>}
    </div>
  </div>
);

const UserCard = ({ user, onEditRole, onDelete, onViewDetails }) => {
  const formatDate = (dateString) => {
    if (!dateString) return 'Nunca';
    return new Date(dateString).toLocaleString('pt-BR');
  };

  const getRoleBadgeStyle = (role) => {
    const styles = {
      admin: { background: '#dc3545' },
      gerente: { background: '#6f42c1' },
      analista: { background: '#007bff' },
      assistente: { background: '#28a745' }
    };
    return styles[role] || { background: '#6c757d' };
  };

  return (
    <div className="user-card">
      <div className="user-info">
        <div className="user-avatar" title={user.full_name}>
          {(() => {
            const fullName = user.full_name;
            const username = user.username;
            if (!fullName || fullName.trim() === '') {
              return username?.charAt(0).toUpperCase() || 'U';
            }
            const nameParts = fullName.trim().split(' ').filter(part => part.length > 0);
            if (nameParts.length <= 1) {
              return fullName.substring(0, 2).toUpperCase();
            }
            return fullName.charAt(0).toUpperCase() + nameParts[nameParts.length - 1].charAt(0).toUpperCase();
          })()}
        </div>
        <div className="user-details">
          <div className="user-name">
            <span>{user.full_name}</span>
            <span className="role-badge" style={getRoleBadgeStyle(user.role_name || user.role)}>
              {(() => {
                const role = user.role_name || user.role;
                const hierarchyLevel = user.hierarchyLevel;

                // Mapear hierarquia para níveis (level BAIXO = mais poder)
                if (hierarchyLevel === 1 || role === 'admin') {
                  return 'Nível 1';
                } else if (hierarchyLevel === 2 || role === 'gerente') {
                  return 'Nível 2';
                } else if (hierarchyLevel === 3 || role === 'analista') {
                  return 'Nível 3';
                } else {
                  return 'Nível 4';
                }
              })()}
            </span>
          </div>
          <div className="user-meta">
            <div className="user-email">
              <span>@{user.username}</span>
            </div>
            <div className="user-department">
              {user.email || `${user.username}@surf.com.br`}
            </div>
          </div>
          <div className="user-timestamps">
            <span>Criado: {formatDate(user.created_at)}</span>
            <span>Último login: {formatDate(user.last_login)}</span>
          </div>
        </div>
      </div>
      <div className="user-actions">
        <button onClick={() => onViewDetails(user)} className="btn btn-secondary btn-sm">
          <Eye size={16} />
          Detalhes
        </button>
        <button onClick={() => onEditRole(user)} className="btn btn-primary btn-sm">
          <Edit size={16} />
          Editar
        </button>
        {user.role !== 'admin' && (
          <button onClick={() => onDelete(user)} className="btn btn-warning btn-sm">
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  );
};

const AccessRequestCard = ({ request, onApprove, onReject }) => {
  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('pt-BR');
  };

  const getStatusClass = (status) => {
    const classes = {
      pending: 'pending',
      approved: 'approved',
      rejected: 'rejected'
    };
    return classes[status] || 'pending';
  };

  return (
    <div className="request-card">
      <div className="request-info">
        <div className="request-avatar" title={request.full_name}>
          {request.full_name}
        </div>
        <div className="request-details">
          <div className="request-name">
            <span>{request.full_name}</span>
            <span className={`status-badge ${getStatusClass(request.status)}`}>
              {request.status === 'pending' ? 'Pendente' :
               request.status === 'approved' ? 'Aprovado' : 'Rejeitado'}
            </span>
          </div>
          <div className="request-meta">
            <span>@{request.username}</span>
            <span>{request.email}</span>
          </div>
          <div className="request-date">
            Solicitado em: {formatDate(request.requested_at)}
            {request.hours_pending && (
              <div>Pendente há {Math.floor(request.hours_pending / 24)} dias</div>
            )}
          </div>
        </div>
      </div>

      {request.status === 'pending' && (
        <div className="request-actions">
          <button onClick={() => onApprove(request)} className="btn btn-success btn-sm">
            <CheckCircle size={16} />
            Aprovar
          </button>
          <button onClick={() => onReject(request)} className="btn btn-danger btn-sm">
            <XCircle size={16} />
            Rejeitar
          </button>
        </div>
      )}

      {request.status !== 'pending' && request.reviewed_by_name && (
        <div className="request-meta">
          <span>{request.status === 'approved' ? 'Aprovado' : 'Rejeitado'} por: {request.reviewed_by_name}</span>
          <span>Em: {formatDate(request.reviewed_at)}</span>
          {request.notes && <div>Observações: "{request.notes}"</div>}
        </div>
      )}
    </div>
  );
};

// Modal Components
const CreateUserModal = ({ isOpen, onClose, onCreateUser, roles }) => {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    full_name: '',
    password: '',
    role_name: 'analista'
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      await onCreateUser(formData);
      onClose();
      setFormData({
        username: '',
        email: '',
        full_name: '',
        password: '',
        role_name: 'analista'
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h3>Criar Novo Usuário</h3>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modal-content">
          <form onSubmit={handleSubmit}>
            <div className="role-selection">
              <label>Nome Completo</label>
              <input
                type="text"
                required
                value={formData.full_name}
                onChange={(e) => setFormData({...formData, full_name: e.target.value})}
                className="role-select"
              />
            </div>

            <div className="role-selection">
              <label>Username</label>
              <input
                type="text"
                required
                value={formData.username}
                onChange={(e) => setFormData({...formData, username: e.target.value})}
                className="role-select"
              />
            </div>

            <div className="role-selection">
              <label>Email</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                className="role-select"
              />
            </div>

            <div className="role-selection">
              <label>Senha</label>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => setFormData({...formData, password: e.target.value})}
                className="role-select"
              />
            </div>

            <div className="role-selection">
              <label>Role</label>
              <select
                value={formData.role_name}
                onChange={(e) => setFormData({...formData, role_name: e.target.value})}
                className="role-select"
              >
                {roles.filter(role => role.name !== 'admin').map(role => (
                  <option key={role.name} value={role.name}>
                    {role.description}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <div style={{ padding: '12px', background: '#f8d7da', border: '1px solid #f5c6cb', color: '#721c24', borderRadius: '6px', marginBottom: '16px' }}>
                {error}
              </div>
            )}
          </form>
        </div>

        <div className="modal-actions">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isLoading}
            onClick={handleSubmit}
            className="btn btn-primary"
          >
            {isLoading ? 'Criando...' : 'Criar Usuário'}
          </button>
        </div>
      </div>
    </div>
  );
};

// Main Component
const UsuariosPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [accessRequests, setAccessRequests] = useState([]);
  const [roles, setRoles] = useState([]);
  const [systemStats, setSystemStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Verificar se usuário é admin
  if (user?.role !== 'admin') {
    return (
      <div className="user-management-page">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', textAlign: 'center' }}>
          <Shield size={64} style={{ color: '#dc3545', marginBottom: '16px' }} />
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '8px', color: 'var(--text-primary)' }}>Acesso Negado</h1>
          <p style={{ color: 'var(--text-secondary)' }}>Esta página é restrita a administradores.</p>
        </div>
      </div>
    );
  }

  // Load data
  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError('');

      const [usersData, requestsData, rolesData, statsData] = await Promise.all([
        apiService.getUsers({ search: searchTerm, role: roleFilter }),
        apiService.getAccessRequests({ status: 'pending' }),
        apiService.getRoles(),
        apiService.getSystemStats()
      ]);

      setUsers(usersData.users || []);
      setAccessRequests(requestsData.requests || []);
      setRoles(rolesData.roles || []);
      setSystemStats(statsData.system_stats || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [searchTerm, roleFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handlers
  const handleCreateUser = async (userData) => {
    await apiService.createUser(userData);
    loadData();
  };

  const handleApproveRequest = async (request) => {
    if (confirm(`Aprovar solicitação de ${request.full_name}?`)) {
      try {
        const response = await apiService.approveRequest(request.id, { role_name: 'analista' });
        alert(response.message || 'Solicitação aprovada com sucesso!');
        loadData();
      } catch (error) {
        if (error.message.includes('404')) {
          alert('Esta solicitação já foi processada.');
          loadData(); // Atualiza a lista mesmo se já foi processada
        } else {
          alert('Erro ao aprovar solicitação: ' + error.message);
        }
      }
    }
  };

  const handleRejectRequest = async (request) => {
    const notes = prompt('Motivo da rejeição (opcional):') || '';
    if (confirm(`Rejeitar solicitação de ${request.full_name}?`)) {
      try {
        const response = await apiService.rejectRequest(request.id, { notes });
        alert(response.message || 'Solicitação rejeitada.');
        loadData();
      } catch (error) {
        if (error.message.includes('404')) {
          alert('Esta solicitação já foi processada.');
          loadData(); // Atualiza a lista mesmo se já foi processada
        } else {
          alert('Erro ao rejeitar solicitação: ' + error.message);
        }
      }
    }
  };

  const handleEditUserRole = (user) => {
    // Navegar para a página de detalhes do usuário para edição completa
    navigate(`/usuarios/${user.id}`);
  };

  const handleDeleteUser = async (user) => {
    if (confirm(`Desativar usuário ${user.full_name}? Esta ação pode ser revertida.`)) {
      try {
        const response = await apiService.deleteUser(user.id);
        alert(response.message || 'Usuário desativado com sucesso!');
        loadData();
      } catch (error) {
        alert('Erro ao desativar usuário: ' + error.message);
      }
    }
  };

  if (isLoading) {
    return (
      <div className="user-management-page">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Carregando dados do sistema...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="user-management-page">
      <div className="user-management-header">
        <h1>
          <Users />
          Gerenciamento de Usuários
        </h1>
        <p>Controle de acesso e permissões do sistema</p>
      </div>

      {/* Error Alert */}
      {error && (
        <div style={{ padding: '12px 16px', background: '#f8d7da', border: '1px solid #f5c6cb', color: '#721c24', borderRadius: '6px', marginBottom: '24px', display: 'flex', alignItems: 'center' }}>
          <AlertCircle size={20} style={{ marginRight: '8px' }} />
          <span>{error}</span>
        </div>
      )}

      {/* System Stats */}
      {systemStats && (
        <div className="stats-section">
          <div className="stats-grid">
            <StatCard
              icon={Users}
              title="Usuários Ativos"
              value={systemStats.users?.active_users || 0}
              subtitle={`${systemStats.users?.new_users_month || 0} novos este mês`}
            />
            <StatCard
              icon={Clock}
              title="Solicitações Pendentes"
              value={systemStats.access_requests?.pending_requests || 0}
              subtitle={`${systemStats.access_requests?.requests_this_month || 0} este mês`}
            />
            <StatCard
              icon={Activity}
              title="Atividades"
              value={systemStats.activity?.total_activities || 0}
              subtitle={`${systemStats.activity?.active_users || 0} usuários ativos`}
            />
            <StatCard
              icon={BarChart3}
              title="Taxa Aprovação"
              value={`${Math.round((systemStats.access_requests?.approved_requests || 0) / Math.max(systemStats.access_requests?.total_requests || 1, 1) * 100)}%`}
              subtitle="Solicitações aprovadas"
            />
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="users-section">
        <div style={{ borderBottom: '1px solid var(--border-color)', marginBottom: '24px' }}>
          <nav style={{ display: 'flex', marginBottom: '-1px' }}>
            <button
              onClick={() => setActiveTab('users')}
              style={{
                padding: '16px 24px',
                fontSize: '14px',
                fontWeight: '500',
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                color: activeTab === 'users' ? 'var(--primary)' : 'var(--text-secondary)',
                borderBottom: activeTab === 'users' ? '2px solid var(--primary)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <Users size={20} />
              Usuários ({users.length})
            </button>

            <button
              onClick={() => setActiveTab('requests')}
              style={{
                padding: '16px 24px',
                fontSize: '14px',
                fontWeight: '500',
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                color: activeTab === 'requests' ? 'var(--primary)' : 'var(--text-secondary)',
                borderBottom: activeTab === 'requests' ? '2px solid var(--primary)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <Clock size={20} />
              Solicitações ({accessRequests.length})
            </button>
          </nav>
        </div>

        {activeTab === 'users' && (
          <>
            <div className="section-header">
              <h2>
                <Users size={20} />
                Usuários do Sistema ({users.length})
              </h2>
              <p>Gerenciamento de usuários e permissões</p>
            </div>

            {/* Filters */}
            <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
                <Search size={20} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Buscar usuários..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="role-select"
                  style={{ paddingLeft: '40px' }}
                />
              </div>

              <div style={{ minWidth: '200px' }}>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="role-select"
                >
                  <option value="">Todos os roles</option>
                  {roles.map(role => (
                    <option key={role.name} value={role.name}>
                      {role.description}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Users List */}
            <div className="users-list">
              {users.map(user => (
                <UserCard
                  key={user.id}
                  user={user}
                  onEditRole={handleEditUserRole}
                  onDelete={handleDeleteUser}
                  onViewDetails={(user) => navigate(`/usuarios/${user.id}`)}
                />
              ))}
            </div>
          </>
        )}

        {activeTab === 'requests' && (
          <>
            <div className="section-header">
              <h2>
                <Clock size={20} />
                Solicitações de Acesso ({accessRequests.length})
              </h2>
              <p>Gerenciamento de solicitações pendentes</p>
            </div>

            <div className="requests-list">
              {accessRequests.map(request => (
                <AccessRequestCard
                  key={request.id}
                  request={request}
                  onApprove={handleApproveRequest}
                  onReject={handleRejectRequest}
                />
              ))}

              {accessRequests.length === 0 && (
                <div className="empty-state">
                  <Clock size={48} />
                  <h3>Nenhuma solicitação pendente</h3>
                  <p>Todas as solicitações foram processadas.</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Create User Modal */}
      <CreateUserModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreateUser={handleCreateUser}
        roles={roles}
      />
    </div>
  );
};

export default UsuariosPage;