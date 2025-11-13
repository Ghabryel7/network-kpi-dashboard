import { useState, useEffect } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { 
  HiHome, 
  HiChartBar, 
  HiCog, 
  HiChartPie, 
  HiDocumentReport, 
  HiMenu,
  HiQuestionMarkCircle,
  HiLogout,
  HiUserGroup,
  HiChevronDown,
  HiChevronRight,
  HiServer,
  HiRefresh,
  HiChevronLeft,
  HiExclamation,
  HiCheckCircle,
  HiBan
} from 'react-icons/hi';
import { usePermissions } from '../contexts/PermissionsContext';
import { apiGet } from '../utils/api.js';
import './Layout.css';
import { getUserInitials, getDisplayName, getShortDisplayName, getRoleDisplayName } from '../utils/userUtils';

const Layout = ({ user, onLogout }) => {
  const { hasPermission } = usePermissions();
  const location = useLocation();
  const navigate = useNavigate();

  // DEBUG TEMPORÁRIO - para verificar dados do usuário
  console.log('Layout - Dados do usuário:', {
    username: user?.username,
    full_name: user?.full_name,
    role: user?.role,
    hierarchyLevel: user?.hierarchyLevel,
    initials: getUserInitials(user?.full_name, user?.username),
    roleDisplay: getRoleDisplayName(user?.role, user?.hierarchyLevel)
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true); // Iniciar fechada
  
  // Estado para controlar a segunda barra lateral (submenu Dashboard)
  const [isDashboardSubmenuOpen, setIsDashboardSubmenuOpen] = useState(false);
  const [availableSystems, setAvailableSystems] = useState([]);
  const [systemsLoading, setSystemsLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  
  const canManageUsers = () => user?.role === 'admin' || hasPermission('manage_users');
  
  // Check if we're in a specific system dashboard
  const currentSystemMatch = location.pathname.match(/^\/dashboard\/(.+)$/);
  const currentSystem = currentSystemMatch ? String(currentSystemMatch[1]).toUpperCase() : null;

  // Fechar o submenu quando a rota mudar (exceto mudanças dentro do dashboard)
  useEffect(() => {
    if (!location.pathname.startsWith('/dashboard/')) {
      setIsDashboardSubmenuOpen(false);
    }
  }, [location.pathname]);

  // Função para carregar sistemas disponíveis
  const loadAvailableSystems = async () => {
    try {
      setSystemsLoading(true);
      console.log('[LAYOUT] Carregando sistemas disponíveis...');
      
      const response = await apiGet('/api/dashboard/systems');
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.systems) {
          setAvailableSystems(data.systems);
          setLastUpdate(new Date());
          console.log(`[LAYOUT] Carregados ${data.systems.length} sistemas`);
        } else {
          throw new Error('Formato de resposta inválido da API');
        }
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('[LAYOUT] Erro ao carregar sistemas:', error);
      setAvailableSystems([]);
    } finally {
      setSystemsLoading(false);
    }
  };

  // Função para alternar o submenu do dashboard
  const handleDashboardToggle = async (e) => {
    e.preventDefault();
    console.log(`[LAYOUT] Toggle do submenu dashboard - estado atual: ${isDashboardSubmenuOpen}`);
    
    if (!isDashboardSubmenuOpen) {
      // Se está abrindo, carrega os sistemas
      await loadAvailableSystems();
    }
    
    setIsDashboardSubmenuOpen(!isDashboardSubmenuOpen);
  };

  // Função para selecionar um sistema do submenu
  const handleSystemSelect = (systemId) => {
    console.log(`[LAYOUT] Sistema selecionado: ${systemId}`);
    setIsDashboardSubmenuOpen(false); // Fecha o submenu
    navigate(`/dashboard/${systemId}`);
  };

  // Função para obter ícone do sistema
  const getSystemIcon = (systemName) => {
    const icons = {
      jscp: HiCog,
      ussd: HiServer,
      mpu: HiChartBar,
      jmg: HiServer,
      pgw: HiServer
    };
    return icons[systemName] || HiServer;
  };

  // Função para obter status de redundância
  const getRedundancyStatusIcon = (status) => {
    switch (status) {
      case 'redundant':
        return <HiCheckCircle className="status-icon redundant" title="Redundante - Ambos os nodes ativos" />;
      case 'single':
        return <HiExclamation className="status-icon single" title="Single-node - Apenas um node ativo" />;
      case 'down':
        return <HiBan className="status-icon down" title="Sistema inativo" />;
      default:
        return <HiExclamation className="status-icon unknown" title="Status desconhecido" />;
    }
  };

  const getRedundancyStatusText = (status) => {
    switch (status) {
      case 'redundant': return 'Redundante';
      case 'single': return 'Single Node';
      case 'down': return 'Inativo';
      default: return 'Desconhecido';
    }
  };

  return (
    <div className={`app-layout ${isSidebarCollapsed ? 'collapsed' : ''}`}>
      <nav className="sidebar">
        <div className="sidebar-header">
          <span className="sidebar-logo-text">SURF</span>
          <div className="header-actions">
            <button className="menu-toggle-btn" onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}>
              <HiMenu />
            </button>
          </div>
        </div>
        
        <ul className="sidebar-menu">
          <li><NavLink to="/" className="menu-item" end><span className="menu-icon"><HiHome /></span><span className="menu-text">Home</span></NavLink></li>
          {/* Dashboard - Submenu Toggle */}
          <li>
            <button 
              onClick={handleDashboardToggle} 
              className={`menu-item menu-button ${isDashboardSubmenuOpen ? 'active' : ''} ${currentSystem ? 'active-system' : ''}`}
            >
              <span className="menu-icon"><HiChartBar /></span>
              <span className="menu-text">
                {currentSystem ? `Dashboard • ${currentSystem}` : 'Dashboard'}
              </span>
              <span className="menu-arrow">
                {isDashboardSubmenuOpen ? <HiChevronDown /> : <HiChevronRight />}
              </span>
            </button>
          </li>
          
          {/* Análise - PowerBI Editor */}
          <li>
            <NavLink to="/elementos" className="menu-item">
              <span className="menu-icon"><HiChartPie /></span>
              <span className="menu-text">Análise</span>
            </NavLink>
          </li>

          {canManageUsers() && (
            <li><NavLink to="/usuarios" className="menu-item"><span className="menu-icon"><HiUserGroup /></span><span className="menu-text">Usuários</span></NavLink></li>
          )}
        </ul>

        <div className="sidebar-footer">
          <Link
            to="/perfil"
            className="user-info-link"
            onClick={(e) => {
              console.log('[LAYOUT] Clique no perfil detectado - navegando para /perfil');
            }}
          >
            <div className="user-info">
              <div className="user-avatar">
                {(() => {
                  // Teste inline da função
                  const fullName = user?.full_name;
                  const username = user?.username;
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
                <span className="user-name">
                  {user?.full_name && user.full_name.trim() !== '' && user.full_name !== user?.username
                    ? user.full_name
                    : user?.username || 'Usuário'}
                </span>
              </div>
            </div>
          </Link>
          <div className="sidebar-footer-actions">
            <NavLink to="/configuracoes" className="footer-icon-btn" title="Configurações">
              <HiCog />
            </NavLink>
            <NavLink to="/ajuda" className="footer-icon-btn" title="Ajuda">
              <HiQuestionMarkCircle />
            </NavLink>
            <button onClick={onLogout} className="footer-icon-btn logout-btn" title="Sair">
              <HiLogout />
            </button>
          </div>
        </div>
      </nav>
      
      {/* Segunda barra lateral - Submenu de Dashboard */}
      {isDashboardSubmenuOpen && (
        <div className="dashboard-submenu">
          <div className="submenu-header">
            <div className="header-content">
              <h3>Sistemas Disponíveis</h3>
              <div className="header-actions">
                <button 
                  onClick={() => loadAvailableSystems()}
                  className="refresh-btn"
                  disabled={systemsLoading}
                  title="Atualizar lista de sistemas"
                >
                  <HiRefresh className={systemsLoading ? 'spinning' : ''} />
                </button>
                <button
                  onClick={() => setIsDashboardSubmenuOpen(false)}
                  className="close-btn"
                  title="Fechar submenu"
                >
                  <HiChevronLeft />
                </button>
              </div>
            </div>
            
            {lastUpdate && (
              <div className="last-update">
                <span>Atualizado: {lastUpdate.toLocaleTimeString('pt-BR')}</span>
              </div>
            )}
          </div>

          <div className="submenu-content">
            {systemsLoading ? (
              <div className="loading-state">
                <div className="loading-spinner"></div>
                <span>Carregando sistemas...</span>
              </div>
            ) : availableSystems.length > 0 ? (
              <div className="systems-list">
                {availableSystems.map((system) => {
                  const SystemIcon = getSystemIcon(system.name);
                  const isSelected = currentSystem?.toLowerCase() === system.name;
                  
                  return (
                    <div
                      key={system.name}
                      className={`system-item ${isSelected ? 'selected active-system' : ''} ${system.status}`}
                      onClick={() => handleSystemSelect(system.name)}
                    >
                      <div className="system-main">
                        <div className="system-icon">
                          <SystemIcon />
                        </div>
                        
                        <div className="system-info">
                          <div className="system-name">
                            {system.name ? String(system.name).toUpperCase() : (system.displayName || 'SISTEMA')}
                          </div>
                        </div>

                        <div className="system-status">
                          {getRedundancyStatusIcon(system.redundancy_status)}
                        </div>
                      </div>

                      <div className="system-details">
                        <div className="redundancy-info">
                          <span className="redundancy-label">
                            {getRedundancyStatusText(system.redundancy_status)}
                          </span>
                        </div>

                        {/* Node Status Indicators */}
                        {system.nodes && (
                          <div className="node-indicators">
                            {system.nodes.map((nodeInfo, index) => {
                              const nodeId = nodeInfo.node || nodeInfo;
                              return (
                                <div 
                                  key={`${system.name}-${nodeId}-${index}`}
                                  className="node-indicator active"
                                  title={`${String(nodeId).toUpperCase()}: Configurado`}
                                >
                                  <span className="node-label">{String(nodeId).replace('node-', '').toUpperCase()}</span>
                                  <span className="node-dot active"></span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <HiServer className="empty-icon" />
                <h3>Nenhum Sistema Encontrado</h3>
                <p>Não há dados de sistemas disponíveis no momento.</p>
                <button onClick={() => loadAvailableSystems()} className="retry-btn">
                  Tentar Novamente
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      
      <main className={`main-content ${isDashboardSubmenuOpen ? 'with-submenu' : ''}`}>
        <div className="content-wrapper">
          <Outlet /> 
        </div>
      </main>
    </div>
  );
};

export default Layout;