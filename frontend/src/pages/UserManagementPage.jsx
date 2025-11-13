import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../contexts/PermissionsContext';
import { apiGet, apiPut, apiPatch, apiPost } from '../utils/api';
import { formatHistoricalTimestamp } from '../utils/dateUtils';
import toast from 'react-hot-toast';
import { 
  HiUser, 
  HiUserGroup, 
  HiPencil, 
  HiTrash, 
  HiEye,
  HiShieldCheck,
  HiClock,
  HiMail,
  HiLockClosed,
  HiLockOpen,
  HiChartBar,
  HiCog,
  HiDocumentReport,
  HiClipboardList,
  HiCheck,
  HiX,
  HiExclamation
} from 'react-icons/hi';
import './UserManagementPage.css';

const UserManagementPage = () => {
  const { canManageUsers, isAdmin, reloadPermissions } = usePermissions();
  const [users, setUsers] = useState([]);
  const [manageableUsers, setManageableUsers] = useState([]);
  const [availableRoles, setAvailableRoles] = useState([]);
  const [accessRequests, setAccessRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [newRole, setNewRole] = useState('');
  const [requestAction, setRequestAction] = useState('');
  const [requestNotes, setRequestNotes] = useState('');
  const [userStats, setUserStats] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    
    // Executar cada função independentemente para não falhar se uma API não estiver disponível
    await loadManageableUsers();
    await loadAvailableRoles();

    if (isAdmin()) {
      await loadAllUsers();
      await loadUserStats();
      await loadAccessRequests();
    }

    setLoading(false);
  }, [isAdmin]);

  const loadAllUsers = async () => {
    try {
      const response = await apiGet('/api/v3/users');
      const data = await response.json();
      setUsers(data.users);
    } catch (error) {
      // API não disponível, usando dados mock
      const mockUsers = [
        {
          username: 'admin',
          email: 'admin@surf.telecom.br',
          role: 'admin',
          department: 'TI',
          is_active: true,
          created_at: '2024-01-01T00:00:00Z',
          last_login: '2024-12-01T10:00:00Z'
        },
        {
          username: 'manager1',
          email: 'manager@surf.telecom.br',
          role: 'manager',  
          department: 'Operações',
          is_active: true,
          created_at: '2024-02-15T00:00:00Z',
          last_login: '2024-12-01T09:30:00Z'
        },
        {
          username: 'analyst1',
          email: 'analyst@surf.telecom.br',
          role: 'analyst',
          department: 'Análise',
          is_active: true,
          created_at: '2024-03-10T00:00:00Z',
          last_login: '2024-11-30T16:45:00Z'
        }
      ];
      setUsers(mockUsers);
    }
  };

  const loadManageableUsers = async () => {
    try {
      const response = await apiGet('/api/v3/users');
      const data = await response.json();
      setManageableUsers(data.users);
    } catch (error) {
      // API não disponível, usando dados mock para usuários gerenciáveis
      const mockManageableUsers = [
        {
          username: 'manager1',
          email: 'manager@surf.telecom.br',
          role: 'manager',  
          department: 'Operações',
          is_active: true,
          created_at: '2024-02-15T00:00:00Z',
          last_login: '2024-12-01T09:30:00Z'
        },
        {
          username: 'analyst1',
          email: 'analyst@surf.telecom.br',
          role: 'analyst',
          department: 'Análise',
          is_active: true,
          created_at: '2024-03-10T00:00:00Z',
          last_login: '2024-11-30T16:45:00Z'
        }
      ];
      setManageableUsers(mockManageableUsers);
    }
  };

  const loadAvailableRoles = async () => {
    try {
      const response = await apiGet('/api/v3/roles');
      const data = await response.json();
      setAvailableRoles(data.roles);
    } catch (error) {
      // API não disponível, usando dados mock para cargos disponíveis
      const mockRoles = [
        { value: 'admin', label: 'Administrador', description: 'Acesso completo ao sistema' },
        { value: 'gerente', label: 'Gerente', description: 'Gerenciamento de equipes e relatórios' },
        { value: 'analista', label: 'Analista', description: 'Análise de dados e métricas' },
        { value: 'assistente', label: 'Assistente', description: 'Acesso básico ao dashboard' }
      ];
      setAvailableRoles(mockRoles);
    }
  };

  const loadUserStats = async () => {
    try {
      const response = await apiGet('/api/v1/users/stats');
      const data = await response.json();
      setUserStats(data);
    } catch (error) {
      // API não disponível, usando dados mock para estatísticas
      const mockStats = {
        active_users: 3,
        total_users: 3,
        roles_distribution: {
          admin: 1,
          manager: 1,
          analyst: 1
        },
        active_sessions: 2
      };
      setUserStats(mockStats);
    }
  };

  const loadAccessRequests = async () => {
    try {
      const response = await apiGet('/api/v3/access-requests');
      const data = await response.json();
      if (data.success) {
        setAccessRequests(data.requests);
      }
    } catch (error) {
      console.error('Erro ao carregar solicitações:', error);
      // Em caso de erro, usar lista vazia
      setAccessRequests([]);
    }
  };

  const handleRoleChange = async () => {
    if (!selectedUser || !newRole) return;

    try {
      const response = await apiPut(`/api/v3/users/${selectedUser.id}/role`, {
        role_name: newRole
      });

      const data = await response.json();
      if (data.success) {
        toast.success(`Cargo de ${selectedUser.username} alterado para ${newRole}`);
        setShowRoleModal(false);
        setSelectedUser(null);
        setNewRole('');
        await loadData();

        // Recarregar permissões se foi o próprio usuário
        await reloadPermissions();
      }
    } catch (error) {
      let errorMessage = 'Erro ao alterar cargo';
      try {
        const errorData = await error.json();
        errorMessage = errorData.error || errorData.detail || errorMessage;
      } catch {}
      toast.error(errorMessage);
    }
  };

  const openRoleModal = (user) => {
    setSelectedUser(user);
    setNewRole(user.role);
    setShowRoleModal(true);
  };

  const closeRoleModal = () => {
    setShowRoleModal(false);
    setSelectedUser(null);
    setNewRole('');
  };

  const openRequestModal = (request, action) => {
    setSelectedRequest(request);
    setRequestAction(action);
    setNewRole(action === 'approve' ? 'user' : '');
    setRequestNotes('');
    setShowRequestModal(true);
  };

  const closeRequestModal = () => {
    setShowRequestModal(false);
    setSelectedRequest(null);
    setRequestAction('');
    setNewRole('');
    setRequestNotes('');
  };

  const handleRequestAction = async () => {
    if (!selectedRequest || !requestAction) return;

    try {
      const endpoint = `/api/v3/access-requests/${selectedRequest.id}/${requestAction}`;
      const payload = requestAction === 'approve'
        ? { role_name: newRole || 'analista', notes: requestNotes }
        : { notes: requestNotes };

      const response = await apiPost(endpoint, payload);
      const data = await response.json();

      if (data.success) {
        toast.success(data.message);
        closeRequestModal();
        await loadData(); // Recarregar dados
      } else if (data.error && data.error.includes('já processada')) {
        toast.warning('Esta solicitação já foi processada.');
        closeRequestModal();
        await loadData(); // Recarregar dados mesmo se já foi processada
      }
    } catch (error) {
      let errorMessage = `Erro ao ${requestAction === 'approve' ? 'aprovar' : 'rejeitar'} solicitação`;
      try {
        const errorData = await error.json();
        errorMessage = errorData.error || errorMessage;

        // Se for erro de já processada, recarregar lista
        if (errorMessage.includes('já processada')) {
          toast.warning(errorMessage);
          closeRequestModal();
          await loadData();
          return;
        }
      } catch {}
      toast.error(errorMessage);
    }
  };

  const handleViewPermissions = (user) => {
    // Mostrar permissões detalhadas do usuário
    const permissions = getPermissionsForRole(user.role);
    toast.success(
      `Permissões de ${user.username}:\n${permissions.join('\n')}`,
      { duration: 5000 }
    );
  };

  const handleToggleUserStatus = async (user) => {
    if (!isAdmin()) return;
    
    const action = user.is_active ? 'desativar' : 'ativar';
    const confirmMessage = `Tem certeza que deseja ${action} o usuário ${user.username}?`;
    
    if (!window.confirm(confirmMessage)) return;

    try {
      const response = await apiPatch(`/api/v1/users/${user.username}/status`, {
        is_active: !user.is_active
      });

      const data = await response.json();
      if (data.success) {
        toast.success(`Usuário ${user.username} ${action}do com sucesso`);
        await loadData();
      }
    } catch (error) {
      let errorMessage = `Erro ao ${action} usuário`;
      try {
        const errorData = await error.json();
        errorMessage = errorData.detail || errorMessage;
      } catch {}
      toast.error(errorMessage);
    }
  };

  const getPermissionsForRole = (role) => {
    const rolePermissions = {
      admin: ['👑 Administração completa', '📊 Ver todos dashboards', '👥 Gerenciar usuários', '🔧 Configurações sistema'],
      gerente: ['📊 Ver dashboards', '👥 Gerenciar equipe', '📋 Gerar relatórios', '⚙️ Configurações básicas'],
      analista: ['📊 Ver dashboards', '📋 Gerar relatórios', '🔍 Analisar dados', '📈 Exportar dados'],
      assistente: ['📊 Ver dashboard básico', '📋 Ver relatórios próprios', '👤 Editar perfil']
    };
    return rolePermissions[role] || ['❓ Permissões não definidas'];
  };

  const getRoleColor = (role) => {
    const colors = {
      admin: '#ef4444',
      gerente: '#f59e0b',
      analista: '#3b82f6',
      assistente: '#10b981'
    };
    return colors[role] || '#6b7280';
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Nunca';
    return formatHistoricalTimestamp(dateString);
  };

  // UseEffect para carregar dados iniciais
  useEffect(() => {
    loadData();
  }, [loadData]);


  // Verificar permissões primeiro - mas só mostrar "Acesso Negado" se as permissões já foram carregadas
  const { loading: permissionsLoading } = usePermissions();
  
  if (!permissionsLoading && !canManageUsers()) {
    return (
      <div className="user-management-page">
        <div className="user-management-header">
          <h1>
            <HiUserGroup />
            Acesso Negado
          </h1>
          <p>Você não tem permissão para gerenciar usuários.</p>
        </div>
      </div>
    );
  }

  if (loading || permissionsLoading) {
    return (
      <div className="user-management-page">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Carregando gerenciamento de usuários...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="user-management-page">
      <div className="user-management-header">
        <h1>
          <HiUserGroup />
          Gerenciamento de Usuários
        </h1>
        <p>Gerencie usuários e suas permissões no sistema</p>
      </div>

      {/* Estatísticas - apenas para admins */}
      {isAdmin() && userStats && (
        <div className="stats-section">
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon">
                <HiUser />
              </div>
              <div className="stat-content">
                <h3>{userStats?.active_users || 0}</h3>
                <p>Usuários Ativos</p>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">
                <HiShieldCheck />
              </div>
              <div className="stat-content">
                <h3>{userStats?.roles_distribution ? Object.keys(userStats.roles_distribution).length : 0}</h3>
                <p>Tipos de Cargo</p>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">
                <HiClock />
              </div>
              <div className="stat-content">
                <h3>{userStats?.total_users || 0}</h3>
                <p>Total de Usuários</p>
              </div>
            </div>
            
            <div className="stat-card">
              <div className="stat-icon">
                <HiChartBar />
              </div>
              <div className="stat-content">
                <h3>{userStats?.active_sessions || 0}</h3>
                <p>Sessões Ativas</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Seção de Solicitações Pendentes - apenas para admins */}
      {isAdmin() && (
        <div className="requests-section">
          <div className="section-header">
            <h2>
              <HiClipboardList style={{ marginRight: '8px' }} />
              Solicitações de Acesso
            </h2>
            <p>
              {accessRequests.filter(r => r.status === 'pending').length} solicitações pendentes
            </p>
          </div>

          <div className="requests-list">
            {accessRequests.filter(r => r.status === 'pending').length === 0 ? (
              <div className="empty-state">
                <HiClipboardList />
                <h3>Nenhuma solicitação pendente</h3>
                <p>Todas as solicitações de acesso foram processadas.</p>
              </div>
            ) : (
              accessRequests.filter(r => r.status === 'pending').map(request => (
                <div key={request.id} className="request-card">
                  <div className="request-info">
                    <div className="request-avatar">
                      {request.username.charAt(0).toUpperCase()}
                    </div>
                    
                    <div className="request-details">
                      <div className="request-name">
                        <span>{request.full_name}</span>
                        <div className="status-badge pending">
                          <HiClock />
                          Pendente
                        </div>
                      </div>
                      
                      <div className="request-meta">
                        <span className="request-username">
                          <HiUser />
                          {request.username}
                        </span>
                        <span className="request-email">
                          <HiMail />
                          {request.email}
                        </span>
                      </div>
                      
                      <div className="request-date">
                        <span>Solicitado em: {formatDate(request.requested_at)}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="request-actions">
                    <button
                      className="btn btn-success btn-sm"
                      onClick={() => openRequestModal(request, 'approve')}
                      title="Aprovar solicitação"
                    >
                      <HiCheck />
                      Aprovar
                    </button>
                    
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => openRequestModal(request, 'reject')}
                      title="Rejeitar solicitação"
                    >
                      <HiX />
                      Rejeitar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Histórico de Solicitações Processadas */}
          {accessRequests.filter(r => r.status !== 'pending').length > 0 && (
            <div className="requests-history">
              <h3>Histórico de Solicitações</h3>
              <div className="history-list">
                {accessRequests.filter(r => r.status !== 'pending').slice(0, 5).map(request => (
                  <div key={request.id} className="history-item">
                    <div className="history-info">
                      <span className="history-name">{request.full_name}</span>
                      <span className="history-username">({request.username})</span>
                      <div className={`status-badge ${request.status}`}>
                        {request.status === 'approved' ? <HiCheck /> : <HiX />}
                        {request.status === 'approved' ? 'Aprovada' : 'Rejeitada'}
                      </div>
                    </div>
                    <div className="history-date">
                      {formatDate(request.reviewed_at)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lista de usuários */}
      <div className="users-section">
        <div className="section-header">
          <h2>
            <HiUserGroup style={{ marginRight: '8px' }} />
            {isAdmin() ? 'Todos os Usuários' : 'Usuários Gerenciáveis'}
          </h2>
          <p>
            {isAdmin() 
              ? `${users.length} usuários no sistema`
              : `${manageableUsers.length} usuários que você pode gerenciar`
            }
          </p>
        </div>

        <div className="users-list">
          {(isAdmin() ? users : manageableUsers).map(user => (
            <div key={user.username} className="user-card">
              <div className="user-info">
                <div className="user-avatar">
                  {user.username.charAt(0).toUpperCase()}
                </div>
                
                <div className="user-details">
                  <div className="user-name">
                    <span>{user.username}</span>
                    <div 
                      className="role-badge"
                      style={{ backgroundColor: getRoleColor(user.role) }}
                    >
                      {availableRoles.find(r => r.value === user.role)?.label || user.role}
                    </div>
                  </div>
                  
                  <div className="user-meta">
                    <span className="user-email">
                      <HiMail />
                      {user.email}
                    </span>
                    <span className="user-department">
                      {user.department}
                    </span>
                  </div>
                  
                  <div className="user-timestamps">
                    <span>Criado: {formatDate(user.created_at)}</span>
                    {user.last_login && (
                      <span>Último login: {formatDate(user.last_login)}</span>
                    )}
                  </div>
                </div>
              </div>
              
              <div className="user-actions">
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => openRoleModal(user)}
                  title="Alterar cargo"
                >
                  <HiPencil />
                  Alterar Cargo
                </button>
                
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleViewPermissions(user)}
                  title="Ver permissões"
                >
                  <HiEye />
                  Permissões
                </button>
                
                {isAdmin() && (
                  <button
                    className={`btn btn-sm ${user.is_active ? 'btn-warning' : 'btn-success'}`}
                    onClick={() => handleToggleUserStatus(user)}
                    title={user.is_active ? "Desativar usuário" : "Ativar usuário"}
                  >
                    {user.is_active ? <HiLockClosed /> : <HiLockOpen />}
                    {user.is_active ? 'Desativar' : 'Ativar'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modal de alteração de cargo */}
      {showRoleModal && selectedUser && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h3>Alterar Cargo - {selectedUser.username}</h3>
              <button className="modal-close" onClick={closeRoleModal}>×</button>
            </div>
            
            <div className="modal-content">
              <div className="current-role">
                <p>Cargo atual:</p>
                <div 
                  className="role-badge"
                  style={{ backgroundColor: getRoleColor(selectedUser.role) }}
                >
                  {availableRoles.find(r => r.value === selectedUser.role)?.label || selectedUser.role}
                </div>
              </div>
              
              <div className="role-selection">
                <label>Novo cargo:</label>
                <select 
                  value={newRole} 
                  onChange={(e) => setNewRole(e.target.value)}
                  className="role-select"
                >
                  {availableRoles.map(role => (
                    <option key={role.value} value={role.value}>
                      {role.label} - {role.description}
                    </option>
                  ))}
                </select>
              </div>
              
              {newRole && newRole !== selectedUser.role && (
                <div className="role-preview">
                  <p>Novo cargo:</p>
                  <div 
                    className="role-badge"
                    style={{ backgroundColor: getRoleColor(newRole) }}
                  >
                    {availableRoles.find(r => r.value === newRole)?.label}
                  </div>
                </div>
              )}
            </div>
            
            <div className="modal-actions">
              <button 
                className="btn btn-secondary" 
                onClick={closeRoleModal}
              >
                Cancelar
              </button>
              <button 
                className="btn btn-primary" 
                onClick={handleRoleChange}
                disabled={!newRole || newRole === selectedUser.role}
              >
                Confirmar Alteração
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de aprovação/rejeição de solicitação */}
      {showRequestModal && selectedRequest && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <h3>
                {requestAction === 'approve' ? 'Aprovar' : 'Rejeitar'} Solicitação - {selectedRequest.full_name}
              </h3>
              <button className="modal-close" onClick={closeRequestModal}>×</button>
            </div>
            
            <div className="modal-content">
              <div className="request-summary">
                <div className="summary-item">
                  <label>Nome Completo:</label>
                  <span>{selectedRequest.full_name}</span>
                </div>
                <div className="summary-item">
                  <label>Usuário:</label>
                  <span>{selectedRequest.username}</span>
                </div>
                <div className="summary-item">
                  <label>Email:</label>
                  <span>{selectedRequest.email}</span>
                </div>
                <div className="summary-item">
                  <label>Solicitado em:</label>
                  <span>{formatDate(selectedRequest.requested_at)}</span>
                </div>
              </div>

              {requestAction === 'approve' && (
                <div className="approval-options">
                  <div className="role-selection">
                    <label>Cargo inicial:</label>
                    <select 
                      value={newRole} 
                      onChange={(e) => setNewRole(e.target.value)}
                      className="role-select"
                    >
                      {availableRoles.map(role => (
                        <option key={role.value} value={role.value}>
                          {role.label} - {role.description}
                        </option>
                      ))}
                    </select>
                  </div>
                  
                  {newRole && (
                    <div className="role-preview">
                      <p>Cargo selecionado:</p>
                      <div 
                        className="role-badge"
                        style={{ backgroundColor: getRoleColor(newRole) }}
                      >
                        {availableRoles.find(r => r.value === newRole)?.label}
                      </div>
                      <p className="role-permissions">
                        Permissões: {getPermissionsForRole(newRole).join(', ')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="notes-section">
                <label>
                  {requestAction === 'approve' ? 'Observações (opcional):' : 'Motivo da rejeição:'}
                </label>
                <textarea
                  value={requestNotes}
                  onChange={(e) => setRequestNotes(e.target.value)}
                  className="notes-input"
                  rows={3}
                  placeholder={
                    requestAction === 'approve' 
                      ? "Observações sobre a aprovação..." 
                      : "Explique o motivo da rejeição..."
                  }
                />
              </div>
            </div>
            
            <div className="modal-actions">
              <button 
                className="btn btn-secondary" 
                onClick={closeRequestModal}
              >
                Cancelar
              </button>
              <button 
                className={`btn ${requestAction === 'approve' ? 'btn-success' : 'btn-danger'}`}
                onClick={handleRequestAction}
                disabled={requestAction === 'approve' && !newRole}
              >
                {requestAction === 'approve' ? <HiCheck /> : <HiX />}
                {requestAction === 'approve' ? 'Aprovar Solicitação' : 'Rejeitar Solicitação'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagementPage;