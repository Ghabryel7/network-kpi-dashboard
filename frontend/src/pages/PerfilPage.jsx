import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  HiUser,
  HiMail,
  HiClock,
  HiPencil,
  HiArrowLeft,
  HiCheck,
  HiX,
  HiShieldCheck,
  HiCalendar,
  HiKey,
  HiSave,
  HiExclamation
} from 'react-icons/hi';
import { useAuth } from '../contexts/AuthContext';
import { apiGet, apiPut } from '../utils/api';
import './PerfilPage.css';

const PerfilPage = () => {
  const navigate = useNavigate();
  const { user: authUser, refreshUserData } = useAuth();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [showPasswordSection, setShowPasswordSection] = useState(false);

  // Carregar dados do usuário logado
  useEffect(() => {
    const loadUserProfile = async () => {
      try {
        setLoading(true);
        console.log(`[PERFIL] Carregando perfil do usuário: ${authUser?.username}`);

        const response = await apiGet(`/api/v3/users/${authUser?.id}`);

        if (response.status === 401) {
          // Token expirado, redirecionar para login
          console.warn('[PERFIL] Token expirado, redirecionando para login');
          localStorage.removeItem('surf-token');
          navigate('/login');
          return;
        }

        if (response.ok) {
          const userData = await response.json();
          setUser(userData.user);
          setEditForm({
            full_name: userData.user.full_name || '',
            email: userData.user.email || '',
            current_password: '',
            new_password: '',
            confirm_password: ''
          });
        } else {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (error) {
        console.error('[PERFIL] Erro ao carregar perfil:', error);

        // Se for erro de autenticação, redirecionar para login
        if (error.message.includes('401')) {
          localStorage.removeItem('surf-token');
          navigate('/login');
          return;
        }

        setError('Erro ao carregar dados do perfil');
      } finally {
        setLoading(false);
      }
    };

    if (authUser?.id) {
      loadUserProfile();
    }
  }, [authUser, navigate]);

  // Função para obter nível hierárquico display
  const getRoleDisplay = (role, hierarchyLevel) => {
    const roleMap = {
      4: { label: 'Administrador', level: 'Nível 4', color: 'admin' },
      3: { label: 'Gerente', level: 'Nível 3', color: 'manager' },
      2: { label: 'Analista', level: 'Nível 2', color: 'analyst' },
      1: { label: 'Assistente', level: 'Nível 1', color: 'assistant' }
    };

    let level = hierarchyLevel;
    if (role === 'admin') level = 4;
    else if (role === 'gerente') level = 3;
    else if (role === 'analista') level = 2;
    else level = 1;

    return roleMap[level] || roleMap[1];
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

    // Validação de senha (se campos foram preenchidos)
    if (showPasswordSection) {
      if (editForm.new_password && !editForm.current_password) {
        errors.current_password = 'Digite sua senha atual';
      }

      if (editForm.new_password && editForm.new_password.length < 6) {
        errors.new_password = 'Nova senha deve ter pelo menos 6 caracteres';
      }

      if (editForm.new_password !== editForm.confirm_password) {
        errors.confirm_password = 'As senhas não coincidem';
      }
    }

    return errors;
  };

  // Handler para mudanças no formulário
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setEditForm(prev => ({ ...prev, [name]: value }));

    // Limpa erro do campo ao editar
    if (formErrors[name]) {
      setFormErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  // Handler para salvar alterações
  const handleSave = async () => {
    const errors = validateForm();

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setError('Por favor, corrija os erros no formulário');
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const updateData = {
        full_name: editForm.full_name,
        email: editForm.email
      };

      // Adiciona dados de senha se a seção estiver aberta e preenchida
      if (showPasswordSection && editForm.new_password) {
        updateData.current_password = editForm.current_password;
        updateData.new_password = editForm.new_password;
      }

      const response = await apiPut(`/api/v3/users/${user.id}`, updateData);

      if (response.status === 401) {
        // Token expirado durante a atualização
        console.warn('[PERFIL] Token expirado durante atualização, redirecionando para login');
        localStorage.removeItem('surf-token');
        navigate('/login');
        return;
      }

      if (response.ok) {
        const result = await response.json();
        setUser(result.user);
        setSuccess('Perfil atualizado com sucesso!');
        setEditing(false);
        setShowPasswordSection(false);

        // Limpa campos de senha
        setEditForm(prev => ({
          ...prev,
          current_password: '',
          new_password: '',
          confirm_password: ''
        }));

        // Atualiza contexto de autenticação
        if (refreshUserData) {
          await refreshUserData();
        }

        // Remove mensagem de sucesso após 3s
        setTimeout(() => setSuccess(''), 3000);
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao atualizar perfil');
      }
    } catch (error) {
      console.error('[PERFIL] Erro ao salvar:', error);
      setError(error.message || 'Erro ao salvar alterações');
    } finally {
      setSaving(false);
    }
  };

  // Handler para cancelar edição
  const handleCancel = () => {
    setEditForm({
      full_name: user.full_name || '',
      email: user.email || '',
      current_password: '',
      new_password: '',
      confirm_password: ''
    });
    setEditing(false);
    setShowPasswordSection(false);
    setFormErrors({});
    setError('');
  };

  // Obter iniciais do usuário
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

  // Formatação de data
  const formatDate = (dateString) => {
    if (!dateString) return 'Não disponível';
    return new Date(dateString).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <div className="perfil-page">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Carregando perfil...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="perfil-page">
        <div className="error-container">
          <HiExclamation className="error-icon" />
          <h2>Erro ao Carregar Perfil</h2>
          <p>Não foi possível carregar os dados do seu perfil.</p>
          <button onClick={() => navigate('/')} className="btn-primary">
            Voltar para Home
          </button>
        </div>
      </div>
    );
  }

  const roleDisplay = getRoleDisplay(user.role, user.hierarchyLevel);

  return (
    <div className="perfil-page">
      {/* Hero Section - Header */}
      <div className="perfil-hero-section">
        <div className="hero-container">
          <div className="hero-content">
            <div className="hero-info">
              <div className="hero-icon">
                <HiUser />
              </div>
              <div className="hero-title">
                <h1>Meu Perfil</h1>
                <p>Gerencie suas informações pessoais e configurações</p>
              </div>
            </div>
            <div className="hero-actions">
              {!editing ? (
                <button onClick={() => setEditing(true)} className="btn-primary">
                  <HiPencil />
                  <span>Editar Perfil</span>
                </button>
              ) : (
                <div className="edit-actions">
                  <button onClick={handleCancel} className="btn-secondary" disabled={saving}>
                    <HiX />
                    <span>Cancelar</span>
                  </button>
                  <button onClick={handleSave} className="btn-success" disabled={saving}>
                    {saving ? (
                      <>
                        <div className="spinner-small"></div>
                        <span>Salvando...</span>
                      </>
                    ) : (
                      <>
                        <HiSave />
                        <span>Salvar</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Container Principal */}
      <div className="page-container">
        {/* Mensagens de sucesso/erro */}
        {success && (
          <div className="alert alert-success">
            <HiCheck />
            <span>{success}</span>
          </div>
        )}
        {error && (
          <div className="alert alert-error">
            <HiExclamation />
            <span>{error}</span>
          </div>
        )}

        <div className="perfil-content">

        {/* Card de Informações Pessoais */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Informações Pessoais</h3>
            {!editing && (
              <button onClick={() => setEditing(true)} className="btn-link">
                <HiPencil /> Editar
              </button>
            )}
          </div>

          <div className="card-content">
            <div className="form-grid">
              {/* Nome Completo */}
              <div className="form-group">
                <label htmlFor="full_name">
                  <HiUser />
                  <span>Nome Completo</span>
                  {editing && <span className="required">*</span>}
                </label>
                {editing ? (
                  <>
                    <input
                      type="text"
                      id="full_name"
                      name="full_name"
                      value={editForm.full_name}
                      onChange={handleInputChange}
                      className={formErrors.full_name ? 'error' : ''}
                      placeholder="Digite seu nome completo"
                    />
                    {formErrors.full_name && (
                      <span className="error-message">{formErrors.full_name}</span>
                    )}
                  </>
                ) : (
                  <p className="info-value">{user.full_name || 'Não informado'}</p>
                )}
              </div>

              {/* Email */}
              <div className="form-group">
                <label htmlFor="email">
                  <HiMail />
                  <span>Email</span>
                  {editing && <span className="required">*</span>}
                </label>
                {editing ? (
                  <>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      value={editForm.email}
                      onChange={handleInputChange}
                      className={formErrors.email ? 'error' : ''}
                      placeholder="seu.email@exemplo.com"
                    />
                    {formErrors.email && (
                      <span className="error-message">{formErrors.email}</span>
                    )}
                  </>
                ) : (
                  <p className="info-value">{user.email || 'Não informado'}</p>
                )}
              </div>

              {/* Username (read-only) */}
              <div className="form-group">
                <label>
                  <HiUser />
                  <span>Nome de Usuário</span>
                </label>
                <p className="info-value username-display">{user.username}</p>
              </div>

              {/* Role (read-only) */}
              <div className="form-group">
                <label>
                  <HiShieldCheck />
                  <span>Nível de Acesso</span>
                </label>
                <div className={`role-badge-inline role-${roleDisplay.color}`}>
                  {roleDisplay.label} ({roleDisplay.level})
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card de Alteração de Senha */}
        {editing && (
          <div className="profile-card">
            <div className="card-header">
              <h3>Alterar Senha</h3>
              <button
                onClick={() => setShowPasswordSection(!showPasswordSection)}
                className="btn-link"
              >
                {showPasswordSection ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>

            {showPasswordSection && (
              <div className="card-content">
                <div className="form-grid">
                  {/* Senha Atual */}
                  <div className="form-group">
                    <label htmlFor="current_password">
                      <HiKey />
                      <span>Senha Atual</span>
                      {editForm.new_password && <span className="required">*</span>}
                    </label>
                    <input
                      type="password"
                      id="current_password"
                      name="current_password"
                      value={editForm.current_password}
                      onChange={handleInputChange}
                      className={formErrors.current_password ? 'error' : ''}
                      placeholder="Digite sua senha atual"
                    />
                    {formErrors.current_password && (
                      <span className="error-message">{formErrors.current_password}</span>
                    )}
                  </div>

                  {/* Nova Senha */}
                  <div className="form-group">
                    <label htmlFor="new_password">
                      <HiKey />
                      <span>Nova Senha</span>
                    </label>
                    <input
                      type="password"
                      id="new_password"
                      name="new_password"
                      value={editForm.new_password}
                      onChange={handleInputChange}
                      className={formErrors.new_password ? 'error' : ''}
                      placeholder="Digite a nova senha (min. 6 caracteres)"
                    />
                    {formErrors.new_password && (
                      <span className="error-message">{formErrors.new_password}</span>
                    )}
                  </div>

                  {/* Confirmar Nova Senha */}
                  <div className="form-group">
                    <label htmlFor="confirm_password">
                      <HiKey />
                      <span>Confirmar Nova Senha</span>
                    </label>
                    <input
                      type="password"
                      id="confirm_password"
                      name="confirm_password"
                      value={editForm.confirm_password}
                      onChange={handleInputChange}
                      className={formErrors.confirm_password ? 'error' : ''}
                      placeholder="Digite a nova senha novamente"
                    />
                    {formErrors.confirm_password && (
                      <span className="error-message">{formErrors.confirm_password}</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Card de Informações de Sistema */}
        <div className="profile-card">
          <div className="card-header">
            <h3>Informações da Conta</h3>
          </div>

          <div className="card-content">
            <div className="info-grid">
              <div className="info-item">
                <div className="info-label">
                  <HiCalendar />
                  <span>Cadastrado em</span>
                </div>
                <p className="info-value">{formatDate(user.created_at)}</p>
              </div>

              <div className="info-item">
                <div className="info-label">
                  <HiClock />
                  <span>Último acesso</span>
                </div>
                <p className="info-value">{formatDate(user.last_login)}</p>
              </div>

              <div className="info-item">
                <div className="info-label">
                  <HiShieldCheck />
                  <span>Status da conta</span>
                </div>
                <div className="status-badge active">
                  <HiCheck />
                  <span>Ativa</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};

export default PerfilPage;