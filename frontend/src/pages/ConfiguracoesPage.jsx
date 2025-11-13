import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HiCog,
  HiBell,
  HiMoon,
  HiSun,
  HiGlobe,
  HiShieldCheck,
  HiRefresh,
  HiCheck,
  HiX
} from 'react-icons/hi';
import { useAuth } from '../contexts/AuthContext';
import './ConfiguracoesPage.css';

const ConfiguracoesPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Estados das configurações
  const [settings, setSettings] = useState({
    notifications: {
      email: true,
      push: false,
      systemAlerts: true,
      performanceAlerts: true
    },
    appearance: {
      theme: 'light',
      compactMode: false,
      showAnimations: true
    },
    language: 'pt-BR',
    autoRefresh: {
      enabled: true,
      interval: 30 // segundos
    }
  });

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');

  // Handler para mudanças nas configurações
  const handleToggle = (category, key) => {
    setSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [key]: !prev[category][key]
      }
    }));
  };

  const handleSelectChange = (category, key, value) => {
    setSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [key]: value
      }
    }));
  };

  const handleLanguageChange = (value) => {
    setSettings(prev => ({
      ...prev,
      language: value
    }));
  };

  // Salvar configurações
  const handleSave = async () => {
    setSaving(true);

    // Simular salvamento (aqui você faria a chamada à API)
    setTimeout(() => {
      localStorage.setItem('userSettings', JSON.stringify(settings));
      setSuccess('Configurações salvas com sucesso!');
      setSaving(false);

      setTimeout(() => setSuccess(''), 3000);
    }, 1000);
  };

  return (
    <div className="configuracoes-page">
      {/* Hero Section */}
      <div className="config-hero-section">
        <div className="hero-container">
          <div className="hero-content">
            <div className="hero-info">
              <div className="hero-icon">
                <HiCog />
              </div>
              <div className="hero-title">
                <h1>Configurações</h1>
                <p>Personalize sua experiência no Dashboard de Desempenho</p>
              </div>
            </div>
            <div className="hero-actions">
              <button onClick={handleSave} className="btn-primary" disabled={saving}>
                {saving ? (
                  <>
                    <div className="spinner-small"></div>
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <HiCheck />
                    <span>Salvar Alterações</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Container Principal */}
      <div className="page-container">
        {/* Mensagem de sucesso */}
        {success && (
          <div className="alert alert-success">
            <HiCheck />
            <span>{success}</span>
          </div>
        )}

        <div className="config-content">
          {/* Notificações */}
          <div className="config-card">
            <div className="card-header">
              <div className="card-header-info">
                <HiBell className="card-icon" />
                <div>
                  <h3>Notificações</h3>
                  <p>Gerencie como você recebe alertas e atualizações</p>
                </div>
              </div>
            </div>
            <div className="card-content">
              <div className="config-item">
                <div className="config-item-info">
                  <h4>Notificações por Email</h4>
                  <p>Receba alertas importantes por email</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={settings.notifications.email}
                    onChange={() => handleToggle('notifications', 'email')}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              <div className="config-item">
                <div className="config-item-info">
                  <h4>Notificações Push</h4>
                  <p>Receba notificações em tempo real no navegador</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={settings.notifications.push}
                    onChange={() => handleToggle('notifications', 'push')}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              <div className="config-item">
                <div className="config-item-info">
                  <h4>Alertas de Sistema</h4>
                  <p>Notificações sobre status dos sistemas (JSCP, USSD, etc.)</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={settings.notifications.systemAlerts}
                    onChange={() => handleToggle('notifications', 'systemAlerts')}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              <div className="config-item">
                <div className="config-item-info">
                  <h4>Alertas de Performance</h4>
                  <p>Notificações sobre degradação de performance</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={settings.notifications.performanceAlerts}
                    onChange={() => handleToggle('notifications', 'performanceAlerts')}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>
            </div>
          </div>

          {/* Aparência */}
          <div className="config-card">
            <div className="card-header">
              <div className="card-header-info">
                {settings.appearance.theme === 'light' ? (
                  <HiSun className="card-icon" />
                ) : (
                  <HiMoon className="card-icon" />
                )}
                <div>
                  <h3>Aparência</h3>
                  <p>Personalize a interface do dashboard</p>
                </div>
              </div>
            </div>
            <div className="card-content">
              <div className="config-item">
                <div className="config-item-info">
                  <h4>Tema</h4>
                  <p>Escolha entre modo claro ou escuro</p>
                </div>
                <select
                  value={settings.appearance.theme}
                  onChange={(e) => handleSelectChange('appearance', 'theme', e.target.value)}
                  className="config-select"
                >
                  <option value="light">Claro</option>
                  <option value="dark">Escuro</option>
                  <option value="auto">Automático</option>
                </select>
              </div>

              <div className="config-item">
                <div className="config-item-info">
                  <h4>Modo Compacto</h4>
                  <p>Reduz o espaçamento para exibir mais informações</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={settings.appearance.compactMode}
                    onChange={() => handleToggle('appearance', 'compactMode')}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              <div className="config-item">
                <div className="config-item-info">
                  <h4>Animações</h4>
                  <p>Ative ou desative animações da interface</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={settings.appearance.showAnimations}
                    onChange={() => handleToggle('appearance', 'showAnimations')}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>
            </div>
          </div>

          {/* Idioma e Região */}
          <div className="config-card">
            <div className="card-header">
              <div className="card-header-info">
                <HiGlobe className="card-icon" />
                <div>
                  <h3>Idioma e Região</h3>
                  <p>Configure o idioma e formato de dados</p>
                </div>
              </div>
            </div>
            <div className="card-content">
              <div className="config-item">
                <div className="config-item-info">
                  <h4>Idioma</h4>
                  <p>Idioma da interface do dashboard</p>
                </div>
                <select
                  value={settings.language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="config-select"
                >
                  <option value="pt-BR">Português (Brasil)</option>
                  <option value="en-US">English (US)</option>
                  <option value="es-ES">Español</option>
                </select>
              </div>
            </div>
          </div>

          {/* Atualização Automática */}
          <div className="config-card">
            <div className="card-header">
              <div className="card-header-info">
                <HiRefresh className="card-icon" />
                <div>
                  <h3>Atualização Automática</h3>
                  <p>Configure o intervalo de atualização dos dados</p>
                </div>
              </div>
            </div>
            <div className="card-content">
              <div className="config-item">
                <div className="config-item-info">
                  <h4>Atualização Automática</h4>
                  <p>Recarrega os dados automaticamente em segundo plano</p>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={settings.autoRefresh.enabled}
                    onChange={() => handleToggle('autoRefresh', 'enabled')}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>

              {settings.autoRefresh.enabled && (
                <div className="config-item">
                  <div className="config-item-info">
                    <h4>Intervalo de Atualização</h4>
                    <p>Tempo entre cada atualização automática</p>
                  </div>
                  <select
                    value={settings.autoRefresh.interval}
                    onChange={(e) => handleSelectChange('autoRefresh', 'interval', parseInt(e.target.value))}
                    className="config-select"
                  >
                    <option value="15">15 segundos</option>
                    <option value="30">30 segundos</option>
                    <option value="60">1 minuto</option>
                    <option value="300">5 minutos</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Segurança */}
          {user?.role === 'admin' && (
            <div className="config-card">
              <div className="card-header">
                <div className="card-header-info">
                  <HiShieldCheck className="card-icon" />
                  <div>
                    <h3>Segurança</h3>
                    <p>Configurações de segurança da conta</p>
                  </div>
                </div>
              </div>
              <div className="card-content">
                <div className="config-item">
                  <div className="config-item-info">
                    <h4>Alterar Senha</h4>
                    <p>Atualize sua senha de acesso</p>
                  </div>
                  <button
                    onClick={() => navigate('/perfil')}
                    className="btn-secondary-small"
                  >
                    Ir para Perfil
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConfiguracoesPage;