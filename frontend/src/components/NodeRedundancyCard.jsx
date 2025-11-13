import { useState, useEffect, memo } from 'react';
import { HiCheckCircle, HiX, HiExclamation, HiRefresh, HiTrendingUp, HiTrendingDown } from 'react-icons/hi';
import { formatLastUpdate, isRecentTimestamp } from '../utils/dateUtils';
import './NodeRedundancyCard.css';

/**
 * Componente para exibir métricas com redundância node-a/node-c
 * Mostra comparação side-by-side com indicadores de saúde
 */
const NodeRedundancyCard = memo(({ 
  system, 
  title, 
  nodeAData, 
  nodeCData, 
  unit = '',
  precision = 1,
  showTrend = false,
  compact = false,
  onNodeClick = null
}) => {
  const [expanded, setExpanded] = useState(false);

  // Calcular estatísticas
  const nodeAValue = nodeAData?.latest || 0;
  const nodeCValue = nodeCData?.latest || 0;
  const nodeAActive = nodeAData?.count > 0;
  const nodeCActive = nodeCData?.count > 0;
  
  // Status da redundância
  const redundancyStatus = nodeAActive && nodeCActive ? 'redundant' : 
                          nodeAActive || nodeCActive ? 'single' : 'down';

  // Diferença percentual entre nodes
  const difference = nodeAActive && nodeCActive && nodeAValue > 0 ? 
    Math.abs(((nodeCValue - nodeAValue) / nodeAValue) * 100) : 0;

  // Cores baseadas no status
  const getStatusColor = (active) => {
    return active ? '#10b981' : '#ef4444'; // green : red
  };

  const getRedundancyStatusColor = () => {
    switch (redundancyStatus) {
      case 'redundant': return '#10b981'; // green
      case 'single': return '#f59e0b'; // yellow
      default: return '#ef4444'; // red
    }
  };

  // Função de formatação padronizada (consistente com sistema)
  const formatValue = (value) => {
    if (value === null || value === undefined || isNaN(value)) return '0';
    
    const numValue = Number(value);
    if (numValue === 0) return '0';
    if (numValue >= 1000000) return (numValue / 1000000).toFixed(precision) + 'M';
    if (numValue >= 1000) return (numValue / 1000).toFixed(precision) + 'K';
    return numValue.toLocaleString();
  };

  const getRedundancyStatusText = () => {
    switch (redundancyStatus) {
      case 'redundant': return 'Redundância OK';
      case 'single': return 'Node Único';
      default: return 'Ambos Offline';
    }
  };

  const handleNodeClick = (nodeType) => {
    if (onNodeClick) {
      onNodeClick(system, nodeType);
    }
  };

  if (compact) {
    return (
      <div className={`node-redundancy-card compact ${redundancyStatus}`}>
        <div className="card-header">
          <span className="card-title">{title}</span>
          <div className={`redundancy-indicator ${redundancyStatus}`}>
            <span className="indicator-dot"></span>
            {redundancyStatus === 'redundant' ? 'A+C' : 
             redundancyStatus === 'single' ? (nodeAActive ? 'A' : 'C') : '---'}
          </div>
        </div>
        
        <div className="nodes-grid compact">
          <div className={`node-item ${nodeAActive ? 'active' : 'inactive'}`}>
            <span className="node-label">A</span>
            <span className="node-value">{formatValue(nodeAValue)}{unit}</span>
          </div>
          
          <div className={`node-item ${nodeCActive ? 'active' : 'inactive'}`}>
            <span className="node-label">C</span>
            <span className="node-value">{formatValue(nodeCValue)}{unit}</span>
          </div>
        </div>

        {difference > 10 && redundancyStatus === 'redundant' && (
          <div className="difference-warning">
            <HiExclamation />
            <span>{difference.toFixed(1)}% diff</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`node-redundancy-card ${redundancyStatus} ${expanded ? 'expanded' : ''}`}>
      <div className="card-header" onClick={() => setExpanded(!expanded)}>
        <div className="header-left">
          <h3 className="card-title">{title}</h3>
          <span className="system-label">{system.toUpperCase()}</span>
        </div>
        
        <div className="header-right">
          <div className={`redundancy-status ${redundancyStatus}`}>
            <span className="status-icon">
              {redundancyStatus === 'redundant' && <HiCheckCircle />}
              {redundancyStatus === 'single' && <HiExclamation />}
              {redundancyStatus === 'down' && <HiX />}
            </span>
            <span className="status-text">{getRedundancyStatusText()}</span>
          </div>
          
          <button 
            className="expand-button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
          >
            {expanded ? '▲' : '▼'}
          </button>
        </div>
      </div>

      <div className="card-body">
        <div className="nodes-grid">
          <div 
            className={`node-section ${nodeAActive ? 'active' : 'inactive'}`}
            onClick={() => handleNodeClick('node-a')}
          >
            <div className="node-header">
              <span className="node-label">Node A (Primário)</span>
              <span className={`node-status ${nodeAActive ? 'online' : 'offline'}`}>
                {nodeAActive ? <HiCheckCircle /> : <HiX />}
                {nodeAActive ? 'Online' : 'Offline'}
              </span>
            </div>
            
            <div className="node-metrics">
              <div className="metric-value">
                {formatValue(nodeAValue)}
                <span className="metric-unit">{unit}</span>
              </div>
              
              {nodeAActive && (
                <div className="metric-details">
                  <span>Registros: {nodeAData.count}</span>
                  {nodeAData.average && (
                    <span>Média: {formatValue(nodeAData.average)}{unit}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div 
            className={`node-section ${nodeCActive ? 'active' : 'inactive'}`}
            onClick={() => handleNodeClick('node-c')}
          >
            <div className="node-header">
              <span className="node-label">Node C (Secundário)</span>
              <span className={`node-status ${nodeCActive ? 'online' : 'offline'}`}>
                {nodeCActive ? <HiCheckCircle /> : <HiX />}
                {nodeCActive ? 'Online' : 'Offline'}
              </span>
            </div>
            
            <div className="node-metrics">
              <div className="metric-value">
                {formatValue(nodeCValue)}
                <span className="metric-unit">{unit}</span>
              </div>
              
              {nodeCActive && (
                <div className="metric-details">
                  <span>Registros: {nodeCData.count}</span>
                  {nodeCData.average && (
                    <span>Média: {formatValue(nodeCData.average)}{unit}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {expanded && (
          <div className="card-expanded">
            {redundancyStatus === 'redundant' && (
              <div className="comparison-section">
                <h4>Análise Comparativa</h4>
                
                <div className="comparison-metrics">
                  <div className="comparison-item">
                    <span className="comparison-label">Diferença</span>
                    <span className={`comparison-value ${difference > 10 ? 'warning' : 'normal'}`}>
                      {difference.toFixed(1)}%
                      {difference > 5 ? (
                        <HiTrendingUp style={{ color: '#f59e0b' }} />
                      ) : (
                        <HiCheckCircle style={{ color: '#10b981' }} />
                      )}
                    </span>
                  </div>

                  {nodeAData.average && nodeCData.average && (
                    <div className="comparison-item">
                      <span className="comparison-label">Tendência</span>
                      <span className="comparison-value">
                        {nodeAData.average > nodeCData.average ? 'Node A ↑' : 'Node C ↑'}
                      </span>
                    </div>
                  )}
                </div>

                {difference > 10 && (
                  <div className="comparison-alert">
                    <HiExclamation />
                    <span>Diferença significativa detectada entre os nodes</span>
                  </div>
                )}
              </div>
            )}

            {redundancyStatus !== 'redundant' && (
              <div className="redundancy-warning">
                <HiExclamation />
                <div>
                  <strong>Atenção: Redundância comprometida</strong>
                  <p>
                    {redundancyStatus === 'single' 
                      ? 'Apenas um node está ativo. Verificar node offline.'
                      : 'Ambos os nodes estão offline. Verificar conectividade.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // PERFORMANCE OPTIMIZATION: Custom memo comparison
  // Only re-render if essential data changes
  
  // Compare node data values
  if (prevProps.nodeAData?.latest !== nextProps.nodeAData?.latest) return false;
  if (prevProps.nodeCData?.latest !== nextProps.nodeCData?.latest) return false;
  if (prevProps.nodeAData?.count !== nextProps.nodeAData?.count) return false;
  if (prevProps.nodeCData?.count !== nextProps.nodeCData?.count) return false;
  
  // Compare other essential props
  if (prevProps.system !== nextProps.system) return false;
  if (prevProps.title !== nextProps.title) return false;
  if (prevProps.compact !== nextProps.compact) return false;
  
  // Props are equal - skip re-render
  return true;
});

// Set display name for debugging
NodeRedundancyCard.displayName = 'NodeRedundancyCard';

export default NodeRedundancyCard;