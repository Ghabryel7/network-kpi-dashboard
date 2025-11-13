import { useRef, useEffect, useState, useMemo } from 'react';
import { Line, Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';
import 'chartjs-adapter-date-fns';
import { getOptimizedConfig } from '../config/chartConfig';
import './ComparisonChart.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  zoomPlugin
);

const ComparisonChart = ({
  metricName,
  unit,
  nodeAData,
  nodeCData,
  systemName,
  hideTitle = false,
  multipleMetrics = null,  // Array of additional metrics for multi-line charts
  chartType = 'line',      // Novo prop para tipo de gráfico
  stacked = false,         // Novo prop para empilhamento
  labels = null            // Novo prop para labels customizados
}) => {
  const chartRefA = useRef(null);
  const chartRefC = useRef(null);
  const containerRef = useRef(null); // 🚀 ULTRA-PERF: Lazy loading container
  const [chartError, setChartError] = useState(null);
  const [isVisible, setIsVisible] = useState(false); // 🚀 ULTRA-PERF: Visibility state
  const [shouldRender, setShouldRender] = useState(false); // 🚀 ULTRA-PERF: Render state

  // 🚀 ULTRA-PERFORMANCE: Intersection Observer for lazy loading
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            console.log(`[LAZY-LOAD] 👁️ Chart ${metricName} is visible, starting render...`);
            setIsVisible(true);

            // Start rendering after a small delay to prevent blocking
            setTimeout(() => {
              setShouldRender(true);
              console.log(`[LAZY-LOAD] ✅ Chart ${metricName} render started - shouldRender set to true`);
            }, 100);

            // Stop observing once visible
            observer.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: '100px', // Start loading 100px before chart enters viewport
        threshold: 0.1       // Trigger when 10% of chart is visible
      }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      if (containerRef.current) {
        observer.unobserve(containerRef.current);
      }
    };
  }, [metricName]);

  // Format metric name for display
  const formatMetricName = (name) => {
    if (!name || typeof name !== 'string') return '';
    return name
      .replace(/\./g, ' ')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase());
  };

  // Get custom label for metric or fallback to formatted name
  const getMetricLabel = (metricName, index = 0) => {
    if (labels && Array.isArray(labels) && labels[index]) {
      return labels[index];
    }
    return formatMetricName(metricName);
  };

  // Chart configuration for consistent styling between nodes
  const getChartOptions = useMemo(() => (nodeType, maxYValue) => {
    const baseConfig = getOptimizedConfig(chartType, {
      plugins: {
        legend: {
          display: false // Hide legend for comparison view
        }
      }
    });

    return {
      ...baseConfig,
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        ...baseConfig.plugins,
        title: {
          display: false
        },
        legend: {
          // Always show legend when there's data (to show Node-A/Node-C identification)
          display: true,
          position: 'top',
          labels: {
            usePointStyle: true,
            padding: 8,
            font: {
              size: 10
            },
            filter: function(legendItem, chartData) {
              // Only show legend items that have actual data
              const dataset = chartData.datasets[legendItem.datasetIndex];
              return dataset && dataset.data && dataset.data.length > 0;
            }
          }
        },
        tooltip: {
          enabled: true,
          mode: 'index',
          intersect: false,
          backgroundColor: 'rgba(0, 0, 0, 0.9)',
          titleColor: '#ffffff',
          bodyColor: '#ffffff',
          borderColor: nodeType === 'Node-A' ? '#ef4444' : '#f97316',
          borderWidth: 2,
          displayColors: true,
          usePointStyle: true,
          padding: 12,
          titleFont: {
            size: 14,
            weight: 'bold'
          },
          bodyFont: {
            size: 13
          },
          callbacks: {
            title: function(tooltipItems) {
              if (tooltipItems.length > 0) {
                try {
                  const timestamp = tooltipItems[0].parsed.x;
                  const date = new Date(timestamp);

                  if (isNaN(date.getTime())) {
                    return 'Data inválida';
                  }

                  return `📊 ${nodeType} - ${date.toLocaleDateString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                  })} ${date.toLocaleTimeString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}`;
                } catch (error) {
                  return 'Data inválida';
                }
              }
              return '';
            },
            label: function(context) {
              const value = context.parsed.y;
              const formattedValue = value >= 1000 ?
                (value / 1000).toFixed(2) + 'K' :
                value.toFixed(1);

              // Get the dataset color
              const datasetColor = context.dataset.borderColor;
              const metricName = context.dataset.label.replace(` (${nodeType})`, '');

              return `${metricName}: ${formattedValue} ${unit || ''}`;
            },
            labelColor: function(context) {
              return {
                borderColor: context.dataset.borderColor,
                backgroundColor: context.dataset.borderColor,
                borderWidth: 2,
                borderRadius: 4
              };
            }
          }
        },
        zoom: {
          zoom: {
            wheel: {
              enabled: true,
            },
            pinch: {
              enabled: true
            },
            mode: 'x',
          },
          pan: {
            enabled: true,
            mode: 'x',
          }
        }
      },
      scales: {
        ...baseConfig.scales,
        x: {
          ...baseConfig.scales.x,
          stacked: stacked,  // Suporte a empilhamento
          time: {
            ...baseConfig.scales.x.time,
            tooltipFormat: 'dd/MM/yyyy HH:mm:ss',
            unit: 'minute',
            stepSize: 5
          },
          ticks: {
            ...baseConfig.scales.x.ticks,
            callback: function(value, index, ticks) {
              // Converte timestamp UTC para horário de Brasília
              const date = new Date(value);
              return date.toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'America/Sao_Paulo'
              });
            }
          }
        },
        y: {
          ...baseConfig.scales.y,
          beginAtZero: true,
          stacked: stacked,  // Suporte a empilhamento
          max: maxYValue, // Synchronized scale across both nodes
        }
      }
    };
  }, [chartType, stacked]);


  // Memoized dataset builders for performance
  const buildNodeADatasets = useMemo(() => {

    const datasets = [];

    // Add primary metric
    datasets.push({
      label: `${getMetricLabel(metricName, 0)} (Node-A)`,
      data: nodeAData?.data || [],
      borderColor: '#ef4444',
      backgroundColor: (context) => {
        const ctx = context.chart.ctx;
        const gradient = ctx.createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, 'rgba(239, 68, 68, 0.4)');
        gradient.addColorStop(0.5, 'rgba(239, 68, 68, 0.2)');
        gradient.addColorStop(1, 'rgba(239, 68, 68, 0.05)');
        return gradient;
      },
      fill: true,
      pointRadius: 0, // FASE 3: Remover pontos visíveis
      pointHoverRadius: 6,
      pointBackgroundColor: '#ef4444',
      pointBorderColor: '#ffffff',
      pointBorderWidth: 2,
      tension: 0.4, // Curvas mais suaves
      borderWidth: 3
    });

    // Add additional metrics if provided - using same area style
    if (multipleMetrics && Array.isArray(multipleMetrics)) {
      const colors = [
        { border: '#3b82f6', rgba: '59, 130, 246' },
        { border: '#10b981', rgba: '16, 185, 129' },
        { border: '#8b5cf6', rgba: '139, 92, 246' },
        { border: '#f59e0b', rgba: '245, 158, 11' }
      ];

      multipleMetrics.forEach((metric, index) => {
        if (metric.nodeAData?.data) {
          const color = colors[index % colors.length];
          datasets.push({
            label: `${getMetricLabel(metric.metricName, index + 1)} (Node-A)`,
            data: metric.nodeAData.data || [],
            borderColor: color.border,
            backgroundColor: (context) => {
              const ctx = context.chart.ctx;
              const gradient = ctx.createLinearGradient(0, 0, 0, 400);
              gradient.addColorStop(0, `rgba(${color.rgba}, 0.4)`);
              gradient.addColorStop(0.5, `rgba(${color.rgba}, 0.2)`);
              gradient.addColorStop(1, `rgba(${color.rgba}, 0.05)`);
              return gradient;
            },
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 6,
            pointBackgroundColor: color.border,
            pointBorderColor: '#ffffff',
            pointBorderWidth: 2,
            tension: 0.4,
            borderWidth: 3
          });
        }
      });
    }

    return datasets;
  }, [nodeAData, metricName, multipleMetrics, chartType]);

  const nodeAChartData = useMemo(() => ({
    datasets: buildNodeADatasets
  }), [buildNodeADatasets]);

  // Memoized dataset builders for Node-C
  const buildNodeCDatasets = useMemo(() => {
    const datasets = [];

    // Add primary metric
    datasets.push({
      label: `${getMetricLabel(metricName, 0)} (Node-C)`,
      data: nodeCData?.data || [],
      borderColor: '#f97316',
      backgroundColor: (context) => {
        const ctx = context.chart.ctx;
        const gradient = ctx.createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, 'rgba(249, 115, 22, 0.4)');
        gradient.addColorStop(0.5, 'rgba(249, 115, 22, 0.2)');
        gradient.addColorStop(1, 'rgba(249, 115, 22, 0.05)');
        return gradient;
      },
      fill: true,
      pointRadius: 0, // FASE 3: Remover pontos visíveis
      pointHoverRadius: 6,
      pointBackgroundColor: '#f97316',
      pointBorderColor: '#ffffff',
      pointBorderWidth: 2,
      tension: 0.4, // Curvas mais suaves
      borderWidth: 3
    });

    // Add additional metrics if provided - using same area style
    if (multipleMetrics && Array.isArray(multipleMetrics)) {
      const colors = [
        { border: '#3b82f6', rgba: '59, 130, 246' },
        { border: '#10b981', rgba: '16, 185, 129' },
        { border: '#8b5cf6', rgba: '139, 92, 246' },
        { border: '#f59e0b', rgba: '245, 158, 11' }
      ];

      multipleMetrics.forEach((metric, index) => {
        if (metric.nodeCData?.data) {
          const color = colors[index % colors.length];
          datasets.push({
            label: `${getMetricLabel(metric.metricName, index + 1)} (Node-C)`,
            data: metric.nodeCData.data || [],
            borderColor: color.border,
            backgroundColor: (context) => {
              const ctx = context.chart.ctx;
              const gradient = ctx.createLinearGradient(0, 0, 0, 400);
              gradient.addColorStop(0, `rgba(${color.rgba}, 0.4)`);
              gradient.addColorStop(0.5, `rgba(${color.rgba}, 0.2)`);
              gradient.addColorStop(1, `rgba(${color.rgba}, 0.05)`);
              return gradient;
            },
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 6,
            pointBackgroundColor: color.border,
            pointBorderColor: '#ffffff',
            pointBorderWidth: 2,
            tension: 0.4,
            borderWidth: 3
          });
        }
      });
    }

    return datasets;
  }, [nodeCData, metricName, multipleMetrics, chartType]);

  const nodeCChartData = useMemo(() => ({
    datasets: buildNodeCDatasets
  }), [buildNodeCDatasets]);

  // Calculate statistics - handle multiple datasets
  const calculateStats = (data, additionalData = null) => {
    const allValues = [];

    // Add primary data
    if (data?.data && data.data.length > 0) {
      allValues.push(...data.data.map(d => d.y));
    }

    // Add additional metrics data
    if (additionalData && Array.isArray(additionalData)) {
      additionalData.forEach(metric => {
        if (metric?.data && metric.data.length > 0) {
          allValues.push(...metric.data.map(d => d.y));
        }
      });
    }

    if (allValues.length === 0) {
      return { latest: 0, average: 0, max: 0, min: 0 };
    }

    const latest = allValues[allValues.length - 1] || 0;
    const average = allValues.reduce((sum, val) => sum + val, 0) / allValues.length;
    const max = Math.max(...allValues);
    const min = Math.min(...allValues);

    return { latest, average, max, min };
  };

  const nodeAAdditionalData = multipleMetrics ? multipleMetrics.map(m => m.nodeAData).filter(Boolean) : null;
  const nodeCAdditionalData = multipleMetrics ? multipleMetrics.map(m => m.nodeCData).filter(Boolean) : null;

  const nodeAStats = calculateStats(nodeAData, nodeAAdditionalData);
  const nodeCStats = calculateStats(nodeCData, nodeCAdditionalData);

  // Calculate global max for synchronized Y-axis scale
  const globalMax = Math.max(nodeAStats.max, nodeCStats.max);
  const globalMin = Math.min(nodeAStats.min, nodeCStats.min);

  // Add 10% padding to the max value for better visualization
  const yAxisMax = globalMax > 0 ? globalMax * 1.1 : 100;

  const formatValue = (value) => {
    if (value >= 1000) {
      return (value / 1000).toFixed(2) + 'K';
    }
    return value.toFixed(1);
  };

  const hasNodeAData = nodeAData?.data && nodeAData.data.length > 0;
  const hasNodeCData = nodeCData?.data && nodeCData.data.length > 0;


  useEffect(() => {
    // Reset error when data changes
    setChartError(null);
  }, [metricName, nodeAData, nodeCData]);

  if (chartError) {
    return (
      <div className="comparison-chart-container error">
        <div className="chart-error">
          <h4>Erro no Gráfico</h4>
          <p>{chartError}</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="comparison-chart-container">
      {!hideTitle && (
        <div className="comparison-header">
          <h3 className="metric-title">{formatMetricName(metricName)}</h3>
          <div className="metric-unit">{unit}</div>
          {/* 🚀 ULTRA-PERF: Loading indicator */}
          {isVisible && !shouldRender && (
            <div className="chart-loading" style={{ fontSize: '12px', color: '#666', marginLeft: '10px' }}>
              ⚡ Loading chart...
            </div>
          )}
        </div>
      )}

      {/* 🚀 ULTRA-PERF: Lazy loading placeholder or actual charts */}
      {!shouldRender ? (
        <div className="charts-row lazy-placeholder" style={{
          height: '300px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f8f9fa',
          border: '1px dashed #ddd',
          borderRadius: '8px',
          margin: '10px 0'
        }}>
          <div style={{ textAlign: 'center', color: '#666' }}>
            {isVisible ? (
              <>
                <div>⚡ Loading chart...</div>
                <div style={{ fontSize: '12px', marginTop: '5px' }}>Optimizing render performance</div>
              </>
            ) : (
              <>
                <div>📊 Chart ready</div>
                <div style={{ fontSize: '12px', marginTop: '5px' }}>Will load when visible</div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="charts-row">
          {/* Node-A Chart */}
          <div className="chart-column node-a-column">
            <div className="chart-wrapper">
              {hasNodeAData ? (
                <>
                  <div className="chart-canvas-container" style={{ height: '280px' }}>
                    {chartType === 'bar' ? (
                      <Bar
                        ref={chartRefA}
                        data={nodeAChartData}
                        options={getChartOptions('Node-A', yAxisMax)}
                        onError={(error) => setChartError(`Node-A Bar: ${error.message}`)}
                      />
                    ) : (
                      <Line
                        ref={chartRefA}
                        data={nodeAChartData}
                        options={getChartOptions('Node-A', yAxisMax)}
                        onError={(error) => setChartError(`Node-A Line: ${error.message}`)}
                      />
                    )}
                  </div>

                  {/* Statistics positioned below chart */}
                  <div className="chart-overlay-stats">
                    {/* Table Header */}
                    <div className="stats-header">
                      <div></div>
                      <span>Métrica</span>
                      <div>Atual</div>
                      <div>Média</div>
                      <div>Máx</div>
                      <div>Mín</div>
                    </div>
                    {/* Primary metric stats */}
                    <div className="stats-single-line">
                      <div className="stat-color-indicator" style={{ backgroundColor: '#ef4444' }}></div>
                      <span className="stat-metric-name">{formatMetricName(metricName)}</span>
                      <div className="stat-compact"><strong>{formatValue(nodeAStats.latest)}</strong></div>
                      <div className="stat-compact"><strong>{formatValue(nodeAStats.average)}</strong></div>
                      <div className="stat-compact"><strong>{formatValue(nodeAStats.max)}</strong></div>
                      <div className="stat-compact"><strong>{formatValue(nodeAStats.min)}</strong></div>
                    </div>

                    {/* Additional metrics stats */}
                    {multipleMetrics && multipleMetrics.map((metric, index) => {
                      if (metric.nodeAData?.data && metric.nodeAData.data.length > 0) {
                        const colors = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'];
                        const color = colors[index % colors.length];
                        const metricStats = calculateStats(metric.nodeAData);

                        return (
                          <div key={`nodeA-${metric.metricName}-${index}`} className="stats-single-line">
                            <div className="stat-color-indicator" style={{ backgroundColor: color }}></div>
                            <span className="stat-metric-name">{formatMetricName(metric.metricName)}</span>
                            <div className="stat-compact"><strong>{formatValue(metricStats.latest)}</strong></div>
                            <div className="stat-compact"><strong>{formatValue(metricStats.average)}</strong></div>
                            <div className="stat-compact"><strong>{formatValue(metricStats.max)}</strong></div>
                            <div className="stat-compact"><strong>{formatValue(metricStats.min)}</strong></div>
                          </div>
                        );
                      }
                      return null;
                    })}
                  </div>
                </>
              ) : (
                <div className="no-data-state">
                  <div className="no-data-icon">📊</div>
                  <span>Sem dados Node-A</span>
                </div>
              )}
            </div>
          </div>

          {/* Node-C Chart */}
          <div className="chart-column node-c-column">
            <div className="chart-wrapper">
              {hasNodeCData ? (
                <>
                  <div className="chart-canvas-container" style={{ height: '280px' }}>
                    {chartType === 'bar' ? (
                      <Bar
                        ref={chartRefC}
                        data={nodeCChartData}
                        options={getChartOptions('Node-C', yAxisMax)}
                        onError={(error) => setChartError(`Node-C Bar: ${error.message}`)}
                      />
                    ) : (
                      <Line
                        ref={chartRefC}
                        data={nodeCChartData}
                        options={getChartOptions('Node-C', yAxisMax)}
                        onError={(error) => setChartError(`Node-C Line: ${error.message}`)}
                      />
                    )}
                  </div>

                  {/* Statistics positioned below chart */}
                  <div className="chart-overlay-stats">
                    {/* Table Header */}
                    <div className="stats-header">
                      <div></div>
                      <span>Métrica</span>
                      <div>Atual</div>
                      <div>Média</div>
                      <div>Máx</div>
                      <div>Mín</div>
                    </div>
                    {/* Primary metric stats */}
                    <div className="stats-single-line">
                      <div className="stat-color-indicator" style={{ backgroundColor: '#f97316' }}></div>
                      <span className="stat-metric-name">{formatMetricName(metricName)}</span>
                      <div className="stat-compact"><strong>{formatValue(nodeCStats.latest)}</strong></div>
                      <div className="stat-compact"><strong>{formatValue(nodeCStats.average)}</strong></div>
                      <div className="stat-compact"><strong>{formatValue(nodeCStats.max)}</strong></div>
                      <div className="stat-compact"><strong>{formatValue(nodeCStats.min)}</strong></div>
                    </div>

                    {/* Additional metrics stats */}
                    {multipleMetrics && multipleMetrics.map((metric, index) => {
                      if (metric.nodeCData?.data && metric.nodeCData.data.length > 0) {
                        const colors = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b'];
                        const color = colors[index % colors.length];
                        const metricStats = calculateStats(metric.nodeCData);

                        return (
                          <div key={`nodeC-${metric.metricName}-${index}`} className="stats-single-line">
                            <div className="stat-color-indicator" style={{ backgroundColor: color }}></div>
                            <span className="stat-metric-name">{formatMetricName(metric.metricName)}</span>
                            <div className="stat-compact"><strong>{formatValue(metricStats.latest)}</strong></div>
                            <div className="stat-compact"><strong>{formatValue(metricStats.average)}</strong></div>
                            <div className="stat-compact"><strong>{formatValue(metricStats.max)}</strong></div>
                            <div className="stat-compact"><strong>{formatValue(metricStats.min)}</strong></div>
                          </div>
                        );
                      }
                      return null;
                    })}
                  </div>
                </>
              ) : (
                <div className="no-data-state">
                  <div className="no-data-icon">📊</div>
                  <span>Sem dados Node-C</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ComparisonChart;