import React, { useState, useEffect, useCallback } from 'react';
import { HiChartBar, HiServer, HiRefresh, HiClock } from 'react-icons/hi';
import { apiGet } from '../utils/api';
import ComparisonChart from '../components/ComparisonChart';
import { useAutoRefresh, RefreshIndicator } from '../hooks/useAutoRefresh';
import '../pages/ElementsPage.css';

/**
 * PGW/SAEGW Dashboard
 * Dashboard dedicado para PGW com nodes SNE e SPO
 */
const PGWDashboard = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [timeRange, setTimeRange] = useState('1h'); // Default 1h como JSCP
  const [refreshInterval, setRefreshInterval] = useState('1m'); // Auto-refresh 1 minuto
  const [dataAge, setDataAge] = useState(null); // Track how old the data is

  const fetchPGWData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const hoursMap = { '1h': 1, '6h': 6, '24h': 24 };
      const hours = hoursMap[timeRange] || 1;

      console.log('[PGW] Fetching data for', hours, 'hours');
      const response = await apiGet(`/api/pgw/realtime?hours=${hours}`);

      console.log('[PGW] Response status:', response.status, response.ok);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      console.log('[PGW] Parsed result:', result);

      if (result && result.success) {
        setData(result.data);
        setLastUpdate(new Date());

        // Calculate data age - check the newest timestamp in the data
        let newestTimestamp = null;
        ['sne', 'spo'].forEach(node => {
          if (result.data[node]) {
            Object.values(result.data[node]).forEach(category => {
              Object.values(category).forEach(metricValues => {
                if (Array.isArray(metricValues) && metricValues.length > 0) {
                  const timestamps = metricValues.map(v => new Date(v.timestamp).getTime());
                  const maxTimestamp = Math.max(...timestamps);
                  if (!newestTimestamp || maxTimestamp > newestTimestamp) {
                    newestTimestamp = maxTimestamp;
                  }
                }
              });
            });
          }
        });

        if (newestTimestamp) {
          const ageInMinutes = (Date.now() - newestTimestamp) / (1000 * 60);
          setDataAge(ageInMinutes);
          console.log(`[PGW] Data age: ${Math.round(ageInMinutes)} minutes`);
        }
      } else {
        throw new Error('Resposta inválida do servidor');
      }
    } catch (err) {
      console.error('[PGW] Erro ao carregar dados:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  // Hook de auto-refresh (igual ao JSCP RealtimeDashboard)
  useAutoRefresh(fetchPGWData, refreshInterval);

  useEffect(() => {
    fetchPGWData();
  }, [fetchPGWData]);

  const renderHealthCard = (label, value, unit, thresholds) => {
    if (value === null || value === undefined) return null;

    let status = 'normal';
    if (thresholds && typeof value === 'number') {
      if (value >= thresholds.critical) status = 'critical';
      else if (value >= thresholds.warning) status = 'warning';
    }

    return (
      <div className={`pgw-card ${status}`}>
        <div className="pgw-card-label">{label}</div>
        <div className="pgw-card-value">
          {typeof value === 'number' ? value.toFixed(1) : value}
          <span className="pgw-card-unit">{unit}</span>
        </div>
      </div>
    );
  };

  const getMetricValue = (node, category, metric) => {
    console.log(`[PGW getMetricValue] Looking for ${node}.${category}.${metric}`);
    console.log(`[PGW getMetricValue] Data structure:`, data);

    if (!data) {
      console.log(`[PGW getMetricValue] No data available`);
      return null;
    }

    if (!data[node]) {
      console.log(`[PGW getMetricValue] Node '${node}' not found. Available nodes:`, Object.keys(data));
      return null;
    }

    if (!data[node][category]) {
      console.log(`[PGW getMetricValue] Category '${category}' not found in node '${node}'. Available categories:`, Object.keys(data[node]));
      return null;
    }

    if (!data[node][category][metric]) {
      console.log(`[PGW getMetricValue] Metric '${metric}' not found in ${node}.${category}. Available metrics:`, Object.keys(data[node][category]));
      return null;
    }

    const values = data[node][category][metric];
    console.log(`[PGW getMetricValue] Found values for ${node}.${category}.${metric}:`, values);

    if (!values || values.length === 0) {
      return null;
    }

    // Get the most recent value (first in array since backend orders by DESC)
    const latestValue = values[0].value;
    console.log(`[PGW getMetricValue] Returning latest value:`, latestValue);
    return latestValue;
  };

  // Convert PGW data to ComparisonChart format
  const getChartData = (category, metricNames) => {
    if (!data) return null;

    console.log('[PGW getChartData] Processing chart data for metrics:', metricNames);

    // Collect all data points for each metric
    const metricData = {};

    metricNames.forEach(metricName => {
      const sneMetric = data.sne?.[category]?.[metricName];
      const spoMetric = data.spo?.[category]?.[metricName];

      if (sneMetric || spoMetric) {
        metricData[metricName] = {
          sne: sneMetric || [],
          spo: spoMetric || []
        };
      }
    });

    console.log('[PGW getChartData] Collected metric data:', metricData);

    // For multiple metrics, return array format
    if (metricNames.length > 1) {
      const multipleMetrics = metricNames.slice(1).map(metricName => {
        const nodeAData = {
          data: (metricData[metricName]?.sne || []).map(item => ({
            x: new Date(item.timestamp).getTime(),
            y: item.value
          })).sort((a, b) => a.x - b.x),
          labels: []
        };

        const nodeCData = {
          data: (metricData[metricName]?.spo || []).map(item => ({
            x: new Date(item.timestamp).getTime(),
            y: item.value
          })).sort((a, b) => a.x - b.x),
          labels: []
        };

        return {
          metricName: `pgw.${metricName}`,
          nodeAData,
          nodeCData
        };
      });

      // Return first metric as primary
      const firstMetric = metricNames[0];
      return {
        metricName: `pgw.${firstMetric}`,
        unit: '',
        nodeAData: {
          data: (metricData[firstMetric]?.sne || []).map(item => ({
            x: new Date(item.timestamp).getTime(),
            y: item.value
          })).sort((a, b) => a.x - b.x),
          labels: []
        },
        nodeCData: {
          data: (metricData[firstMetric]?.spo || []).map(item => ({
            x: new Date(item.timestamp).getTime(),
            y: item.value
          })).sort((a, b) => a.x - b.x),
          labels: []
        },
        multipleMetrics
      };
    }

    // Single metric
    const metricName = metricNames[0];
    return {
      metricName: `pgw.${metricName}`,
      unit: '',
      nodeAData: {
        data: (metricData[metricName]?.sne || []).map(item => ({
          x: new Date(item.timestamp).getTime(),
          y: item.value
        })).sort((a, b) => a.x - b.x),
        labels: []
      },
      nodeCData: {
        data: (metricData[metricName]?.spo || []).map(item => ({
          x: new Date(item.timestamp).getTime(),
          y: item.value
        })).sort((a, b) => a.x - b.x),
        labels: []
      }
    };
  };

  if (loading && !data) {
    return (
      <div className="dashboard-loading">
        <div className="loading-spinner"></div>
        <p>Carregando dados do PGW/SAEGW...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="dashboard-error">
        <HiServer className="error-icon" />
        <h3>Erro ao Carregar Dados</h3>
        <p>{error}</p>
        <button onClick={fetchPGWData} className="retry-button">
          <HiRefresh /> Tentar Novamente
        </button>
      </div>
    );
  }

  return (
    <div className="elements-page">
      {/* Page Header - matches JSCP style */}
      <div className="page-header">
        <div className="header-content">
          <div className="header-info">
            <div className="header-icon">
              <HiServer />
            </div>
            <div>
              <h1>PGW/SAEGW Dashboard</h1>
              <p>Packet Gateway / System Architecture Evolution Gateway - Monitoramento SNE e SPO</p>
            </div>
          </div>

          {/* Controls */}
          <div className="header-controls" style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: '8px'
          }}>
            {/* Time range selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Período:</span>
                <select
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value)}
                  style={{
                    padding: '4px 8px',
                    fontSize: '12px',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-primary)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <option value="1h">Última 1 hora</option>
                  <option value="6h">Últimas 6 horas</option>
                  <option value="24h">Últimas 24 horas</option>
                </select>
              </div>

              {/* Auto-refresh interval selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <HiClock style={{ fontSize: '12px', color: 'var(--text-secondary)' }} />
                <select
                  value={refreshInterval}
                  onChange={(e) => setRefreshInterval(e.target.value)}
                  style={{
                    padding: '4px 8px',
                    fontSize: '12px',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-primary)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <option value="off">Sem auto-refresh</option>
                  <option value="30s">30 segundos</option>
                  <option value="1m">1 minuto</option>
                  <option value="5m">5 minutos</option>
                  <option value="15m">15 minutos</option>
                </select>
                <RefreshIndicator />
              </div>
            </div>

            {/* Refresh button */}
            <button
              onClick={fetchPGWData}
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

            {lastUpdate && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  Atualizado: {lastUpdate.toLocaleTimeString('pt-BR')}
                </span>
                {dataAge && dataAge > 60 && (
                  <span style={{
                    fontSize: '11px',
                    color: '#f59e0b',
                    backgroundColor: '#fef3c7',
                    padding: '2px 6px',
                    borderRadius: '4px'
                  }}>
                    ⚠️ Dados com {Math.round(dataAge / 60)}h de atraso
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SNE Health Cards - with container */}
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{
          fontSize: '20px',
          fontWeight: '600',
          color: 'var(--text-primary)',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <HiServer style={{ color: '#2563eb' }} />
          PGW SAEGW - SNE
        </h2>

        <div style={{
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '8px',
          padding: '16px',
          border: '1px solid var(--border-color)'
        }}>
          <div className="pgw-cards-grid">
            {renderHealthCard('CPU', getMetricValue('sne', 'health', 'cpu'), '%', { warning: 70, critical: 85 })}
            {renderHealthCard('Memory', getMetricValue('sne', 'health', 'memory'), '%', { warning: 80, critical: 90 })}
            {renderHealthCard('Flows', getMetricValue('sne', 'health', 'flows'), '', null)}
            {renderHealthCard('CAM', getMetricValue('sne', 'health', 'cam'), '%', { warning: 80, critical: 90 })}
            {renderHealthCard('Success', getMetricValue('sne', 'policy', 'successRate'), '%', { warning: 95, critical: 90 })}
          </div>
        </div>
      </div>

      {/* SPO Health Cards - with container */}
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{
          fontSize: '20px',
          fontWeight: '600',
          color: 'var(--text-primary)',
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <HiServer style={{ color: '#059669' }} />
          PGW SAEGW - SPO
        </h2>

        <div style={{
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '8px',
          padding: '16px',
          border: '1px solid var(--border-color)'
        }}>
          <div className="pgw-cards-grid">
            {renderHealthCard('CPU', getMetricValue('spo', 'health', 'cpu'), '%', { warning: 70, critical: 85 })}
            {renderHealthCard('Memory', getMetricValue('spo', 'health', 'memory'), '%', { warning: 80, critical: 90 })}
            {renderHealthCard('Flows', getMetricValue('spo', 'health', 'flows'), '', null)}
            {renderHealthCard('CAM', getMetricValue('spo', 'health', 'cam'), '%', { warning: 80, critical: 90 })}
            {renderHealthCard('Success', getMetricValue('spo', 'policy', 'successRate'), '%', { warning: 95, critical: 90 })}
          </div>
        </div>
      </div>

      {/* Health Metrics Comparison Chart */}
      <div style={{ marginBottom: '24px' }}>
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
          Health Metrics
        </h2>

        {(() => {
          const chartData = getChartData('health', ['cpu', 'memory', 'flows']);
          console.log('[PGW] Health chart data:', chartData);

          if (!chartData) {
            return (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-secondary)',
                borderRadius: '8px'
              }}>
                Carregando dados do gráfico...
              </div>
            );
          }

          return (
            <ComparisonChart
              {...chartData}
              systemName="pgw"
              hideTitle={true}
              chartType="line"
            />
          );
        })()}
      </div>

      {/* Policy Performance Comparison Chart */}
      <div style={{ marginBottom: '24px' }}>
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
          Policy Performance
        </h2>

        {(() => {
          const chartData = getChartData('policy', ['successRate']);
          console.log('[PGW] Policy chart data:', chartData);

          if (!chartData) {
            return (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-secondary)',
                borderRadius: '8px'
              }}>
                Carregando dados do gráfico...
              </div>
            );
          }

          return (
            <ComparisonChart
              {...chartData}
              systemName="pgw"
              hideTitle={true}
              chartType="line"
            />
          );
        })()}
      </div>
    </div>
  );
};

export default PGWDashboard;