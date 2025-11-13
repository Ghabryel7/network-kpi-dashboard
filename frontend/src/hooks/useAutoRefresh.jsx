import { useEffect, useRef, useCallback } from 'react';

/**
 * Hook para auto-refresh configurável similar ao Grafana
 * @param {Function} refreshFunction - Função a ser executada no refresh
 * @param {string} interval - Intervalo de refresh ('off', '10s', '30s', '1m', '5m', etc)
 * @param {boolean} enabled - Se o auto-refresh está ativo
 * @returns {Object} - { isRefreshing, lastRefresh, forceRefresh }
 */
export const useAutoRefresh = (refreshFunction, interval = 'off', enabled = true) => {
  const intervalRef = useRef(null);
  const lastRefreshRef = useRef(null);
  const isRefreshingRef = useRef(false);

  // Convert interval string to milliseconds (sync runs every 1 minute!)
  const getIntervalMs = useCallback((intervalStr) => {
    if (!intervalStr || intervalStr === 'off') return 0;

    const timeMap = {
      '30s': 30 * 1000,        // 30 seconds - ultra realtime
      '1m': 60 * 1000,         // 1 minute - realtime (matches sync frequency)
      '2m': 2 * 60 * 1000,     // 2 minutes
      '5m': 5 * 60 * 1000,     // 5 minutes - standard
      '15m': 15 * 60 * 1000,   // 15 minutes
      '30m': 30 * 60 * 1000,   // 30 minutes
      '1h': 60 * 60 * 1000     // 1 hour
    };

    return timeMap[intervalStr] || 0;
  }, []);

  // Force refresh function
  const forceRefresh = useCallback(async () => {
    if (isRefreshingRef.current || !refreshFunction) return;
    
    try {
      isRefreshingRef.current = true;
      lastRefreshRef.current = new Date();
      await refreshFunction();
    } catch (error) {
      console.error('Error during refresh:', error);
    } finally {
      isRefreshingRef.current = false;
    }
  }, [refreshFunction]);

  // Setup auto-refresh interval
  useEffect(() => {
    // Clear existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (!enabled || !refreshFunction) return;

    const intervalMs = getIntervalMs(interval);
    
    if (intervalMs > 0) {
      intervalRef.current = setInterval(() => {
        forceRefresh();
      }, intervalMs);
    }

    // Cleanup function
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [interval, enabled, forceRefresh, getIntervalMs]);

  // Initial refresh when component mounts
  useEffect(() => {
    if (enabled && refreshFunction) {
      forceRefresh();
    }
  }, [enabled, forceRefresh]);

  return {
    isRefreshing: isRefreshingRef.current,
    lastRefresh: lastRefreshRef.current,
    forceRefresh
  };
};

/**
 * Hook para mostrar indicador de próximo refresh
 * @param {string} interval - Intervalo de refresh
 * @param {Date} lastRefresh - Data do último refresh
 * @returns {Object} - { nextRefresh, timeUntilNext, progress }
 */
export const useRefreshIndicator = (interval, lastRefresh) => {
  const getIntervalMs = (intervalStr) => {
    if (!intervalStr || intervalStr === 'off') return 0;
    
    const timeMap = {
      '10s': 10 * 1000,       // 10 seconds (debug/testing)
      '30s': 30 * 1000,       // 30 seconds - ultra realtime
      '1m': 1 * 60 * 1000,    // 1 minute - realtime (matches sync)
      '2m': 2 * 60 * 1000,    // 2 minutes
      '5m': 5 * 60 * 1000,    // 5 minutes - standard
      '15m': 15 * 60 * 1000,  // 15 minutes
      '30m': 30 * 60 * 1000,  // 30 minutes
      '1h': 60 * 60 * 1000    // 1 hour
    };
    
    return timeMap[intervalStr] || 0;
  };

  const intervalMs = getIntervalMs(interval);
  
  if (!intervalMs || !lastRefresh) {
    return {
      nextRefresh: null,
      timeUntilNext: 0,
      progress: 0
    };
  }

  const now = new Date();
  const nextRefresh = new Date(lastRefresh.getTime() + intervalMs);
  const timeUntilNext = Math.max(0, nextRefresh.getTime() - now.getTime());
  const progress = Math.min(100, ((intervalMs - timeUntilNext) / intervalMs) * 100);

  return {
    nextRefresh,
    timeUntilNext,
    progress: Math.round(progress)
  };
};

/**
 * Componente de indicador de refresh
 */
export const RefreshIndicator = ({ interval, lastRefresh, className = '' }) => {
  const { timeUntilNext, progress } = useRefreshIndicator(interval, lastRefresh);
  
  if (!timeUntilNext || interval === 'off') return null;

  const formatTimeUntilNext = (ms) => {
    const seconds = Math.ceil(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.ceil(seconds / 60);
    return `${minutes}m`;
  };

  return (
    <div className={`flex items-center gap-2 text-xs text-gray-500 ${className}`}>
      <div className="w-12 bg-gray-200 rounded-full h-1">
        <div 
          className="bg-blue-500 h-1 rounded-full transition-all duration-1000"
          style={{ width: `${progress}%` }}
        />
      </div>
      <span title={`Next refresh in ${formatTimeUntilNext(timeUntilNext)}`}>
        {formatTimeUntilNext(timeUntilNext)}
      </span>
    </div>
  );
};

export default { useAutoRefresh, useRefreshIndicator, RefreshIndicator };