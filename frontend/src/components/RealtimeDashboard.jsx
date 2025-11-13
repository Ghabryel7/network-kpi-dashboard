import React, { useState, useCallback, useEffect } from 'react';
import { HiChartBar, HiServer, HiLightningBolt, HiRefresh } from 'react-icons/hi';
import { useAutoRefresh, RefreshIndicator } from '../hooks/useAutoRefresh';
import ComparisonChart from './ComparisonChart';
import { apiRequest } from '../utils/api';
import apiService from '../services/apiService';
import '../pages/ElementsPage.css';

const RealtimeDashboard = ({ 
  systemName,
  onSystemChange,
  className = ''
}) => {
  // Dashboard state
  const [filters, setFilters] = useState({
    customer: 'SurfTelecom',
    site: 'AWS_Cloud', 
    server: `${systemName?.toLowerCase()}-node-1a`
  });
  
  const [timeRange, setTimeRange] = useState({
    label: 'Última 1 hora (Padrão)',
    value: '1h' // Realtime dashboard com dados da última hora
  });

  const [refreshInterval, setRefreshInterval] = useState('1m');
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cache, setCache] = useState(new Map()); // Cache local para diferentes períodos
  const [preloadedTimeRanges, setPreloadedTimeRanges] = useState(new Set()); // Track preloaded ranges
  const [apiStatus, setApiStatus] = useState(null);
  // 🚀 ULTRA-PERFORMANCE: Preload 24h data in background
  const preloadBackgroundData = useCallback(async () => {
    if (!systemName) return;

    // Priority preload order (most likely to be accessed)
    const preloadOrder = ['3h', '6h', '12h', '24h', '30m', '15m'];

    for (const rangeValue of preloadOrder) {
      const cacheKey = `${systemName}-${rangeValue}`;
      const alreadyPreloaded = preloadedTimeRanges.has(cacheKey);

      if (!alreadyPreloaded && !loading) {
        try {
          console.log(`[PRELOAD] 🚀 Background loading ${rangeValue} data for ${systemName}...`);

          const hoursMap = {
            '5m': 0.1, '15m': 0.25, '30m': 0.5,
            '1h': 1, '3h': 3, '6h': 6, '12h': 12, '24h': 24,
            '48h': 48, '72h': 72, '168h': 168
          };
          const hours = hoursMap[rangeValue] || 1;

          const data = await apiService.getKPIRealtimeData({
            systems: systemName,
            nodes: 'node-a,node-c',
            hours: hours
          });

          // Cache da data preloaded
          setCache(prevCache => {
            const newCache = new Map(prevCache);
            newCache.set(cacheKey, {
              data: data,
              timestamp: Date.now()
            });
            return newCache;
          });

          setPreloadedTimeRanges(prev => new Set(prev).add(cacheKey));
          console.log(`[PRELOAD] ✅ ${rangeValue} data cached for instant access`);

          // Small delay between preloads to not overwhelm API
          await new Promise(resolve => setTimeout(resolve, 1000));

        } catch (error) {
          console.error(`[PRELOAD] ❌ Failed to preload ${rangeValue}:`, error);
          // Continue with next time range on error
        }
      }
    }
    console.log(`[PRELOAD] 🎯 Background preloading complete for ${systemName}`);
  }, [systemName, loading, preloadedTimeRanges]);

  // Emergency mode removed - only real data

  // Fetch dashboard data based on current filters and time range using unified API service
  const fetchDashboardData = useCallback(async (forceRefresh = false) => {
    if (!systemName) return;
    
    // Gerar chave de cache baseada em sistema e período
    const cacheKey = `${systemName}-${timeRange.value}`;
    const cachedData = cache.get(cacheKey);
    const cacheAge = cachedData ? Date.now() - cachedData.timestamp : Infinity;
    const cacheValid = cacheAge < (5 * 60 * 1000); // Cache válido por 5 minutos
    
    // Usar cache se válido e não forçar refresh
    if (!forceRefresh && cachedData && cacheValid) {
      console.log(`[REALTIME CACHE] Using cached data for ${cacheKey}, age: ${Math.round(cacheAge/1000)}s`);
      setDashboardData(cachedData.data);
      return;
    }
    
    setLoading(true);
    
    try {
      console.log(`[REALTIME] Fetching data for ${systemName}, range: ${timeRange.value}`);
      
      // Obter status da API
      const currentStatus = apiService.getApiStatus();
      setApiStatus(currentStatus);
      console.log(`[REALTIME] API Status:`, currentStatus);
      
      // Usar o serviço unificado para obter dados KPI em tempo real
      const hoursMap = {
        '5m': 0.1, '15m': 0.25, '30m': 0.5,
        '1h': 1, '3h': 3, '6h': 6, '12h': 12, '24h': 24,
        '48h': 48, '72h': 72, '168h': 168
      };
      const hours = hoursMap[timeRange.value] || 1;
      
      const data = await apiService.getKPIRealtimeData({
        systems: systemName,
        nodes: 'node-a,node-c',
        hours: hours
      });
      
      console.log(`[REALTIME] Received data from ${data.meta?.source || 'unknown'} API:`, data);
      
      // Always use real data - no emergency mode
      if (data?.optimized) {
        console.log(`[REALTIME] Using optimized 24h storage: ${data.message}`);
      }
      
      // Transform data for ComparisonChart like SystemDetailsPage
      if (data?.data && Array.isArray(data.data)) {
          const rawData = data.data; // Array of metric objects
          const metricGroups = {};
          
          console.log(`[REALTIME] Processing ${rawData.length} raw records`);

          // DEBUG: Log REU metrics specifically
          const reuMetrics = rawData.filter(item => item.metric && item.metric.startsWith('reu.'));
          if (reuMetrics.length > 0) {
            console.log('[DEBUG REU] Found REU metrics in API response:', reuMetrics.slice(0, 5));
          }

          // Process API data directly - structure: {timestamp, node, metric, value}
          rawData.forEach(item => {
            const metricName = item.metric;
            const nodeSource = item.node;
            const value = item.value;
            const timestamp = item.timestamp;

            if (!metricName || !nodeSource || value === undefined) {
              return;
            }
            
            // NORMALIZE metric name - remove double prefix
            let normalizedMetricName = metricName;
            if (metricName.startsWith('jscp.jscp.')) {
              normalizedMetricName = metricName.replace('jscp.jscp.', 'jscp.');
            }
            
            
            // Use normalized name for grouping
            const finalMetricName = normalizedMetricName;
            
            if (!metricGroups[finalMetricName]) {
              metricGroups[finalMetricName] = {
                metricName: finalMetricName,
                unit: item.unit || item.metric_unit || '',
                nodeAData: { data: [], labels: [] },
                nodeCData: { data: [], labels: [] }
              };
            }
            
            // Timestamps already come correctly from backend - no timezone conversion needed
            const processedTimestamp = new Date(timestamp).getTime();
            const processedValue = parseFloat(value);

            // Validate processed values
            if (isNaN(processedValue) || !processedTimestamp) {
              return;
            }
            
            if (nodeSource === 'node-a') {
              metricGroups[finalMetricName].nodeAData.data.push({ x: processedTimestamp, y: processedValue });
            } else if (nodeSource === 'node-c') {
              metricGroups[finalMetricName].nodeCData.data.push({ x: processedTimestamp, y: processedValue });
            }
          });
          
          // Sort data points by timestamp for proper chart rendering
          Object.values(metricGroups).forEach(metric => {
            if (metric.nodeAData.data.length > 0) {
              metric.nodeAData.data.sort((a, b) => a.x - b.x);
            }
            if (metric.nodeCData.data.length > 0) {
              metric.nodeCData.data.sort((a, b) => a.x - b.x);
            }
          });
          
          // Metrics grouped successfully

          // Filter metrics for current system
          const metricsWithData = Object.values(metricGroups).filter(metric =>
            metric.nodeAData.data.length > 0 || metric.nodeCData.data.length > 0
          );

          
          // For JSCP system, filter jscp.* metrics + generic metrics (reu.*, apache.*, mysql.*)
          const currentSystemPrefix = systemName?.toLowerCase();
          const systemMetrics = metricsWithData.filter(m =>
            m.metricName.startsWith(`${currentSystemPrefix}.`) ||
            m.metricName.startsWith('reu.') ||
            m.metricName.startsWith('apache.') ||
            m.metricName.startsWith('mysql.')
          );

          const finalMetrics = systemMetrics.length > 0 ? systemMetrics : metricsWithData;
          
          console.log(`[REALTIME] Processed ${finalMetrics.length} metrics for ${systemName}`);
          console.log(`[REALTIME] Available metric names:`, finalMetrics.map(m => m.metricName));
          console.log(`[REALTIME] Available metrics (full list):`, finalMetrics.map(m => m.metricName).sort());
          console.log(`[REALTIME] Detailed metrics:`, finalMetrics.map(m => ({
            name: m.metricName,
            hasNodeA: m.nodeAData?.data?.length || 0,
            hasNodeC: m.nodeCData?.data?.length || 0
          })));
          
          // Performance metric check completed
          
          // Salvar no cache
          setCache(prev => {
            const newCache = new Map(prev);
            newCache.set(cacheKey, {
              data: finalMetrics,
              timestamp: Date.now()
            });
            return newCache;
          });
          
          setDashboardData(finalMetrics);
        } else {
          // No data available - show empty state
          console.warn(`[REALTIME] No data available for ${systemName}`);
          setDashboardData([]);
        }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }, [systemName, timeRange]);

  // Load data when component mounts or system changes
  useEffect(() => {
    if (systemName) {
      console.log(`[REALTIME] System/timeRange changed: ${systemName} - ${timeRange.value}`);
      fetchDashboardData();
    }
  }, [systemName, timeRange.value, fetchDashboardData]);

  // 🚀 ULTRA-PERFORMANCE: Start background preloading after initial load
  useEffect(() => {
    if (systemName && dashboardData) {
      // Start preloading other timeRanges 2 seconds after main data loads
      const preloadTimer = setTimeout(() => {
        console.log(`[PRELOAD] 🎯 Starting background preload for ${systemName}...`);
        preloadBackgroundData();
      }, 2000);

      return () => clearTimeout(preloadTimer);
    }
  }, [systemName, dashboardData, preloadBackgroundData]);

  // Auto-refresh setup
  const { isRefreshing, lastRefresh, forceRefresh } = useAutoRefresh(
    fetchDashboardData,
    refreshInterval,
    true
  );

  // Handlers

  const handleTimeRangeChange = useCallback((range) => {
    setTimeRange(range);
    // Buscar dados imediatamente quando mudar o período
    fetchDashboardData(true);
  }, [fetchDashboardData]);

  const handleRefresh = useCallback(() => {
    fetchDashboardData(true); // Forçar refresh, ignorar cache
  }, [fetchDashboardData]);

  // Removed API mode toggle - single optimized API

  // Get available nodes for current system

  // Get system-specific panels configuration based on original Grafana dashboard
  const getSystemPanels = () => {
    const panelConfigs = {
      jscp: [
        {
          title: 'SmartGuard - Anti-Spam - Performance',
          height: 350,
          metrics: ['reu.reu-performance', 'reu.blockandsendnack', 'reu.noaction'],
          multiLine: true,
          description: 'REU Performance, Block and Send Nack, No Action'
        },
        {
          title: 'JSCP - Performance',
          height: 350,
          metrics: ['jscp.performance'],
          description: 'JSCP system performance in operations per second'
        },
        {
          title: '# Chamadas por Segundo',
          height: 420,
          metrics: ['jscp.idp-call-ocsi', 'jscp.idp-call-tcsi'],
          multiLine: true,
          description: 'IDP calls per second - originated and terminated'
        },
        {
          title: 'IDP - # Chamadas',
          height: 350,
          metrics: ['jscp.idp', 'jscp.idp-call'],
          multiLine: true,
          description: 'Total IDP calls and transactions'
        },
        {
          title: 'REU Actions',
          height: 380,
          metrics: ['jscp.reu-connect', 'jscp.reu-reject', 'jscp.reu-accept-ach', 'jscp.reu-action-unknown', 'jscp.reu-alive-01', 'jscp.reu-status'],
          multiLine: true,
          chartType: 'bar',
          stacked: true,
          description: 'REU (Re-authentication) actions complete breakdown'
        },
        {
          title: 'Current Simultaneous Active Sessions',
          height: 350,
          metrics: ['jscp.alive'],
          description: 'JSCP System Active Processes - Session monitoring'
        }
      ],
      ussd: [
        {
          title: 'Performance USSD (3 linhas)',
          height: 350,
          metrics: ['ussd.performance', 'ussd.smpp-performance', 'ussd.xml-performance'],
          multiLine: true,
          description: 'Total, SMPP and XML Performance'
        },
        {
          title: 'Application Traffic',
          height: 320,
          metrics: ['ussd.xml-http-success', 'ussd.xml-http-error'],
          multiLine: true,
          description: 'HTTP Success vs Error rates'
        },
        {
          title: 'Concurrent Sessions',
          height: 320,
          metrics: ['ussd.xml-sessions'],
          description: 'Active XML sessions'
        },
        {
          title: 'Success Rate (%)',
          height: 320,
          metrics: ['ussd.xml-http-success', 'ussd.xml-http'],
          calculation: 'percentage',
          description: 'HTTP Success percentage'
        },
        {
          title: 'Response Time',
          height: 320,
          metrics: ['ussd.xml-http-rtt', 'ussd.xml-http'],
          calculation: 'divide',
          unit: 'ms',
          description: 'Average HTTP response time'
        },
        {
          title: 'USSD Transactions (8 linhas)',
          height: 420,
          metrics: ['ussd.xml-pssd', 'ussd.xml-pssd-rsp', 'ussd.xml-ussr', 'ussd.xml-ussr-rsp', 'ussd.xml-ussr-final', 'ussd.xml-ussn', 'ussd.xml-ussn-rsp', 'ussd.xml-release'],
          multiLine: true,
          description: 'PSSD, USSR, USSN and Release transactions'
        },
        {
          title: 'Sessions by Source',
          height: 320,
          metrics: ['ussd.xml-mi', 'ussd.xml-ni'],
          multiLine: true,
          description: 'Mobile Initiated vs Network Initiated'
        },
        {
          title: 'Release Reasons',
          height: 320,
          metrics: ['ussd.xml-release-app', 'ussd.xml-release-in', 'ussd.xml-release-network'],
          multiLine: true,
          description: 'Application, IN and Network releases'
        }
      ],
      mpu: [
        {
          title: 'Transactions Detail',
          height: 420,
          metrics: ['mpu.mo-submit', 'mpu.mt-deliver', 'mpu.eo-total', 'mpu.et-total'],
          multiLine: true,
          description: 'Mobile Originated submissions, Mobile Terminated deliveries, and operational totals'
        },
        {
          title: 'Transactions Summary',
          height: 380,
          metrics: ['mpu.mo-submit', 'mpu.mt-deliver'],
          chartType: 'bar',
          stacked: true,
          description: 'Summary comparison of MO vs MT transactions'
        },
        {
          title: 'MO Submit Processing',
          height: 350,
          metrics: ['mpu.mo-submit'],
          unit: 'msgs/s',
          description: 'Mobile Originated message submission rate'
        },
        {
          title: 'MT Delivery Processing',
          height: 350,
          metrics: ['mpu.mt-deliver'],
          unit: 'msgs/s',
          description: 'Mobile Terminated message delivery rate'
        },
        {
          title: 'Operational Metrics',
          height: 350,
          metrics: ['mpu.eo-total', 'mpu.et-total'],
          multiLine: true,
          unit: 'ops/s',
          description: 'End-to-end operational totals'
        },
        {
          title: 'MPU Performance',
          height: 350,
          metrics: ['mpu.performance'],
          unit: 'ops/s',
          description: 'Overall MPU system performance'
        }
      ],
      jmg: [
        {
          title: 'Performance',
          height: 350,
          metrics: ['jmg.performance'],
          description: 'JMG system performance in operations per second',
          chartType: 'line',
          unit: 'ops/s'
        },
        {
          title: 'Interconexão - Surf Telecom ⇒ Outras Operadoras',
          height: 380,
          metrics: ['jmg.smppsix-sub', 'jmg.smppsix-dr'],
          multiLine: true,
          chartType: 'line',
          stacked: true,
          description: 'Outras Operadoras Transmitter e Recibos - tráfego empilhado',
          unit: 'msgs/s',
          labels: ['Outras Operadoras Transmitter', 'Outras Operadoras Recibos']
        },
        {
          title: 'Interconexão - Outras Operadoras ⇒ Surf Telecom',
          height: 380,
          metrics: ['jmg.smppsaix-sub', 'jmg.smppsaix-dr'],
          multiLine: true,
          chartType: 'line',
          stacked: true,
          description: 'Outras Operadoras - Transmitter e Recibos - tráfego empilhado',
          unit: 'msgs/s',
          labels: ['Outras Operadoras - Transmitter', 'Outras Operadoras - Recibos']
        },
        {
          title: 'Interconexão - Algar ⇒ Surf Telecom',
          height: 350,
          metrics: ['jmg.algar-smppsaix-sub', 'jmg.algar-smppsaix-dr'],
          multiLine: true,
          chartType: 'line',
          stacked: false,
          description: 'Algar Transmitter e Recibos - linhas individuais',
          unit: 'msgs/s',
          labels: ['Algar Transmitter', 'Algar Recibos']
        },
        {
          title: 'SMPP SMS Application Interfaces',
          height: 380,
          metrics: ['jmg.smppsai-total-sub', 'jmg.smppsai-total-dr', 'jmg.smppsai-total-dlvmo'],
          multiLine: true,
          chartType: 'line',
          stacked: true,
          description: 'MT Submit, DR Delivered, DR Undelivered, MO Deliver - empilhado',
          unit: 'msgs/s',
          labels: ['MT Submit', 'DR Total', 'MO Deliver']
        },
        {
          title: 'SMPP SMSC Interfaces',
          height: 380,
          metrics: ['jmg.smppsi-total-sub', 'jmg.smppsi-total-dr', 'jmg.smppsi-total-dlvmo'],
          multiLine: true,
          chartType: 'line',
          stacked: true,
          description: 'MT Submit, DR Delivered, DR Undelivered, MO Deliver - empilhado',
          unit: 'msgs/s',
          labels: ['MT Submit', 'DR Total', 'MO Deliver']
        },
        {
          title: 'Top 5 SMPP Application senders',
          height: 350,
          metrics: ['jmg.top-smpp-apps'],
          chartType: 'line',
          stacked: true,
          description: 'Top 5 aplicações SMPP por volume de mensagens - empilhado',
          unit: 'msgs/s'
        },
        {
          title: 'JMG XML API (NuageIT)',
          height: 350,
          metrics: ['jmg.jxmlsai-total-sub', 'jmg.smtpsai-total-sub', 'jmg.soapsai-total-sub'],
          multiLine: true,
          chartType: 'line',
          stacked: false,
          description: 'XML, SMTP e SOAP API interfaces - linhas individuais',
          unit: 'reqs/s',
          labels: ['XML API', 'SMTP API', 'SOAP API']
        }
      ]
    };

    const panels = panelConfigs[systemName?.toLowerCase()] || [];
    console.log(`[PANEL CONFIG] System: ${systemName}, found ${panels.length} panels:`, panels.map(p => p.title));
    return panels;
  };

  const panels = getSystemPanels();

  // Theme colors for project consistency
  const themeColors = {
    textPrimary: '#24292e',
    textSecondary: '#6a737d',
    textMuted: '#959da5',
    background: '#ffffff',
    border: '#e1e4e8',
    primary: '#1f77b4',
    success: '#2ca02c',
    warning: '#ff7f0e',
    danger: '#d62728'
  };

  const chartColors = {
    nodeA: '#ef4444', // Node-A red
    nodeC: '#f97316'  // Node-C orange
  };

  // 🚀 ULTRA-PERFORMANCE: Time range options with preload status
  const timeRangeOptions = [
    { label: 'Últimos 5 minutos', value: '5m', priority: 'low' },
    { label: 'Últimos 15 minutos', value: '15m', priority: 'medium' },
    { label: 'Últimos 30 minutos', value: '30m', priority: 'medium' },
    { label: 'Última 1 hora (Padrão)', value: '1h', priority: 'high' },
    { label: 'Últimas 3 horas', value: '3h', priority: 'high' },
    { label: 'Últimas 6 horas', value: '6h', priority: 'high' },
    { label: 'Últimas 12 horas', value: '12h', priority: 'medium' },
    { label: 'Últimas 24 horas', value: '24h', priority: 'high' },
    { label: 'Últimos 2 dias', value: '48h', priority: 'medium' },
    { label: 'Últimos 3 dias', value: '72h', priority: 'medium' },
    { label: 'Última semana', value: '168h', priority: 'low' }
  ];

  // Helper to check if timerange is preloaded
  const isPreloaded = (rangeValue) => {
    const cacheKey = `${systemName}-${rangeValue}`;
    return preloadedTimeRanges.has(cacheKey);
  };

  return (
    <div className="elements-page">
      {/* Emergency mode notification removed - only real data */}
      
      {/* Page Header com informações compactas */}
      <div className="page-header">
        <div className="header-content">
          <div className="header-info">
            <div className="header-icon">
              <HiServer />
            </div>
            <div>
              <h1>{systemName?.toUpperCase()} Dashboard</h1>
              <p>Monitoramento em tempo real com métricas detalhadas</p>
            </div>
          </div>
          {/* Informações compactas no canto direito */}
          <div className="header-controls" style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: '8px'
          }}>
            {/* API Status */}
            {apiStatus && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '12px',
                color: 'var(--text-secondary)'
              }}>
                <span>API:</span>
                <span style={{
                  color: '#10b981',
                  fontWeight: '500'
                }}>
                  {apiStatus?.mode || 'OPTIMIZED'} v{apiStatus?.version || '3'}
                </span>
              </div>
            )}

            {/* Período compacto */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Período:</span>
              <select
                value={timeRange.value}
                onChange={(e) => {
                  const option = timeRangeOptions.find(opt => opt.value === e.target.value);
                  handleTimeRangeChange(option);
                }}
                style={{
                  padding: '4px 8px',
                  fontSize: '12px',
                  border: '1px solid var(--border-color)',
                  borderRadius: '4px',
                  backgroundColor: 'var(--bg-primary)',
                  color: 'var(--text-primary)'
                }}
              >
                {timeRangeOptions.map(option => {
                  const preloaded = isPreloaded(option.value);
                  const current = timeRange.value === option.value;
                  let displayLabel = option.label;

                  if (current) {
                    displayLabel = `✅ ${displayLabel} (Current)`;
                  } else if (preloaded) {
                    displayLabel = `⚡ ${displayLabel} (Ready)`;
                  } else if (option.priority === 'high') {
                    displayLabel = `🔄 ${displayLabel} (Loading...)`;
                  }

                  return (
                    <option key={option.value} value={option.value}>
                      {displayLabel}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Botão Atualizar */}
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="reset-filters-btn"
              style={{
                opacity: loading ? 0.6 : 1,
                cursor: loading ? 'not-allowed' : 'pointer',
                padding: '4px 8px',
                fontSize: '12px',
                minHeight: '28px'
              }}
            >
              <HiRefresh style={{ width: '12px', height: '12px' }} />
              {loading ? 'Atualizando...' : 'Atualizar'}
            </button>
          </div>
        </div>
      </div>

      {/* Seção dos gráficos */}
      {panels.map((panel, index) => {
        
        // Mapear painéis específicos para métricas apropriadas
        let panelMetrics = [];
        
        if (dashboardData && Array.isArray(dashboardData) && dashboardData.length > 0) {
          // Debug: log available metrics
          console.log(`[PANEL ${panel.title}] Looking for metrics:`, panel.metrics);
          console.log(`[PANEL ${panel.title}] Available metrics:`, dashboardData.map(m => m.metricName));
          
          // DEBUG: Log available metrics for SmartGuard panel
          if (panel.title.includes('SmartGuard')) {
            console.log(`[DEBUG SmartGuard] Available metrics in dashboardData:`, dashboardData.map(m => m.metricName));
            console.log(`[DEBUG SmartGuard] Looking for metrics:`, panel.metrics);
          }

          // Para cada métrica definida no painel, buscar nos dados
          for (const metricName of panel.metrics) {
            const metric = dashboardData.find(m => m.metricName === metricName);
            if (metric) {
              console.log(`[PANEL ${panel.title}] Found metric: ${metricName}`);
              panelMetrics.push(metric);
            } else {
              console.log(`[PANEL ${panel.title}] Metric not found: ${metricName}`);
            }
          }
          
          // Se não encontrou nenhuma métrica específica, log apenas
          if (panelMetrics.length === 0) {
            console.log(`[PANEL ${panel.title}] No metrics found for: ${panel.metrics.join(', ')}`);
          }
        }

        return (
          <div key={index} style={{ marginBottom: '24px' }}>
            {/* Título do painel */}
            <h2 style={{
              fontSize: '20px',
              fontWeight: '600', 
              color: 'var(--text-primary)',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <HiChartBar style={{ color: 'var(--primary)' }} />
              {panel.title}
              {loading && (
                <div style={{ marginLeft: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <div style={{
                    width: '12px',
                    height: '12px',
                    border: '2px solid var(--primary)',
                    borderTop: '2px solid transparent',
                    borderRadius: '50%',
                    animation: 'spin 1s linear infinite'
                  }}></div>
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Carregando...</span>
                </div>
              )}
            </h2>

            {/* Gráfico direto, sem container extra */}
            {panelMetrics.length > 0 ? (
              // Verificar se é um painel multiLine com múltiplas métricas
              panel.multiLine && panelMetrics.length > 1 ? (
                // Para múltiplas métricas, usar multipleMetrics prop
                (() => {
                  // DEBUG: Log dados para TODOS os gráficos multiline
                  console.log("DADOS ENVIADOS PARA O GRÁFICO (MULTILINE):", {
                    panelTitle: panel.title,
                    primaryMetric: {
                      metricName: panelMetrics[0].metricName,
                      unit: panelMetrics[0].unit,
                      nodeAData: panelMetrics[0].nodeAData,
                      nodeCData: panelMetrics[0].nodeCData
                    },
                    multipleMetrics: panelMetrics.slice(1).map(metric => ({
                      metricName: metric.metricName,
                      nodeAData: metric.nodeAData,
                      nodeCData: metric.nodeCData
                    })),
                    chartType: panel.chartType,
                    stacked: panel.stacked
                  });

                  return (
                    <ComparisonChart
                      metricName={panelMetrics[0].metricName}
                      unit={panelMetrics[0].unit}
                      nodeAData={panelMetrics[0].nodeAData}
                      nodeCData={panelMetrics[0].nodeCData}
                      multipleMetrics={panelMetrics.slice(1).map(metric => ({
                        metricName: metric.metricName,
                        nodeAData: metric.nodeAData,
                        nodeCData: metric.nodeCData
                      }))}
                      systemName={systemName}
                      hideTitle={true}
                      chartType={panel.chartType}
                      stacked={panel.stacked}
                      labels={panel.labels}
                    />
                  );
                })()
              ) : (
                // Para métrica única
                (() => {
                  // DEBUG: Log dados para TODOS os gráficos simples
                  console.log("DADOS ENVIADOS PARA O GRÁFICO (SIMPLES):", {
                    panelTitle: panel.title,
                    metricName: panelMetrics[0].metricName,
                    unit: panelMetrics[0].unit,
                    nodeAData: panelMetrics[0].nodeAData,
                    nodeCData: panelMetrics[0].nodeCData,
                    chartType: panel.chartType,
                    stacked: panel.stacked
                  });

                  return (
                    <ComparisonChart
                      metricName={panelMetrics[0].metricName}
                      unit={panelMetrics[0].unit}
                      nodeAData={panelMetrics[0].nodeAData}
                      nodeCData={panelMetrics[0].nodeCData}
                      systemName={systemName}
                      hideTitle={true}
                      chartType={panel.chartType}
                      stacked={panel.stacked}
                      labels={panel.labels}
                    />
                  );
                })()
              )
            ) : (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '300px',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-secondary)',
                borderRadius: '8px',
                border: '1px solid var(--border-color)'
              }}>
                {loading ? (
                  <>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      border: '4px solid var(--border-color)',
                      borderTop: '4px solid var(--primary)',
                      borderRadius: '50%',
                      animation: 'spin 1s linear infinite',
                      marginBottom: '12px'
                    }}></div>
                    <span>Carregando dados do painel...</span>
                  </>
                ) : (
                  <>
                    <HiChartBar style={{ fontSize: '48px', marginBottom: '12px', opacity: 0.5 }} />
                    <span>Aguardando dados para {panel.title}</span>
                    <small style={{ fontSize: '12px', marginTop: '4px' }}>
                      Conectando com API...
                    </small>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Mensagem quando não há painéis */}
      {panels.length === 0 && (
        <div className="editor-section">
          <div style={{
            padding: '60px 20px',
            textAlign: 'center',
            color: 'var(--text-secondary)'
          }}>
            <HiServer style={{ fontSize: '48px', marginBottom: '16px', opacity: 0.5 }} />
            <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '500' }}>
              Nenhum painel configurado
            </h3>
            <p style={{ margin: 0, fontSize: '14px' }}>
              Não há painéis disponíveis para {systemName?.toUpperCase()}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default RealtimeDashboard;