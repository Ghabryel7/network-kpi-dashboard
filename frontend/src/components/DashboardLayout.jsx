import { useState, useEffect, useRef } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
// Optimized imports for tree shaking
import { 
  HiChartBar, 
  HiCog, 
  HiServer, 
  HiRefresh,
  HiChevronRight,
  HiChevronLeft,
  HiExclamation,
  HiCheckCircle,
  HiBan
} from 'react-icons/hi';
import { apiGet } from '../utils/api.js';
import './DashboardLayout.css';

const DashboardLayout = () => {
  const navigate = useNavigate();
  const { systemName } = useParams();
  const sidebarRef = useRef(null);
  
  // Show system sidebar only when needed for selection or when a system is selected  
  const showSystemSidebar = true; // Always render but control via CSS classes
  
  // State for sidebar and system data
  // Show sidebar only on main dashboard page (/dashboard) for system selection
  const isOnMainDashboard = !systemName;
  const [isSystemSidebarOpen, setIsSystemSidebarOpen] = useState(false); // Start closed, let useEffect control
  const [manualToggleOverride, setManualToggleOverride] = useState(false); // Track manual user toggles
  const [availableSystems, setAvailableSystems] = useState([]);
  const [systemsLoading, setSystemsLoading] = useState(true);
  const [selectedSystem, setSelectedSystem] = useState(systemName || null);
  const [lastUpdate, setLastUpdate] = useState(null);

  // Load available systems on dashboard mount
  useEffect(() => {
    loadAvailableSystems();
  }, []);

  // Initialize sidebar state based on current route (only if not manually overridden)
  useEffect(() => {
    // Only auto-control sidebar state on route changes if there's no manual override
    if (!manualToggleOverride) {
      const shouldShowSidebar = !systemName;
      setIsSystemSidebarOpen(shouldShowSidebar);
      console.log(`[DASHBOARD LAYOUT] Auto route changed - systemName: ${systemName}, shouldShowSidebar: ${shouldShowSidebar}`);
    } else {
      console.log(`[DASHBOARD LAYOUT] Manual override active - preserving user choice for systemName: ${systemName}`);
    }
  }, [systemName]); // Only depend on systemName, not manualToggleOverride to avoid loops

  // Update selected system when URL changes
  useEffect(() => {
    if (systemName !== selectedSystem) {
      setSelectedSystem(systemName || null);
    }
  }, [systemName, selectedSystem]);

  // Handle responsive sidebar behavior (respect manual override)
  useEffect(() => {
    const handleResize = () => {
      console.log(`[DASHBOARD LAYOUT] Window resized: ${window.innerWidth}px`);
      if (window.innerWidth <= 768) {
        console.log(`[DASHBOARD LAYOUT] Mobile mode - closing sidebar and resetting override`);
        setIsSystemSidebarOpen(false);
        // Reset manual override on mobile to allow proper mobile behavior
        setManualToggleOverride(false);
      }
      // On desktop, preserve manual state - don't auto-change
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []); // Remove dependencies to avoid re-running

  // Handle clicking outside sidebar on mobile
  useEffect(() => {
    const handleClickOutside = (event) => {
      // Only close on mobile, and only if we're on main dashboard (system selection)
      if (window.innerWidth <= 768 && 
          !systemName && // Only on main dashboard
          sidebarRef.current && 
          !sidebarRef.current.contains(event.target) && 
          isSystemSidebarOpen) {
        setIsSystemSidebarOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSystemSidebarOpen, systemName]);

  const loadAvailableSystems = async () => {
    try {
      setSystemsLoading(true);
      console.log('[DASHBOARD LAYOUT] Loading available systems...');
      
      // FASE 3: Use nova API v3.0 para listar sistemas disponíveis
      const response = await apiGet('/api/dashboard/systems');
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.systems) {
          setAvailableSystems(data.systems);
          setLastUpdate(new Date());
          console.log(`[DASHBOARD LAYOUT] Loaded ${data.systems.length} systems`);
        } else {
          throw new Error('Invalid API response format');
        }
      } else {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      console.error('[DASHBOARD LAYOUT] Error loading systems:', error);
      setAvailableSystems([]);
    } finally {
      setSystemsLoading(false);
    }
  };

  const handleSystemSelect = (systemId) => {
    console.log(`[DASHBOARD LAYOUT] System selected: ${systemId}`);
    console.log(`[DASHBOARD LAYOUT] Current sidebar state: ${isSystemSidebarOpen}, override: ${manualToggleOverride}`);
    setSelectedSystem(systemId);
    
    // Only reset manual override if sidebar is open (user expects auto-close)
    // If sidebar is closed manually, preserve that choice
    if (isSystemSidebarOpen) {
      setManualToggleOverride(false);
      console.log(`[DASHBOARD LAYOUT] Resetting override for auto-close behavior`);
    }
    
    navigate(`/dashboard/${systemId}`);
    console.log(`[DASHBOARD LAYOUT] Navigating to: /dashboard/${systemId}`);
  };

  const handleRefreshSystems = () => {
    console.log('[DASHBOARD LAYOUT] Refreshing systems list...');
    loadAvailableSystems();
  };

  const handleManualToggle = () => {
    console.log(`[DASHBOARD LAYOUT] Manual toggle clicked - current state: ${isSystemSidebarOpen}, current override: ${manualToggleOverride}`);
    
    // Toggle the sidebar state
    const newState = !isSystemSidebarOpen;
    setIsSystemSidebarOpen(newState);
    
    // Always activate manual override when user clicks the button
    if (!manualToggleOverride) {
      setManualToggleOverride(true);
      console.log(`[DASHBOARD LAYOUT] Manual override activated`);
    }
    
    console.log(`[DASHBOARD LAYOUT] Manual toggle complete - new sidebar state: ${newState}`);
  };

  const getSystemIcon = (systemName) => {
    const icons = {
      jscp: HiCog,
      ussd: HiServer,
      mpu: HiChartBar,
      jmg: HiServer
    };
    return icons[systemName] || HiServer;
  };

  const getSystemDisplayName = (systemName) => {
    return systemName ? systemName.toUpperCase() : 'SISTEMA';
  };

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
    <div className="dashboard-layout">
      {/* Mobile overlay */}
      {isSystemSidebarOpen && window.innerWidth <= 768 && (
        <div className="mobile-overlay" onClick={() => setIsSystemSidebarOpen(false)} />
      )}
      
      {/* System Sidebar - appears on dashboard for system selection */}
      <div ref={sidebarRef} className={`system-sidebar ${isSystemSidebarOpen ? 'open' : 'collapsed'}`}>
        <div className="system-sidebar-header">
          <div className="header-content">
            <h2>Sistemas Monitorados</h2>
            <div className="header-actions">
              <button 
                onClick={handleRefreshSystems}
                className="refresh-btn"
                disabled={systemsLoading}
                title="Atualizar lista de sistemas"
              >
                <HiRefresh className={systemsLoading ? 'spinning' : ''} />
              </button>
              <button
                onClick={handleManualToggle}
                className="collapse-btn"
                title={isSystemSidebarOpen ? 'Recolher sidebar' : 'Expandir sidebar'}
              >
                {isSystemSidebarOpen ? <HiChevronLeft /> : <HiChevronRight />}
              </button>
            </div>
          </div>
          
          {lastUpdate && (
            <div className="last-update">
              <span>Atualizado: {lastUpdate.toLocaleTimeString('pt-BR')}</span>
            </div>
          )}
        </div>

        <div className="system-list">
          {systemsLoading ? (
            <div className="loading-state">
              <div className="loading-spinner"></div>
              <span>Carregando sistemas...</span>
            </div>
          ) : availableSystems.length > 0 ? (
            <>
              {/* Systems List */}
              {availableSystems.map((system) => {
                const SystemIcon = getSystemIcon(system.id);
                const isSelected = selectedSystem === system.id;
                
                return (
                  <div
                    key={system.id}
                    className={`system-item ${isSelected ? 'selected active-system' : ''} ${system.status}`}
                    onClick={() => handleSystemSelect(system.id)}
                  >
                    <div className="system-main">
                      <div className="system-icon">
                        <SystemIcon />
                      </div>
                      
                      <div className="system-info">
                        <div className="system-name">
                          {system.id ? system.id.toUpperCase() : 'SISTEMA'}
                        </div>
                      </div>

                      <div className="system-status">
                        {getRedundancyStatusIcon(system.redundancy_status)}
                      </div>
                    </div>

                    {isSystemSidebarOpen && (
                      <div className="system-details">
                        <div className="redundancy-info">
                          <span className="redundancy-label">
                            {getRedundancyStatusText(system.redundancy_status)}
                          </span>
                        </div>

                        {/* Node Status Indicators */}
                        <div className="node-indicators">
                          {system.nodes && system.nodes.map((nodeId) => (
                            <div 
                              key={`${system.id}-${nodeId}`}
                              className={`node-indicator active`}
                              title={`${nodeId.toUpperCase()}: Configurado`}
                            >
                              <span className="node-label">{nodeId.replace('node-', '').toUpperCase()}</span>
                              <span className={`node-dot active`}></span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          ) : (
            <div className="empty-state">
              <HiServer className="empty-icon" />
              <h3>Nenhum Sistema Encontrado</h3>
              <p>Não há dados de sistemas disponíveis no momento.</p>
              <button onClick={handleRefreshSystems} className="retry-btn">
                Tentar Novamente
              </button>
            </div>
          )}
        </div>

        {/* Summary Footer */}
        {isSystemSidebarOpen && availableSystems.length > 0 && (
          <div className="systems-summary">
            <div className="summary-stats">
              <div className="stat">
                <span className="stat-value">{availableSystems.filter(s => s.status === 'active').length}</span>
                <span className="stat-label">Ativos</span>
              </div>
              <div className="stat">
                <span className="stat-value">{availableSystems.filter(s => s.redundancy_status === 'redundant').length}</span>
                <span className="stat-label">Redundantes</span>
              </div>
              <div className="stat">
                <span className="stat-value">{availableSystems.length * 1000}</span>
                <span className="stat-label">Métricas</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className={`dashboard-content ${showSystemSidebar && isSystemSidebarOpen ? 'with-sidebar' : 'full-width'}`}>
        {/* System selector removed - now integrated with main sidebar Dashboard button */}

        {/* Content rendered by router */}
        <Outlet context={{ 
          selectedSystem,
          availableSystems,
          onSystemSelect: handleSystemSelect,
          onRefresh: loadAvailableSystems
        }} />
      </div>
    </div>
  );
};

export default DashboardLayout;