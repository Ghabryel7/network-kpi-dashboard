/**
 * Optimized Metric Chart Component
 * Resolves flickering issues with smooth updates and proper memoization
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Line, Bar } from 'react-chartjs-2';
import { HiChartBar, HiX, HiZoomIn, HiZoomOut, HiRefresh, HiEye, HiEyeOff } from 'react-icons/hi';
import { useSmoothChartUpdates, getOptimizedChartOptions } from '../hooks/useSmoothChartUpdates.js';
import { formatMetricValue } from '../utils/formatters.js';
import { isRecentTimestamp } from '../utils/dateUtils.js';
import zoomPlugin from 'chartjs-plugin-zoom';

const OptimizedMetricChart = ({ 
  data, 
  metric, 
  chartColors, 
  themeColors, 
  onRemove,
  loading = false,
  chartType = 'line',  // Novo prop para tipo de gráfico
  stacked = false      // Novo prop para empilhamento
}) => {
  const chartInstanceRef = useRef(null);
  const [chartError, setChartError] = useState(null);
  
  const { setChartRef, updateChartSmooth, needsFullRebuild, isAnimating } = useSmoothChartUpdates(data, {
    enableSmoothing: true,
    debugMode: process.env.NODE_ENV === 'development'
  });

  // Interactive controls state
  const [nodeAVisible, setNodeAVisible] = useState(true);
  const [nodeCVisible, setNodeCVisible] = useState(true);
  const [isZoomed, setIsZoomed] = useState(false);

  // Memoized chart configuration with stunning visual enhancements
  const chartOptions = useMemo(() => {
    const baseOptions = {
      responsive: true,
      maintainAspectRatio: false,
      resizeDelay: 0,
      interaction: {
        intersect: false,
        mode: 'index'
      },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 14,
            padding: 20,
            font: {
              size: 13,
              weight: '600',
              family: 'Inter, system-ui, sans-serif'
            },
            color: themeColors.textSecondary,
            usePointStyle: true,
            pointStyle: 'circle',
            pointStyleWidth: 12
          }
        },
        title: {
          display: false, // We use custom header instead
        },
        tooltip: {
          enabled: true,
          mode: 'index',
          intersect: false,
          backgroundColor: themeColors.isDark ? 'rgba(17, 24, 39, 0.98)' : 'rgba(255, 255, 255, 0.98)',
          titleColor: themeColors.textPrimary,
          bodyColor: themeColors.textPrimary,
          borderColor: chartColors.metrics[metric.id] || '#6b7280',
          borderWidth: 2,
          cornerRadius: 16,
          displayColors: true,
          titleFont: {
            size: 15,
            weight: 'bold',
            family: 'Inter, system-ui, sans-serif'
          },
          bodyFont: {
            size: 14,
            weight: '500',
            family: 'Inter, system-ui, sans-serif'
          },
          footerFont: {
            size: 12,
            weight: '400',
            family: 'Inter, system-ui, sans-serif'
          },
          padding: 16,
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.15)',
          callbacks: {
            title: function(context) {
              const index = context[0].dataIndex;
              const dataPoint = data.processedData[index];
              if (dataPoint) {
                return `📅 ${dataPoint.fullDate} às ${dataPoint.shortTime}`;
              }
              return 'Dados não disponíveis';
            },
            label: function(context) {
              const value = context.parsed.y;
              const formattedValue = formatMetricValue(value, 2);
              const dataPoint = data.processedData[context.dataIndex];
              
              let label = `📊 ${metric.name}: ${formattedValue} ${metric.unit}`;
              
              // Add node information if available
              if (dataPoint?.node) {
                const nodeColor = dataPoint.node === 'node-a' ? '🔴' : '🟠';
                label += `\n${nodeColor} ${dataPoint.node.toUpperCase()}`;
              }
              
              // Add object ID if available
              if (dataPoint?.objectId) {
                label += `\n🏷️ Object: ${dataPoint.objectId}`;
              }
              
              return label;
            },
            afterLabel: function(context) {
              const dataPoint = data.processedData[context.dataIndex];
              const afterLabels = [];
              
              if (dataPoint?.isConsolidated) {
                afterLabels.push(`⚡ Consolidado de ${dataPoint.consolidatedFrom || 'múltiplos'} pontos`);
              }
              
              // Add system information
              if (dataPoint?.system) {
                afterLabels.push(`🖥️ Sistema: ${dataPoint.system.toUpperCase()}`);
              }
              
              return afterLabels.join('\n');
            },
            footer: function(context) {
              const values = data.chartData.map(d => d.value);
              if (values.length === 0) return '';
              
              const avg = values.reduce((a, b) => a + b, 0) / values.length;
              const min = Math.min(...values);
              const max = Math.max(...values);
              const current = values[values.length - 1];
              
              return [
                `📈 Atual: ${formatMetricValue(current, 2)} ${metric.unit}`,
                `📊 Média: ${formatMetricValue(avg, 2)} ${metric.unit}`,
                `📉 Min: ${formatMetricValue(min, 2)} | Max: ${formatMetricValue(max, 2)}`
              ].join('\n');
            }
          }
        },
        // Enhanced zoom and pan plugin configuration
        zoom: {
          zoom: {
            wheel: {
              enabled: false,  // Disabled to prevent accidental zoom on scroll
              speed: 0.1
            },
            pinch: {
              enabled: true
            },
            mode: 'x', // Only zoom on X axis for better UX
            scaleMode: 'x'
          },
          pan: {
            enabled: true,
            mode: 'x', // Only pan on X axis
            scaleMode: 'x'
          },
          limits: {
            y: {
              min: 0,
              max: 'original'
            },
            x: {
              min: 'original',
              max: 'original'
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          stacked: stacked,  // Suporte a empilhamento
          grid: {
            color: themeColors.gridColor,
            lineWidth: 1,
            drawBorder: false,
            borderDash: [2, 2],
            borderDashOffset: 2
          },
          border: {
            display: false
          },
          ticks: {
            color: themeColors.textSecondary,
            font: {
              size: 12,
              weight: '500',
              family: 'Inter, system-ui, sans-serif'
            },
            maxTicksLimit: 6,
            padding: 12,
            callback: function(value) {
              return formatMetricValue(value, 1);
            }
          }
        },
        x: {
          type: 'category', // Use category scale for better label handling
          stacked: stacked,  // Suporte a empilhamento
          grid: {
            color: themeColors.gridColor,
            lineWidth: 1,
            drawBorder: false,
            borderDash: [2, 2],
            borderDashOffset: 2
          },
          border: {
            display: false
          },
          ticks: {
            color: themeColors.textSecondary,
            font: {
              size: 11,
              weight: '500',
              family: 'Inter, system-ui, sans-serif'
            },
            maxTicksLimit: 8,
            maxRotation: 0,
            minRotation: 0,
            padding: 10,
            callback: function(value, index, values) {
              // Show fewer labels to prevent crowding
              if (values.length <= 8 || index % Math.ceil(values.length / 6) === 0) {
                return this.chart.data.labels[index];
              }
              return '';
            }
          }
        }
      },
      layout: {
        padding: {
          top: 24,
          right: 24,
          bottom: 24,
          left: 24
        }
      },
      elements: {
        point: {
          radius: 15, // MEGA ULTRA PONTOS - impossível não ver
          hoverRadius: 12,
          borderWidth: 4,
          hoverBorderWidth: 6,
          backgroundColor: function(context) {
            return context.parsed ? chartColors.metrics[metric.id] || '#6b7280' : 'transparent';
          },
          // ENHANCED POINT QUALITY
          pointStyle: 'circle',
          shadowOffsetX: 3,
          shadowOffsetY: 3,
          shadowBlur: 6,
          shadowColor: 'rgba(0, 0, 0, 0.4)' // Sombra mais forte
        },
        line: {
          borderWidth: 15, // MEGA ULTRA GROSSO - impossível não ver
          tension: 0.3, // Suavidade reduzida para melhor definição
          borderCapStyle: 'round',
          borderJoinStyle: 'round',
          // ADICIONAIS PARA QUALIDADE
          fill: true,
          stepped: false
        }
      },
      // Enhanced animations with tension
      animation: {
        duration: 1200,
        easing: 'easeInOutCubic',
        tension: {
          duration: 800,
          easing: 'easeOutElastic'
        }
      },
      // Improved hover interactions
      hover: {
        animationDuration: 300,
        intersect: false,
        mode: 'index'
      },
      // PROFESSIONAL RENDERING OPTIONS 
      devicePixelRatio: window.devicePixelRatio || 2, // High DPI support
      spanGaps: false, // Don't connect gaps in data
      normalized: true // Better performance
      // parsing: true by default - CRITICAL: Let Chart.js parse the data properly
    };

    return getOptimizedChartOptions(baseOptions);
  }, [metric, themeColors, chartColors, data?.processedData]);

  // Enhanced gradient creation function with better quality
  const createGradientFunction = useCallback((color) => {
    return (ctx, area) => {
      if (!ctx || !area) return `${color}20`;
      
      // HIGH QUALITY GRADIENT with more stops for smoothness
      const gradient = ctx.createLinearGradient(0, area.bottom, 0, area.top);
      gradient.addColorStop(0, color + '02');    // Almost transparent at bottom
      gradient.addColorStop(0.15, color + '08'); // Very subtle
      gradient.addColorStop(0.35, color + '20'); // Building opacity
      gradient.addColorStop(0.55, color + '35'); // Mid-range
      gradient.addColorStop(0.75, color + '50'); // Getting stronger
      gradient.addColorStop(0.9, color + '70');  // Strong at top
      gradient.addColorStop(1, color + '85');    // Maximum at very top
      
      return gradient;
    };
  }, []);

  // Enhanced chart data with stunning gradients and node-aware styling
  const memoizedChartData = useMemo(() => {
    if (!data?.chartData || data.chartData.length === 0) {
      return null;
    }

    const color = chartColors.metrics[metric.id] || '#6b7280';
    const createGradient = createGradientFunction(color);

    // Check if we have node-separated data
    const nodeAData = data.processedData?.filter(d => d.node === 'node-a') || [];
    const nodeCData = data.processedData?.filter(d => d.node === 'node-c') || [];
    
    const datasets = [];
    
    if (nodeAData.length > 0 && nodeCData.length > 0) {
      // Show separate datasets for Node-A and Node-C
      const nodeAChartData = nodeAData.map(d => ({
        x: d.shortTime || d.timestamp,
        y: d.value
      }));
      const nodeCChartData = nodeCData.map(d => ({
        x: d.shortTime || d.timestamp, 
        y: d.value
      }));
      
      datasets.push({
        label: `${metric.name} - Node A`,
        data: nodeAChartData,
        borderColor: chartColors.nodeA,
        backgroundColor: function(context) {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return chartColors.nodeA + '40'; // More opacity
          return createGradient(ctx, chartArea);
        },
        fill: true,
        tension: 0.3, // Less smooth for better definition
        borderWidth: 15, // MEGA ULTRA GROSSO
        pointBackgroundColor: chartColors.nodeA,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 4,
        pointRadius: 15, // MEGA ULTRA PONTOS
        pointHoverRadius: 12,
        pointHoverBackgroundColor: chartColors.nodeA,
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 6,
        // MELHOR QUALIDADE VISUAL
        borderCapStyle: 'round',
        borderJoinStyle: 'round',
        borderSkipped: false,
        // CRITICAL FIX: Enable proper data parsing for Node-A
        parsing: true,
        normalized: true
      });
      
      datasets.push({
        label: `${metric.name} - Node C`,
        data: nodeCChartData,
        borderColor: chartColors.nodeC,
        backgroundColor: function(context) {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return chartColors.nodeC + '40'; // More opacity
          return createGradient(ctx, chartArea); // Use same gradient function
        },
        fill: true,
        tension: 0.3, // Less smooth for better definition
        borderWidth: 15, // MEGA ULTRA GROSSO
        pointBackgroundColor: chartColors.nodeC,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 4,
        pointRadius: 15, // MEGA ULTRA PONTOS
        pointHoverRadius: 12,
        pointHoverBackgroundColor: chartColors.nodeC,
        pointHoverBorderColor: '#ffffff',
        pointHoverBorderWidth: 6,
        // MELHOR QUALIDADE VISUAL
        borderCapStyle: 'round',
        borderJoinStyle: 'round',
        borderSkipped: false,
        // CRITICAL FIX: Enable proper data parsing for Node-C
        parsing: true,
        normalized: true
      });
    } else {
      // Single dataset with enhanced styling - MEGA QUALIDADE
      datasets.push({
        label: metric.name,
        data: data.chartData.map(item => item.value),
        borderColor: color,
        backgroundColor: function(context) {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return color + '40'; // More opacity
          return createGradient(ctx, chartArea);
        },
        fill: true,
        tension: 0.3, // Less smooth for better definition
        borderWidth: 15, // MEGA ULTRA GROSSO - impossível não ver
        pointBackgroundColor: color,
        pointBorderColor: themeColors.isDark ? '#1f2937' : '#ffffff',
        pointBorderWidth: 4,
        pointRadius: 15, // MEGA ULTRA PONTOS
        pointHoverRadius: 12,
        pointHoverBackgroundColor: color,
        pointHoverBorderColor: themeColors.isDark ? '#1f2937' : '#ffffff',
        pointHoverBorderWidth: 6,
        // MEGA QUALIDADE VISUAL
        pointStyle: 'circle',
        borderCapStyle: 'round',
        borderJoinStyle: 'round',
        borderSkipped: false,
        // EFEITOS VISUAIS ADICIONAIS
        shadowOffsetX: 2,
        shadowOffsetY: 2,
        shadowBlur: 4,
        shadowColor: 'rgba(0, 0, 0, 0.3)',
        // CRITICAL FIX: Let Chart.js handle data parsing
        parsing: true, // Enable parsing for proper data handling
        normalized: true // Use normalized data for better performance
      });
    }

    return {
      labels: data.chartData.map(item => item.shortTime),
      datasets
    };
  }, [data?.chartData, data?.processedData, metric, chartColors, themeColors]);

  // Chart update effect with smooth transitions
  useEffect(() => {
    if (!chartInstanceRef.current || !memoizedChartData) return;

    // Try smooth update first
    const smoothUpdateSuccessful = updateChartSmooth(memoizedChartData);
    
    if (!smoothUpdateSuccessful) {
      // Fall back to full update if smooth update fails
      chartInstanceRef.current.data = memoizedChartData;
      chartInstanceRef.current.update('active');
    }
  }, [memoizedChartData, updateChartSmooth]);

  // Chart reference callback with error handling
  const handleChartRef = useCallback((chartInstance) => {
    try {
      chartInstanceRef.current = chartInstance;
      setChartRef(chartInstance);
      setChartError(null); // Clear any previous errors
    } catch (error) {
      console.error('[CHART] Error setting chart reference:', error);
      setChartError('Failed to initialize chart');
    }
  }, [setChartRef]);

  // Interactive control functions
  const handleZoomIn = useCallback(() => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.zoom(1.2);
      setIsZoomed(true);
    }
  }, []);

  const handleZoomOut = useCallback(() => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.zoom(0.8);
      setIsZoomed(true);
    }
  }, []);

  const handleResetZoom = useCallback(() => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.resetZoom();
      setIsZoomed(false);
    }
  }, []);

  const toggleNodeVisibility = useCallback((node) => {
    if (!chartInstanceRef.current) return;
    
    const chart = chartInstanceRef.current;
    const datasetIndex = node === 'node-a' ? 0 : 1;
    
    if (chart.data.datasets[datasetIndex]) {
      const meta = chart.getDatasetMeta(datasetIndex);
      meta.hidden = !meta.hidden;
      chart.update();
      
      if (node === 'node-a') {
        setNodeAVisible(!meta.hidden);
      } else {
        setNodeCVisible(!meta.hidden);
      }
    }
  }, []);

  // Cleanup effect for component unmount
  useEffect(() => {
    return () => {
      if (chartInstanceRef.current) {
        try {
          chartInstanceRef.current.destroy();
        } catch (error) {
          console.warn('[CHART] Error destroying chart instance:', error);
        }
        chartInstanceRef.current = null;
      }
    };
  }, []);

  // Chart error state
  if (chartError) {
    return (
      <div className="chart-error-state">
        <HiX className="error-icon" />
        <p>Erro ao renderizar gráfico de {metric.name}</p>
        <span className="error-subtitle">{chartError}</span>
        <button 
          className="retry-chart-btn"
          onClick={() => {
            setChartError(null);
            // Force re-render by updating chart data dependency
            if (chartInstanceRef.current) {
              chartInstanceRef.current.destroy();
              chartInstanceRef.current = null;
            }
          }}
        >
          Tentar Novamente
        </button>
      </div>
    );
  }

  // Loading state
  if (loading && (!data || !data.chartData || data.chartData.length === 0)) {
    return (
      <div className="chart-loading-state">
        <div className="loading-spinner"></div>
        <p>Carregando dados de {metric.name}...</p>
      </div>
    );
  }

  // Empty state
  if (!loading && (!data || !data.chartData || data.chartData.length === 0)) {
    return (
      <div className="chart-empty-state">
        <HiChartBar className="empty-icon" />
        <p>Nenhum dado disponível para {metric.name}</p>
        <span className="empty-subtitle">Dados podem ainda estar sendo coletados</span>
      </div>
    );
  }

  // Status indicator
  const lastUpdate = data.chartData[data.chartData.length - 1]?.rawTimestamp;
  const isRecent = isRecentTimestamp(lastUpdate);
  
  // Check if we have node-separated data for controls
  const hasNodeData = data?.processedData?.some(d => d.node) || false;
  
  return (
    <div className="dynamic-chart-card">
      <div className="chart-header">
        <div className="chart-title-section">
          <h3 className="chart-title">{metric.name}</h3>
          <span className="chart-subtitle">{metric.description}</span>
        </div>
        <div className="chart-controls">
          {/* Interactive Controls */}
          <div className="chart-interactive-controls">
            {/* Zoom Controls */}
            <div className="control-group">
              <button 
                className="control-btn zoom-btn"
                onClick={handleZoomIn}
                title="Zoom In"
              >
                <HiZoomIn />
              </button>
              <button 
                className="control-btn zoom-btn"
                onClick={handleZoomOut}
                title="Zoom Out"
              >
                <HiZoomOut />
              </button>
              {isZoomed && (
                <button 
                  className="control-btn reset-btn"
                  onClick={handleResetZoom}
                  title="Reset Zoom"
                >
                  <HiRefresh />
                </button>
              )}
            </div>
            
            {/* Node Visibility Controls (only if node data exists) */}
            {hasNodeData && (
              <div className="control-group node-controls">
                <button 
                  className={`control-btn node-btn ${nodeAVisible ? 'node-visible' : 'node-hidden'}`}
                  onClick={() => toggleNodeVisibility('node-a')}
                  title={`${nodeAVisible ? 'Hide' : 'Show'} Node-A`}
                  style={{ color: chartColors.nodeA }}
                >
                  {nodeAVisible ? <HiEye /> : <HiEyeOff />}
                  <span>A</span>
                </button>
                <button 
                  className={`control-btn node-btn ${nodeCVisible ? 'node-visible' : 'node-hidden'}`}
                  onClick={() => toggleNodeVisibility('node-c')}
                  title={`${nodeCVisible ? 'Hide' : 'Show'} Node-C`}
                  style={{ color: chartColors.nodeC }}
                >
                  {nodeCVisible ? <HiEye /> : <HiEyeOff />}
                  <span>C</span>
                </button>
              </div>
            )}
          </div>

          <div className="chart-status">
            {isAnimating && (
              <span className="status-indicator status-updating">Atualizando...</span>
            )}
          </div>
          <button 
            className="remove-chart-btn"
            onClick={onRemove}
            title="Remover gráfico"
          >
            ✕
          </button>
        </div>
      </div>
      
      <div className="chart-container">
        {memoizedChartData && !chartError && (
          <>
            {chartType === 'bar' ? (
              <Bar
                ref={handleChartRef}
                data={memoizedChartData}
                options={chartOptions}
                onError={(error) => {
                  console.error('[CHART] Bar Chart.js error:', error);
                  setChartError('Bar chart rendering failed');
                }}
              />
            ) : (
              <Line 
                ref={handleChartRef}
                data={memoizedChartData} 
                options={chartOptions}
                onError={(error) => {
                  console.error('[CHART] Line Chart.js error:', error);
                  setChartError('Line chart rendering failed');
                }}
              />
            )}
          </>
        )}
      </div>
      
      <div className="chart-stats">
        {data.processedData && (() => {
          // Check if we have node-separated data
          const nodeAData = data.processedData?.filter(d => d.node === 'node-a') || [];
          const nodeCData = data.processedData?.filter(d => d.node === 'node-c') || [];

          if (nodeAData.length > 0 && nodeCData.length > 0) {
            // Show stats for both nodes separately
            const nodeAValues = nodeAData.map(d => d.value);
            const nodeCValues = nodeCData.map(d => d.value);

            const nodeAStats = {
              current: nodeAValues[nodeAValues.length - 1] || 0,
              avg: nodeAValues.reduce((a, b) => a + b, 0) / nodeAValues.length,
              min: Math.min(...nodeAValues),
              max: Math.max(...nodeAValues)
            };

            const nodeCStats = {
              current: nodeCValues[nodeCValues.length - 1] || 0,
              avg: nodeCValues.reduce((a, b) => a + b, 0) / nodeCValues.length,
              min: Math.min(...nodeCValues),
              max: Math.max(...nodeCValues)
            };

            return (
              <>
                <div className="stat-item node-stats">
                  <div className="stat-metric-info">
                    <div
                      className="stat-color-indicator"
                      style={{ backgroundColor: chartColors.metrics[metric.id] || '#6b7280' }}
                    ></div>
                    <span className="stat-metric-name">{metric.name}</span>
                  </div>

                  <div className="node-stats-container">
                    <div className="node-stat-group">
                      <div className="node-stat-header">
                        <div
                          className="node-color-indicator"
                          style={{ backgroundColor: chartColors.nodeA }}
                        ></div>
                        <span className="node-label">Node A</span>
                      </div>
                      <div className="stat-values">
                        <div className="stat-value-item">
                          <span className="stat-label">Atual:</span>
                          <span className="stat-value">{formatMetricValue(nodeAStats.current, 1)}</span>
                        </div>
                        <div className="stat-value-item">
                          <span className="stat-label">Média:</span>
                          <span className="stat-value">{formatMetricValue(nodeAStats.avg, 1)}</span>
                        </div>
                        <div className="stat-value-item">
                          <span className="stat-label">Min/Max:</span>
                          <span className="stat-value">{formatMetricValue(nodeAStats.min, 1)} / {formatMetricValue(nodeAStats.max, 1)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="node-stat-group">
                      <div className="node-stat-header">
                        <div
                          className="node-color-indicator"
                          style={{ backgroundColor: chartColors.nodeC }}
                        ></div>
                        <span className="node-label">Node C</span>
                      </div>
                      <div className="stat-values">
                        <div className="stat-value-item">
                          <span className="stat-label">Atual:</span>
                          <span className="stat-value">{formatMetricValue(nodeCStats.current, 1)}</span>
                        </div>
                        <div className="stat-value-item">
                          <span className="stat-label">Média:</span>
                          <span className="stat-value">{formatMetricValue(nodeCStats.avg, 1)}</span>
                        </div>
                        <div className="stat-value-item">
                          <span className="stat-label">Min/Max:</span>
                          <span className="stat-value">{formatMetricValue(nodeCStats.min, 1)} / {formatMetricValue(nodeCStats.max, 1)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            );
          } else {
            // Single metric display (fallback to original chart data)
            const values = data.chartData?.map(d => d.value) || [];
            if (values.length === 0) return null;

            const current = values[values.length - 1] || 0;
            const avg = values.reduce((a, b) => a + b, 0) / values.length;
            const min = Math.min(...values);
            const max = Math.max(...values);

            return (
              <>
                <div className="stat-item current">
                  <div className="stat-metric-info">
                    <div
                      className="stat-color-indicator"
                      style={{ backgroundColor: chartColors.metrics[metric.id] || '#6b7280' }}
                    ></div>
                    <span className="stat-metric-name">{metric.name}</span>
                  </div>
                  <div className="stat-values">
                    <div className="stat-value-item">
                      <span className="stat-label">Atual:</span>
                      <span className="stat-value">{formatMetricValue(current, 1)}</span>
                    </div>
                    <div className="stat-value-item">
                      <span className="stat-label">Média:</span>
                      <span className="stat-value">{formatMetricValue(avg, 1)}</span>
                    </div>
                    <div className="stat-value-item">
                      <span className="stat-label">Min:</span>
                      <span className="stat-value">{formatMetricValue(min, 1)}</span>
                    </div>
                    <div className="stat-value-item">
                      <span className="stat-label">Max:</span>
                      <span className="stat-value">{formatMetricValue(max, 1)}</span>
                    </div>
                  </div>
                </div>
              </>
            );
          }
        })()}
      </div>
    </div>
  );
};

export default OptimizedMetricChart;