import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  HiUser,
  HiMail,
  HiClock,
  HiPencil,
  HiTrash,
  HiArrowLeft,
  HiCheck,
  HiX,
  HiExclamation,
  HiShieldCheck,
  HiCalendar,
  HiEye,
  HiSave
} from 'react-icons/hi';
import { apiGet, apiPut, apiDelete } from '../utils/api';
import './UserDetailsPage.css';

const UserDetailsPage = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Carregar dados do usuário
  useEffect(() => {
    const loadUser = async () => {
      try {
        setLoading(true);
        console.log(`[USER_DETAILS] Carregando usuário ID: ${userId}`);

        const response = await apiGet(`/api/v3/users/${userId}`);

        if (response.ok) {
          const userData = await response.json();
          console.log('[USER_DETAILS] Dados carregados:', userData.user);

          setUser(userData.user);
          setEditForm({
            full_name: userData.user.full_name || '',
            email: userData.user.email || '',
            role: userData.user.role || 'assistente',
            hierarchyLevel: userData.user.hierarchyLevel || userData.user.hierarchy_level || 1
          });
        } else {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (error) {
        console.error('[USER_DETAILS] Erro ao carregar usuário:', error);
        setError('Erro ao carregar dados do usuário');
      } finally {
        setLoading(false);
      }
    };

    if (userId) {
      loadUser();
    }
  }, [userId]);

  // Função para obter nível hierárquico display
  // ATENÇÃO: No banco, level BAIXO = mais poder (1=admin, 4=assistente)
  const getRoleDisplay = (role, hierarchyLevel) => {
    const roleMap = {
      1: { label: 'Administrador', level: 'Nível 1', color: 'admin' },
      2: { label: 'Gerente', level: 'Nível 2', color: 'manager' },
      3: { label: 'Analista', level: 'Nível 3', color: 'analyst' },
      4: { label: 'Assistente', level: 'Nível 4', color: 'assistant' }
    };

    let level = hierarchyLevel;
    if (role === 'admin') level = 1;
    else if (role === 'gerente') level = 2;
    else if (role === 'analista') level = 3;
    else level = 4;

    return roleMap[level] || roleMap[4];
  };

  // Validação do formulário
  const validateForm = () => {
    const errors = {};

    if (!editForm.full_name?.trim()) {
      errors.full_name = 'Nome completo é obrigatório';
    }

    if (!editForm.email?.trim()) {
      errors.email = 'Email é obrigatório';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email)) {
      errors.email = 'Email deve ter formato válido';
    }

    return errors;
  };

  // Função para salvar edições
  const handleSave = async () => {
    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setError('Por favor, corrija os erros no formulário');
      return;
    }

    try {
      setSaving(true);
      setError('');

      const response = await apiPut(`/api/v3/users/${userId}`, editForm);

      if (response.ok) {
        const updatedUser = await response.json();
        console.log('[USER_DETAILS] Usuário atualizado:', updatedUser.user);

        setUser(updatedUser.user);

        // Atualizar editForm com dados mais recentes
        setEditForm({
          full_name: updatedUser.user.full_name || '',
          email: updatedUser.user.email || '',
          role: updatedUser.user.role || 'assistente',
          hierarchyLevel: updatedUser.user.hierarchyLevel || updatedUser.user.hierarchy_level || 1
        });

        setEditing(false);
        setSuccess('✅ Usuário atualizado com sucesso!');

        // Limpar mensagem de sucesso após 4 segundos
        setTimeout(() => setSuccess(''), 4000);
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('[USER_DETAILS] Erro ao salvar:', error);
      setError(error.message || 'Erro ao salvar alterações');
    } finally {
      setSaving(false);
    }
  };

  // Função para excluir usuário
  const handleDelete = async () => {
    try {
      setDeleting(true);
      setError('');

      const response = await apiDelete(`/api/v3/users/${userId}`);

      if (response.ok) {
        // Redirecionar para lista de usuários após exclusão bem-sucedida
        navigate('/usuarios', {
          state: {
            message: `Usuário ${user.username} foi excluído com sucesso`,
            type: 'success'
          }
        });
      } else {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('[USER_DETAILS] Erro ao excluir:', error);
      setError(error.message || 'Erro ao excluir usuário');
      setShowDeleteModal(false);
    } finally {
      setDeleting(false);
    }
  };

  // Função para obter iniciais do usuário
  const getUserInitials = (fullName, username) => {
    if (!fullName || fullName.trim() === '') {
      return username?.charAt(0).toUpperCase() || 'U';
    }

    const nameParts = fullName.trim().split(' ').filter(part => part.length > 0);
    if (nameParts.length <= 1) {
      return fullName.substring(0, 2).toUpperCase();
    }

    return fullName.charAt(0).toUpperCase() + nameParts[nameParts.length - 1].charAt(0).toUpperCase();
  };

  if (loading) {
    return (
      <div className="user-details-page">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Carregando dados do usuário...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="user-details-page">
        <div className="error-container">
          <HiExclamation className="error-icon" />
          <h2>Usuário não encontrado</h2>
          <p>O usuário solicitado não foi encontrado ou você não tem permissão para visualizá-lo.</p>
          <Link to="/usuarios" className="btn btn-primary">
            <HiArrowLeft />
            Voltar para Usuários
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="user-details-page">
      {/* Hero Section - responsivo */}
      <div className="user-details-hero-section">
        <div className="hero-container">
          <div className="hero-content">
            <div className="hero-info">
              <div className="hero-icon">
                <HiUser />
              </div>
              <div className="hero-title">
                <h1>Detalhes do Usuário</h1>
                <p>Visualize e edite as informações do usuário</p>
              </div>
            </div>
            <div className="hero-actions">
              <Link to="/usuarios" className="back-link">
                <HiArrowLeft />
                Voltar para Usuários
              </Link>
              <div className="action-buttons">
              {!editing ? (
              <>
                <button
                  className="btn btn-secondary"
                  onClick={() => setEditing(true)}
                  title="Editar informações do usuário"
                >
                  <HiPencil />
                  Editar
                </button>
                <button
                  className="btn btn-danger-outline"
                  onClick={() => setShowDeleteModal(true)}
                  title="Excluir usuário permanentemente"
                >
                  <HiTrash />
                  Excluir
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setEditing(false);
                    setEditForm({
                      full_name: user.full_name || '',
                      email: user.email || '',
                      role: user.role || 'assistente',
                      hierarchyLevel: user.hierarchyLevel || 1
                    });
                    setError('');
                  }}
                  disabled={saving}
                  title="Cancelar edição"
                >
                  <HiX />
                  Cancelar
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleSave}
                  disabled={saving}
                  title="Salvar alterações"
                >
                  {saving ? (
                    <>
                      <div className="spinner"></div>
                      Salvando...
                    </>
                  ) : (
                    <>
                      <HiSave />
                      Salvar Alterações
                    </>
                  )}
                </button>
              </>
            )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Container principal */}
      <div className="users-container">

      {/* Messages */}
      {error && (
        <div className="alert alert-error">
          <HiExclamation />
          {error}
        </div>
      )}

      {success && (
        <div className="alert alert-success">
          <HiCheck />
          {success}
        </div>
      )}

      {/* User Profile */}
      <div className="user-profile-card">
        <div className="profile-header">
          <div className="user-avatar-section">
            <div className="user-avatar-large">
              {getUserInitials(user.full_name, user.username)}
            </div>
            {!editing && (
              <div className="avatar-status">
                <div className="status-indicator online"></div>
                <span className="status-text">Ativo</span>
              </div>
            )}
          </div>
          <div className="profile-info">
            {!editing ? (
              <>
                <div className="profile-name-section">
                  <h2>{user.full_name || user.username}</h2>
                  <p className="username">@{user.username}</p>
                </div>
                <div className="profile-badges">
                  <span className={`role-badge role-${getRoleDisplay(user.role, user.hierarchyLevel).color}`}>
                    <HiShieldCheck />
                    {getRoleDisplay(user.role, user.hierarchyLevel).label}
                    <span className="role-level">{getRoleDisplay(user.role, user.hierarchyLevel).level}</span>
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <label htmlFor="full_name">Nome Completo *</label>
                  <input
                    id="full_name"
                    type="text"
                    value={editForm.full_name}
                    onChange={(e) => setEditForm({...editForm, full_name: e.target.value})}
                    placeholder="Digite o nome completo"
                    className={!editForm.full_name?.trim() ? 'input-error' : ''}
                    required
                  />
                  {!editForm.full_name?.trim() && (
                    <span className="field-error">Nome completo é obrigatório</span>
                  )}
                </div>
                <p className="username">@{user.username}</p>
                <div className="form-group">
                  <label htmlFor="role">Nível de Acesso *</label>
                  <div className="select-wrapper">
                    <select
                      id="role"
                      value={editForm.role}
                      onChange={(e) => {
                        const role = e.target.value;
                        // Level BAIXO = mais poder (1=admin, 4=assistente)
                        let hierarchyLevel = 4;
                        if (role === 'admin') hierarchyLevel = 1;
                        else if (role === 'gerente') hierarchyLevel = 2;
                        else if (role === 'analista') hierarchyLevel = 3;

                        setEditForm({...editForm, role, hierarchyLevel});
                      }}
                      required
                    >
                      <option value="admin">🔴 Nível 1 - Administrador</option>
                      <option value="gerente">🔶 Nível 2 - Gerente</option>
                      <option value="analista">🔸 Nível 3 - Analista</option>
                      <option value="assistente">🔹 Nível 4 - Assistente</option>
                    </select>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="profile-details">
          <div className="detail-section">
            <h3><HiMail /> Informações de Contato</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <div className="detail-label">
                  <HiMail />
                  Endereço de Email
                </div>
                {!editing ? (
                  <div className="detail-value email-value">
                    <span>{user.email || `${user.username}@surf.com.br`}</span>
                    {!user.email && (
                      <span className="email-note">Email padrão gerado</span>
                    )}
                  </div>
                ) : (
                  <div className="form-group">
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({...editForm, email: e.target.value})}
                      placeholder="exemplo@surf.com.br"
                      className={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email) && editForm.email ? 'input-error' : ''}
                      required
                    />
                    {editForm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email) && (
                      <span className="field-error">Email deve ter formato válido</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="detail-section">
            <h3><HiUser /> Informações da Conta</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <div className="detail-label">
                  <HiUser />
                  Nome de Usuário
                </div>
                <div className="detail-value username-value">
                  <code>{user.username}</code>
                  <span className="value-note">Imutável</span>
                </div>
              </div>

              <div className="detail-item">
                <div className="detail-label">
                  <HiCalendar />
                  Data de Criação
                </div>
                <div className="detail-value">
                  {user.created_at ? (
                    <>
                      <span>{new Date(user.created_at).toLocaleDateString('pt-BR')}</span>
                      <span className="time-detail">{new Date(user.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </>
                  ) : 'N/A'}
                </div>
              </div>

              <div className="detail-item">
                <div className="detail-label">
                  <HiEye />
                  Último Acesso
                </div>
                <div className="detail-value">
                  {user.last_login ? (
                    <>
                      <span>{new Date(user.last_login).toLocaleDateString('pt-BR')}</span>
                      <span className="time-detail">{new Date(user.last_login).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    </>
                  ) : (
                    <span className="never-login">Nunca fez login</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Confirmação de Exclusão */}
      {showDeleteModal && (
        <div className="modal-overlay">
          <div className="modal delete-modal">
            <div className="modal-header">
              <h3>Confirmar Exclusão</h3>
              <button
                className="modal-close"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
              >
                <HiX />
              </button>
            </div>
            <div className="modal-content">
              <div className="delete-warning">
                <HiExclamation className="warning-icon" />
                <p>
                  Tem certeza de que deseja excluir o usuário <strong>{user.full_name || user.username}</strong>?
                </p>
                <p className="warning-text">
                  Esta ação é irreversível e removerá permanentemente o usuário do sistema.
                  Um log de auditoria será gerado para registro da operação.
                </p>
              </div>
            </div>
            <div className="modal-actions">
              <button
                className="btn btn-secondary"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
              >
                Cancelar
              </button>
              <button
                className="btn btn-danger"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <>
                    <div className="spinner"></div>
                    Excluindo...
                  </>
                ) : (
                  <>
                    <HiTrash />
                    Excluir Usuário
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      </div> {/* Fechar users-container */}
    </div>
  );
};

export default UserDetailsPage;