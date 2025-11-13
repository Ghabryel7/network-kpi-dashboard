import { useRef, useCallback } from 'react';

/**
 * Hook para gerenciar atualizações suaves de gráficos Chart.js
 */
export const useSmoothChartUpdates = (data, options = {}) => {
  const chartRef = useRef(null);
  const lastUpdateTime = useRef(0);
  const animationFrameId = useRef(null);

  const setChartRef = useCallback((chart) => {
    chartRef.current = chart;
  }, []);

  const updateChartSmooth = useCallback((newData) => {
    if (!chartRef.current || !newData) return false;

    const now = Date.now();
    const timeSinceLastUpdate = now - lastUpdateTime.current;

    // Throttle updates to avoid excessive re-renders
    if (timeSinceLastUpdate < 100) {
      return false;
    }

    try {
      chartRef.current.data = newData;
      chartRef.current.update('none');
      lastUpdateTime.current = now;
      return true;
    } catch (error) {
      console.warn('Failed to update chart smoothly:', error);
      return false;
    }
  }, []);

  const needsFullRebuild = useCallback(() => {
    return false; // For now, always try smooth updates first
  }, []);

  const isAnimating = useCallback(() => {
    return false; // Not implementing animation detection for now
  }, []);

  return {
    setChartRef,
    updateChartSmooth,
    needsFullRebuild,
    isAnimating
  };
};

/**
 * Configurações otimizadas do Chart.js com timezone brasileiro
 */
export const getOptimizedChartOptions = (baseOptions = {}) => {
  const optimizedOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      intersect: false,
      mode: 'index'
    },
    animation: {
      duration: 300
    },
    scales: {
      x: {
        type: 'time',
        time: {
          displayFormats: {
            millisecond: 'HH:mm:ss',
            second: 'HH:mm:ss',
            minute: 'HH:mm',
            hour: 'HH:mm',
            day: 'dd/MM',
            week: 'dd/MM',
            month: 'MM/yyyy',
            quarter: 'MM/yyyy',
            year: 'yyyy'
          },
          tooltipFormat: 'dd/MM/yyyy HH:mm:ss',
          unit: 'minute',
          stepSize: 5
        },
        adapters: {
          date: {
            locale: 'pt-BR'
          }
        },
        ticks: {
          maxTicksLimit: 8,
          callback: function(value) {
            // O timestamp já foi ajustado para horário brasileiro no processamento dos dados
            const date = new Date(value);
            return date.toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit'
            });
          }
        },
        grid: {
          color: 'rgba(0, 0, 0, 0.1)',
          lineWidth: 1
        }
      },
      y: {
        beginAtZero: true,
        grid: {
          color: 'rgba(0, 0, 0, 0.1)',
          lineWidth: 1,
          drawBorder: false,
          borderDash: [2, 2]
        },
        ticks: {
          color: '#6b7280'
        }
      }
    },
    plugins: {
      tooltip: {
        callbacks: {
          title: function(context) {
            if (context.length > 0) {
              const timestamp = context[0].parsed.x;
              const date = new Date(timestamp);
              // O timestamp já foi ajustado para horário brasileiro
              return date.toLocaleString('pt-BR', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
              });
            }
            return '';
          }
        }
      }
    }
  };

  // Merge com as opções base fornecidas
  return mergeDeep(optimizedOptions, baseOptions);
};

/**
 * Função auxiliar para merge profundo de objetos
 */
function mergeDeep(target, source) {
  const output = Object.assign({}, target);
  if (isObject(target) && isObject(source)) {
    Object.keys(source).forEach(key => {
      if (isObject(source[key])) {
        if (!(key in target)) Object.assign(output, { [key]: source[key] });
        else output[key] = mergeDeep(target[key], source[key]);
      } else {
        Object.assign(output, { [key]: source[key] });
      }
    });
  }
  return output;
}

function isObject(item) {
  return item && typeof item === 'object' && !Array.isArray(item);
}