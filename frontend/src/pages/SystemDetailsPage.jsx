import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import { 
  HiRefresh, 
  HiCog, 
  HiChartBar, 
  HiExclamation,
  HiCheckCircle,
  HiClock,
  HiServer,
  HiDatabase,
  HiLightningBolt,
  HiPhone,
  HiGlobeAlt,
  HiBadgeCheck
} from 'react-icons/hi';
import { apiGet } from '../utils/api.js';
import ComparisonChart from '../components/ComparisonChart.jsx';
import TimeRangePicker from '../components/TimeRangePicker.jsx';
import EnhancedChartLegend from '../components/EnhancedChartLegend.jsx';
import { useAutoRefresh, RefreshIndicator } from '../hooks/useAutoRefresh.jsx';
import './SystemDetailsPage.css';
import './HomePage.css'; // Usar o mesmo padrão visual

const SystemDetailsPage = () => {
  const { systemName } = useParams();
  const { selectedSystem, availableSystems } = useOutletContext() || {};
  
  // State management
  const [systemData, setSystemData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  
  // Filters state
  const [timeRange, setTimeRange] = useState({ 
    label: 'Last 1 hour', 
    value: '1h' 
  });
  const [refreshInterval, setRefreshInterval] = useState('1m'); // Realtime refresh

  // Simplified system health calculation
  const [systemHealth, setSystemHealth] = useState({
    overall: 95,
    nodeA: 98,
    nodeC: 92,
    connectivity: 96
  });

  // Quick stats calculation
  const [quickStats, setQuickStats] = useState({
    totalMetrics: 0,
    activeNodes: 0,
    dataPoints: 0,
    redundancyStatus: 'healthy'
  });

  // Load system data
  useEffect(() => {
    if (systemName) {
      loadSystemData(systemName);
    }
  }, [systemName]);

  const loadSystemData = useCallback(async (system) => {
    if (!system) return;
    
    try {
      setLoading(true);
      setError(null);
      console.log(`[SYSTEM DETAILS] Loading data for ${system}...`);
      
      const startTime = Date.now();
      
      // Use optimized v3 API with cache - reduced timeRange for better performance
      const response = await apiGet(`/api/v3/dashboard/${system}?timeRange=6h&cache=true`);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      const loadTime = Date.now() - startTime;
      
      console.log(`[SYSTEM DETAILS] Data loaded in ${loadTime}ms`);
      
      setSystemData(data);
      setLastUpdate(new Date());
      processSystemData(data, system);
      
    } catch (error) {
      console.error(`[SYSTEM DETAILS] Error loading ${system} data:`, error);
      setError(error.message);
      setSystemData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Process system data for display
  const processSystemData = useCallback((data, system) => {
    if (!data?.data) return;

    // Calculate quick stats
    let totalMetrics = 0;
    let activeNodes = 0;
    let dataPoints = 0;

    // Handle v3 API format (array of metrics)
    if (Array.isArray(data.data)) {
      dataPoints = data.data.length;

      // Count unique metrics and nodes
      const uniqueMetrics = new Set();
      const uniqueNodes = new Set();

      data.data.forEach(metric => {
        uniqueMetrics.add(metric.metric_name);
        uniqueNodes.add(metric.node_name);
      });

      totalMetrics = uniqueMetrics.size;
      activeNodes = uniqueNodes.size;
    } else {
      // Fallback: Handle legacy nested format
      const systemData = data.data[system?.toLowerCase()];
      if (systemData) {
        if (systemData['node-a'] && Array.isArray(systemData['node-a'])) {
          activeNodes++;
          dataPoints += systemData['node-a'].length;
        }
        if (systemData['node-c'] && Array.isArray(systemData['node-c'])) {
          activeNodes++;
          dataPoints += systemData['node-c'].length;
        }

        // Count unique metrics
        const uniqueMetrics = new Set();
        ['node-a', 'node-c'].forEach(node => {
          if (systemData[node]) {
            systemData[node].forEach(metric => {
              uniqueMetrics.add(metric.metric_name);
            });
          }
        });
        totalMetrics = uniqueMetrics.size;
      }
    }

    setQuickStats({
      totalMetrics,
      activeNodes,
      dataPoints,
      redundancyStatus: activeNodes === 2 ? 'redundant' : activeNodes === 1 ? 'single' : 'down'
    });

    // Calculate health
    const nodeAHealth = systemData?.['node-a'] ? 98 : 0;
    const nodeCHealth = systemData?.['node-c'] ? 92 : 0;
    const overall = (nodeAHealth + nodeCHealth) / 2;

    setSystemHealth({
      overall: Math.round(overall),
      nodeA: nodeAHealth,
      nodeC: nodeCHealth,
      connectivity: totalMetrics > 0 ? 96 : 70
    });
  }, []);

  // Auto-refresh setup
  const { isRefreshing, lastRefresh, forceRefresh } = useAutoRefresh(
    () => systemName && loadSystemData(systemName),
    refreshInterval,
    !!systemName && refreshInterval !== 'off'
  );

  // Handler functions

  const handleTimeRangeChange = useCallback((range) => {
    setTimeRange(range);
    if (systemName) {
      setTimeout(() => loadSystemData(systemName), 100);
    }
  }, [systemName]);

  const handleRefreshIntervalChange = useCallback((interval) => {
    setRefreshInterval(interval.value);
  }, []);

  const handleManualRefresh = useCallback(() => {
    if (systemName) {
      console.log(`[SYSTEM DETAILS] Manual refresh requested for ${systemName}`);
      forceRefresh();
    }
  }, [systemName, forceRefresh]);

  // Helper function to determine metric units
  const getMetricUnit = (metricName) => {
    if (metricName.includes('performance')) return 'ops/s';
    if (metricName.includes('alive')) return 'sessions';
    if (metricName.includes('mo-submit') || metricName.includes('mt-deliver')) return 'msgs/s';
    if (metricName.includes('eo-total') || metricName.includes('et-total')) return 'ops/s';
    if (metricName.includes('prepaid')) return 'ops/s';
    return 'ops/s'; // default
  };

  // Process chart metrics for v3 API data format
  const chartMetrics = useMemo(() => {
    if (!systemData?.data) return [];

    console.log('[CHART PROCESSING] Processing systemData:', systemData);

    const metricGroups = {};

    // Handle v3 API format: array of objects with timestamp, node_name, metric_name, avg_value
    if (Array.isArray(systemData.data)) {
      systemData.data.forEach(metric => {
        const metricName = metric.metric_name;

        if (!metricGroups[metricName]) {
          metricGroups[metricName] = {
            metricName,
            unit: metric.unit || getMetricUnit(metricName),
            nodeAData: { data: [], labels: [] },
            nodeCData: { data: [], labels: [] }
          };
        }

        const timestamp = new Date(metric.timestamp).getTime();
        const value = parseFloat(metric.avg_value || metric.metric_value || metric.value || 0);

        if (metric.node_name === 'node-a') {
          metricGroups[metricName].nodeAData.data.push({ x: timestamp, y: value });
        } else if (metric.node_name === 'node-c') {
          metricGroups[metricName].nodeCData.data.push({ x: timestamp, y: value });
        }
      });
    } else {
      // Fallback: Handle legacy nested format if still used
      const allSystemsData = systemData.data;
      Object.keys(allSystemsData).forEach(systemKey => {
        const systemInfo = allSystemsData[systemKey];

        Object.keys(systemInfo).forEach(nodeKey => {
          const nodeData = systemInfo[nodeKey];
          if (!nodeData || !Array.isArray(nodeData)) return;

          nodeData.forEach(metric => {
            const metricName = `${systemKey}.${metric.metric_name}`;

            if (!metricGroups[metricName]) {
              metricGroups[metricName] = {
                metricName,
                unit: metric.metric_unit,
                nodeAData: { data: [], labels: [] },
                nodeCData: { data: [], labels: [] }
              };
            }

            const timestamp = new Date(metric.metric_timestamp).getTime();
            const value = parseFloat(metric.metric_value);

            if (metric.node_source === 'node-a') {
              metricGroups[metricName].nodeAData.data.push({ x: timestamp, y: value });
            } else if (metric.node_source === 'node-c') {
              metricGroups[metricName].nodeCData.data.push({ x: timestamp, y: value });
            }
          });
        });
      });
    }
    
    const metricsWithData = Object.values(metricGroups).filter(metric => 
      metric.nodeAData.data.length > 0 || metric.nodeCData.data.length > 0
    );
    
    const currentSystemPrefix = systemName?.toLowerCase();
    const systemMetrics = metricsWithData.filter(m => 
      m.metricName.startsWith(currentSystemPrefix)
    );
    
    const finalMetrics = systemMetrics.length > 0 ? systemMetrics : metricsWithData;
    const priorityMetrics = ['performance', 'idp-call', 'alive', 'license', 'conn'];
    
    return finalMetrics
      .sort((a, b) => {
        const aPriority = priorityMetrics.findIndex(p => a.metricName.includes(p));
        const bPriority = priorityMetrics.findIndex(p => b.metricName.includes(p));
        
        if (aPriority !== -1 && bPriority !== -1) return aPriority - bPriority;
        if (aPriority !== -1) return -1;
        if (bPriority !== -1) return 1;
        return a.metricName.localeCompare(b.metricName);
      })
      .slice(0, 6);
  }, [systemData, systemName]);

  // System display helpers
  const getSystemDisplayName = (systemName) => {
    const names = {
      jscp: 'JSCP Core Services',
      ussd: 'USSD Gateway',
      mpu: 'Message Processing Unit', 
      jmg: 'Java Message Gateway'
    };
    return names[systemName] || systemName?.toUpperCase() || 'Sistema';
  };

  const getSystemDescription = (systemName) => {
    const descriptions = {
      jscp: 'Service Control Point - Processamento central de telecomunicações',
      ussd: 'Gateway de Dados Suplementares Não Estruturados',
      mpu: 'Unidade de Processamento de Mensagens SMS',
      jmg: 'Gateway de Mensagens Java para serviços de localização'
    };
    return descriptions[systemName] || 'Monitoramento de sistema de telecomunicações';
  };

  const getHealthStatus = (value) => {
    if (value >= 95) return 'excellent';
    if (value >= 85) return 'good';
    if (value >= 70) return 'warning';
    return 'critical';
  };

  const getHealthStatusText = (value) => {
    if (value >= 95) return 'Excelente';
    if (value >= 85) return 'Bom';
    if (value >= 70) return 'Atenção';
    return 'Crítico';
  };

  // Handle loading/error/empty states
  if (!systemName) {
    return (
      <div className="homepage">
        <div className="hero-section">
          <div className="hero-content">
            <HiChartBar className="hero-logo" style={{ fontSize: '48px' }} />
            <div className="hero-text">
              <h1>Selecione um Sistema</h1>
              <span className="hero-subtitle">Escolha um sistema na barra lateral para visualizar seus dados detalhados.</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="homepage">
        <div className="hero-section">
          <div className="hero-content">
            <div className="loading-spinner" style={{ width: '48px', height: '48px' }}></div>
            <div className="hero-text">
              <h1>Carregando {getSystemDisplayName(systemName)}</h1>
              <span className="hero-subtitle">Preparando dados de monitoramento...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="homepage">
        <div className="hero-section">
          <div className="hero-content">
            <HiExclamation className="hero-logo" style={{ fontSize: '48px', color: '#ef4444' }} />
            <div className="hero-text">
              <h1>Erro ao Carregar Sistema</h1>
              <span className="hero-subtitle">{error}</span>
            </div>
          </div>
          <button onClick={handleManualRefresh} className="system-status">
            <div className="status-indicator critical">
              <HiRefresh />
              <span>Tentar Novamente</span>
            </div>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="homepage">
      {/* Hero Section - System Header */}
      <div className="hero-section">
        <div className="hero-content">
          <div className="hero-text">
            <h1>{getSystemDisplayName(systemName)}</h1>
            <span className="hero-subtitle">{getSystemDescription(systemName)}</span>
          </div>
        </div>
        
        <div className="system-status">
          <div className={`status-indicator ${systemHealth.overall > 95 ? 'healthy' : systemHealth.overall > 90 ? 'warning' : 'critical'}`}>
            <span className="status-dot"></span>
            <span>Sistema {systemHealth.overall > 95 ? 'Saudável' : systemHealth.overall > 90 ? 'Atenção' : 'Crítico'}</span>
            <span className="status-value">{systemHealth.overall}%</span>
          </div>
          
          <div className="status-indicator uptime">
            <span className="status-dot uptime"></span>
            <div className="uptime-info">
              <span>Redundância</span>
              <div className="uptime-percentage">
                {quickStats.redundancyStatus === 'redundant' ? 'Node-A + Node-C' :
                 quickStats.redundancyStatus === 'single' ? 'Node Único' : 'Indisponível'}
              </div>
            </div>
            <span className="status-value">{quickStats.activeNodes}/2</span>
          </div>
        </div>
      </div>


      {/* Time Controls */}
      <div style={{ 
        background: 'linear-gradient(135deg, #ffffff, #fafbfc)',
        padding: '16px 24px',
        borderBottom: '1px solid #e5e7eb',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: '12px'
      }}>
        <TimeRangePicker
          currentRange={timeRange.label}
          refreshInterval={refreshInterval}
          onRangeChange={handleTimeRangeChange}
          onRefreshIntervalChange={handleRefreshIntervalChange}
          onManualRefresh={handleManualRefresh}
        />
        {lastUpdate && (
          <div style={{ fontSize: '14px', color: '#6b7280' }}>
            Atualizado: {lastUpdate.toLocaleTimeString('pt-BR')}
          </div>
        )}
      </div>

      {/* Quick Stats Grid - Following HomePage pattern */}
      <div className="health-section">
        <div className="health-cards-grid">
          <div className="stat-card overall">
            <div className="stat-header">
              <span className="stat-icon"><HiBadgeCheck /></span>
              <span className="stat-label">Saúde Geral</span>
            </div>
            <div className="stat-value">{systemHealth.overall}%</div>
            <div className={`stat-trend ${getHealthStatus(systemHealth.overall)}`}>
              {getHealthStatusText(systemHealth.overall)}
            </div>
          </div>
          
          <div className="stat-card success">
            <div className="stat-header">
              <span className="stat-icon"><HiServer /></span>
              <span className="stat-label">Node-A</span>
            </div>
            <div className="stat-value">{systemHealth.nodeA}%</div>
            <div className="stat-trend stable">
              {chartMetrics.filter(m => m.nodeAData.data.length > 0).length} métricas
            </div>
          </div>
          
          <div className="stat-card warning">
            <div className="stat-header">
              <span className="stat-icon"><HiServer /></span>
              <span className="stat-label">Node-C</span>
            </div>
            <div className="stat-value">{systemHealth.nodeC}%</div>
            <div className="stat-trend stable">
              {chartMetrics.filter(m => m.nodeCData.data.length > 0).length} métricas
            </div>
          </div>
          
          <div className="stat-card info">
            <div className="stat-header">
              <span className="stat-icon"><HiDatabase /></span>
              <span className="stat-label">Dados Processados</span>
            </div>
            <div className="stat-value">{quickStats.dataPoints}</div>
            <div className="stat-trend stable">{quickStats.totalMetrics} métricas únicas</div>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      {chartMetrics.length > 0 ? (
        <div style={{ margin: '40px 0' }}>
          <h2 style={{ 
            margin: '0 0 24px 0', 
            color: 'var(--text-primary)', 
            fontSize: 'var(--font-size-2xl)', 
            fontWeight: 600,
            textAlign: 'center'
          }}>
            Gráficos Comparativos de KPIs
          </h2>
          
          <div className="stats-grid">
            {chartMetrics.map((metric) => (
              <div key={metric.metricName} className="chart-card">
                <div className="chart-header">
                  <h3>{metric.metricName}</h3>
                  {loading && (
                    <div className="chart-status">
                      <div className="loading-spinner" style={{ width: '16px', height: '16px' }}></div>
                      Atualizando...
                    </div>
                  )}
                </div>
                <div style={{ minHeight: '300px', position: 'relative' }}>
                  <ComparisonChart
                    metricName={metric.metricName}
                    unit={metric.unit}
                    nodeAData={metric.nodeAData}
                    nodeCData={metric.nodeCData}
                    systemName={systemName}
                    showLegend={true}
                    timeRange={timeRange.value}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ 
          textAlign: 'center', 
          padding: '60px 20px',
          color: 'var(--text-secondary)'
        }}>
          <HiChartBar style={{ fontSize: '48px', marginBottom: '16px', opacity: 0.5 }} />
          <h3>Nenhum Gráfico Disponível</h3>
          <p>Não há métricas disponíveis para exibir gráficos comparativos.</p>
        </div>
      )}

      {/* Data Quality Footer */}
      {systemData?.meta && (
        <div style={{ 
          background: 'var(--bg-secondary)',
          padding: '20px',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          marginTop: '40px'
        }}>
          <div className="health-cards-grid">
            <div className="stat-card">
              <div className="stat-header">
                <span className="stat-icon"><HiDatabase /></span>
                <span className="stat-label">Registros</span>
              </div>
              <div className="stat-value">{systemData.meta.recordCount || 0}</div>
              <div className="stat-trend stable">Processados</div>
            </div>
            
            <div className="stat-card">
              <div className="stat-header">
                <span className="stat-icon"><HiLightningBolt /></span>
                <span className="stat-label">Performance</span>
              </div>
              <div className="stat-value">{systemData.meta.queryTime || '< 1s'}</div>
              <div className="stat-trend stable">Consulta</div>
            </div>
            
            <div className="stat-card">
              <div className="stat-header">
                <span className="stat-icon"><HiClock /></span>
                <span className="stat-label">Granularidade</span>
              </div>
              <div className="stat-value">5min</div>
              <div className="stat-trend stable">Intervalos</div>
            </div>
            
            <div className="stat-card">
              <div className="stat-header">
                <span className="stat-icon"><HiCheckCircle /></span>
                <span className="stat-label">API</span>
              </div>
              <div className="stat-value">v3.0</div>
              <div className="stat-trend stable">Otimizada</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SystemDetailsPage;