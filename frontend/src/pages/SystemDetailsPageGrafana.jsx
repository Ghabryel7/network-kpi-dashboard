import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useOutletContext } from 'react-router-dom';
import RealtimeDashboard from '../components/RealtimeDashboard';

/**
 * SystemDetailsPage com estilo Grafana
 * Integra template variables, controles de tempo, auto-refresh e legends avançadas
 */
const SystemDetailsPageGrafana = () => {
  const { systemName } = useParams();
  const { selectedSystem, availableSystems } = useOutletContext() || {};

  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (systemName && !initialized) {
      console.log(`[GRAFANA DASHBOARD] Initializing for system: ${systemName}`);
      setInitialized(true);
    }
  }, [systemName, initialized]);

  const handleSystemChange = useCallback((newSystem) => {
    console.log(`[GRAFANA DASHBOARD] System changed to: ${newSystem}`);
    // System change is handled by routing
  }, []);

  if (!systemName) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-gray-300 rounded-full flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">Selecione um Sistema</h2>
          <p className="text-gray-600">Escolha um sistema na barra lateral para visualizar o dashboard.</p>
        </div>
      </div>
    );
  }

  if (!initialized) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <h3 className="text-lg font-semibold text-gray-800">Carregando Dashboard</h3>
          <p className="text-gray-600">Preparando ambiente Grafana para {systemName?.toUpperCase()}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grafana-style-dashboard">
      <RealtimeDashboard
        systemName={systemName}
        onSystemChange={handleSystemChange}
        className="realtime-system-dashboard"
      />
    </div>
  );
};

export default SystemDetailsPageGrafana;