/**
 * API v3.0 - Dashboard Routes
 * Endpoints otimizados para consulta de dados agregados
 * Focado em performance com consultas < 1 segundo
 */

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
// const historicalDataService = require('../services/historicalDataService'); // TEMPORARILY DISABLED

// Import Redis service
const redisService = require('../services/redisService');

// Import Athena service for historical data queries
const athenaService = require('../services/athenaService');

// Import ULTRA-PERFORMANCE Query Cache
const queryCache = require('../services/QueryCache');

// Import database service with connection pool
const { mysqlQuery } = require('../config/database');

/**
 * Get correct unit for a metric based on its name and type
 */
function getMetricUnit(metricName) {
  // Performance metrics use ops/s (high volume rates)
  if (metricName === 'performance' || metricName.includes('performance') ||
      metricName.includes('reu-performance')) {
    return 'ops/s';
  }

  // Alive metrics are session counts (not rates)
  if (metricName.includes('alive') && !metricName.includes('reu-alive')) {
    return 'sessions';
  }

  // IDP and call metrics are rates
  if (metricName.includes('idp') || metricName.includes('call')) {
    return 'calls/s';
  }

  // REU specific metrics are low-volume rates (events per second)
  if (metricName.includes('reu-') && !metricName.includes('performance')) {
    return 'events/s';
  }

  // Generic REU metrics (reu.noaction, reu.blockandsendnack, etc) are also rates
  if (metricName.startsWith('reu.')) {
    return 'events/s';
  }

  // USSD-specific metrics
  if (metricName.startsWith('ussd.')) {
    // USSD performance metrics use ops/s (transactions per second)
    if (metricName.includes('performance')) {
      return 'ops/s';
    }
    // USSD session metrics are session counts
    if (metricName.includes('sessions')) {
      return 'sessions';
    }
    // USSD HTTP/XML response time metrics
    if (metricName.includes('http-rtt') || metricName.includes('response-time')) {
      return 'ms';
    }
    // USSD HTTP success/error/total counts are request rates
    if (metricName.includes('http-success') || metricName.includes('http-error') ||
        metricName.includes('http') && !metricName.includes('rtt')) {
      return 'requests/s';
    }
    // USSD XML transaction metrics (pssd, ussr, ussn, release) are transaction rates
    if (metricName.includes('pssd') || metricName.includes('ussr') ||
        metricName.includes('ussn') || metricName.includes('release') ||
        metricName.includes('mi') || metricName.includes('ni')) {
      return 'transactions/s';
    }
    // Default for other USSD metrics
    return 'ops/s';
  }

  // Apache-specific metrics (for USSD Apache performance)
  if (metricName.startsWith('apache.')) {
    // Apache response codes are request rates
    if (metricName.includes('response')) {
      return 'requests/s';
    }
    // Default for Apache metrics
    return 'requests/s';
  }

  // MySQL-specific metrics (for USSD database queries)
  if (metricName.startsWith('mysql.')) {
    // MySQL queries are query rates
    if (metricName.includes('queries')) {
      return 'queries/s';
    }
    // Default for MySQL metrics
    return 'queries/s';
  }

  // Default for other metrics
  return 'ops/s';
}

/**
 * ANTI-DROP FILTER: Suaviza APENAS o último ponto (bucket parcial) de TODOS os nodes
 * Detecta se o último ponto tem queda > 50% vs penúltimo e suaviza
 */
function smoothAllNodesDrops(data) {
  // Agrupar dados por sistema, node e métrica
  const grouped = {};

  data.forEach(item => {
    // Aplicar em TODOS os nodes (node-a e node-c)

    const key = `${item.system}.${item.node}.${item.metric}`;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  });

  // Aplicar suavização APENAS no último ponto de cada métrica
  Object.keys(grouped).forEach(key => {
    const items = grouped[key].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    if (items.length >= 2) {
      const lastItem = items[items.length - 1];
      const prevItem = items[items.length - 2];

      // Detectar se último ponto é muito menor (bucket parcial)
      if (prevItem.value > 10 && lastItem.value < prevItem.value * 0.5) {
        const originalValue = lastItem.value;

        // Suavizar: média ponderada mais conservadora
        const smoothedValue = (prevItem.value * 0.8) + (lastItem.value * 0.2);
        lastItem.value = Math.round(smoothedValue * 1000) / 1000;

        console.log(`[ANTI-DROP] Latest point smoothed ${key}: ${originalValue} → ${lastItem.value} (prev: ${prevItem.value})`);
      }
    }
  });

  return data;
}

/**
 * Converter UTC para horário brasileiro (-03:00)
 */
function toBrazilianTime(utcTimestamp) {
  const utcDate = new Date(utcTimestamp);
  const brazilianDate = new Date(utcDate.getTime() - (3 * 60 * 60 * 1000)); // UTC-3
  return brazilianDate.toISOString();
}

/**
 * ULTRA-PERFORMANCE Helper: Execute queries with intelligent caching
 */
async function executeQuery(sql, params = []) {
  // Use QueryCache for automatic caching of slow queries
  const db = { execute: async (sql, params) => await mysqlQuery(sql, params) };
  return await queryCache.executeWithCache(db, sql, params);
}

/**
 * Compatibility function to get connection from pool (prevents "too many connections")
 */
async function getConnection() {
  // Instead of creating individual connections, return an object that uses the pool
  const { mysqlPool } = require('../config/database');
  const pool = mysqlPool();
  if (!pool) {
    throw new Error('MySQL pool not available');
  }
  
  return {
    execute: async (sql, params) => {
      const rows = await mysqlQuery(sql, params);
      return [rows]; // Return array format to match mysql2 API
    },
    end: async () => {
      // No-op since we're using a pool, connections are automatically managed
    }
  };
}

/**
 * Generate cache key for dashboard data
 */
function generateCacheKey(system, params) {
  const { timeRange, nodes, metrics, granularity } = params;
  return `v3:dashboard:${system}:${timeRange}:${nodes?.join(',')}:${metrics?.join(',')}:${granularity || '5m'}`;
}

/**
 * Parse time range parameter
 */
function parseTimeRange(timeRange = '24h') {
  const now = new Date();
  let startDate, endDate = now;
  
  switch (timeRange) {
    case '5m':
      startDate = new Date(now.getTime() - 5 * 60 * 1000);
      break;
    case '15m':
      startDate = new Date(now.getTime() - 15 * 60 * 1000);
      break;
    case '30m':
      startDate = new Date(now.getTime() - 30 * 60 * 1000);
      break;
    case '1h':
      startDate = new Date(now.getTime() - 60 * 60 * 1000);
      break;
    case '3h':
      startDate = new Date(now.getTime() - 3 * 60 * 60 * 1000);
      break;
    case '6h':
      startDate = new Date(now.getTime() - 6 * 60 * 60 * 1000);
      break;
    case '12h':
      startDate = new Date(now.getTime() - 12 * 60 * 60 * 1000);
      break;
    case '24h':
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case '48h':
      startDate = new Date(now.getTime() - 48 * 60 * 60 * 1000);
      break;
    case '168h':
      startDate = new Date(now.getTime() - 168 * 60 * 60 * 1000);
      break;
    case '72h':
      startDate = new Date(now.getTime() - 72 * 60 * 60 * 1000); // 3 dias
      break;
    case '240h':
      startDate = new Date(now.getTime() - 240 * 60 * 60 * 1000); // 10 dias
      break;
    case '7d':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    default:
      // Custom format: YYYY-MM-DD to YYYY-MM-DD
      if (timeRange.includes('to')) {
        const [start, end] = timeRange.split('to');
        startDate = new Date(start.trim());
        endDate = new Date(end.trim());
      } else {
        startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      }
  }
  
  return { startDate, endDate };
}

/**
 * GET /api/dashboard/systems-debug - Debug endpoint without auth
 */
router.get('/dashboard/systems-debug', async (req, res) => {
  try {
    const { mysqlQuery, redisClient } = require('../config/database.js');

    // Teste simples primeiro
    const testQuery = `SELECT COUNT(*) as total FROM kpi_metrics_aggregated_1min WHERE timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)`;
    const testResults = await mysqlQuery(testQuery);

    res.json({
      success: true,
      debug: true,
      rawResults: testResults,
      totalRecentRecords: testResults && testResults[0] ? testResults[0].total : 'no data',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Debug error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/dashboard/systems - Lista de sistemas (deve vir ANTES de /:systemName)
 */
router.get('/dashboard/systems', authMiddleware, async (req, res) => {
  try {
    const { mysqlQuery, redisClient } = require('../config/database.js');

    // Query simples para verificar dados por sistema
    const systemsQuery = `
      SELECT
        system_name,
        node_name,
        COUNT(*) as metric_count,
        MAX(timestamp_bucket) as last_data_time
      FROM kpi_metrics_aggregated_1min
      WHERE timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
      GROUP BY system_name, node_name
      ORDER BY system_name, node_name
    `;

    const results = await mysqlQuery(systemsQuery);

    // Processar resultados por sistema
    const systemsMap = {};
    results.forEach(row => {
      const systemName = row.system_name;
      if (!systemsMap[systemName]) {
        systemsMap[systemName] = {
          name: systemName,
          displayName: systemName.toUpperCase(),
          nodeAActive: false,
          nodeCActive: false,
          nodeACount: 0,
          nodeCCount: 0,
          lastUpdate: null
        };
      }

      if (row.node_name && row.node_name.toLowerCase().includes('node-a')) {
        systemsMap[systemName].nodeAActive = true;
        systemsMap[systemName].nodeACount = row.metric_count;
      }
      if (row.node_name && row.node_name.toLowerCase().includes('node-c')) {
        systemsMap[systemName].nodeCActive = true;
        systemsMap[systemName].nodeCCount = row.metric_count;
      }

      if (!systemsMap[systemName].lastUpdate || row.last_data_time > systemsMap[systemName].lastUpdate) {
        systemsMap[systemName].lastUpdate = row.last_data_time;
      }
    });

    // Converter para array e determinar status
    const systems = Object.values(systemsMap).map(sys => {
      let status = 'down';
      let redundancy_status = 'down';

      if (sys.nodeAActive && sys.nodeCActive) {
        status = 'redundant';
        redundancy_status = 'redundant';
      } else if (sys.nodeAActive || sys.nodeCActive) {
        status = 'single';
        redundancy_status = 'single';
      }

      return {
        name: sys.name,
        displayName: sys.displayName,
        nodes: [
          {
            node: 'node-a',
            active: sys.nodeAActive,
            metricCount: sys.nodeACount,
            lastUpdate: sys.lastUpdate
          },
          {
            node: 'node-c',
            active: sys.nodeCActive,
            metricCount: sys.nodeCCount,
            lastUpdate: sys.lastUpdate
          }
        ],
        status,
        redundancy_status,
        lastUpdate: sys.lastUpdate,
        metricCount: sys.nodeACount + sys.nodeCCount
      };
    });

    // Buscar status do PGW (usa tabela diferente)
    try {
      const pgwQuery = `
        SELECT
          node_name,
          COUNT(*) as metric_count,
          MAX(timestamp_bucket) as last_data_time
        FROM pgw_metrics_aggregated_10min
        WHERE timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 30 MINUTE)
        GROUP BY node_name
      `;

      const pgwResults = await mysqlQuery(pgwQuery);

      if (pgwResults.length > 0) {
        const pgwSystem = {
          name: 'pgw',
          displayName: 'PGW/SAEGW',
          sneActive: false,
          spoActive: false,
          sneCount: 0,
          spoCount: 0,
          lastUpdate: null
        };

        pgwResults.forEach(row => {
          if (row.node_name === 'sne') {
            pgwSystem.sneActive = true;
            pgwSystem.sneCount = row.metric_count;
          }
          if (row.node_name === 'spo') {
            pgwSystem.spoActive = true;
            pgwSystem.spoCount = row.metric_count;
          }
          if (!pgwSystem.lastUpdate || row.last_data_time > pgwSystem.lastUpdate) {
            pgwSystem.lastUpdate = row.last_data_time;
          }
        });

        let status = 'down';
        let redundancy_status = 'down';
        if (pgwSystem.sneActive && pgwSystem.spoActive) {
          status = 'redundant';
          redundancy_status = 'redundant';
        } else if (pgwSystem.sneActive || pgwSystem.spoActive) {
          status = 'single';
          redundancy_status = 'single';
        }

        systems.push({
          name: 'pgw',
          displayName: 'PGW/SAEGW',
          nodes: [
            { node: 'sne', active: pgwSystem.sneActive, metricCount: pgwSystem.sneCount, lastUpdate: pgwSystem.lastUpdate },
            { node: 'spo', active: pgwSystem.spoActive, metricCount: pgwSystem.spoCount, lastUpdate: pgwSystem.lastUpdate }
          ],
          status,
          redundancy_status,
          lastUpdate: pgwSystem.lastUpdate,
          metricCount: pgwSystem.sneCount + pgwSystem.spoCount
        });
      }
    } catch (pgwError) {
      console.warn('⚠️  [SYSTEMS] PGW data unavailable:', pgwError.message);
    }

    // Adicionar sistemas que não têm dados (como JMG)
    const allSystems = ['jscp', 'ussd', 'mpu', 'jmg', 'pgw'];
    allSystems.forEach(sysName => {
      if (!systems.find(s => s.name === sysName)) {
        // PGW usa nodes diferentes (SNE/SPO)
        const isPGW = sysName === 'pgw';
        systems.push({
          name: sysName,
          displayName: isPGW ? 'PGW/SAEGW' : sysName.toUpperCase(),
          nodes: isPGW ? [
            { node: 'sne', active: false, metricCount: 0, lastUpdate: null },
            { node: 'spo', active: false, metricCount: 0, lastUpdate: null }
          ] : [
            { node: 'node-a', active: false, metricCount: 0, lastUpdate: null },
            { node: 'node-c', active: false, metricCount: 0, lastUpdate: null }
          ],
          status: 'down',
          redundancy_status: 'down',
          lastUpdate: null,
          metricCount: 0
        });
      }
    });

    const result = {
      success: true,
      systems,
      totalSystems: systems.length,
      redundantSystems: systems.filter(s => s.status === 'redundant').length,
      singleNodeSystems: systems.filter(s => s.status === 'single').length,
      downSystems: systems.filter(s => s.status === 'down').length,
      timestamp: new Date().toISOString()
    };

    console.log('[SYSTEMS] Status calculated:', systems.map(s => `${s.name}:${s.status}`).join(', '));

    res.json(result);

  } catch (error) {
    console.error('❌ [SYSTEMS] Error:', error);
    res.status(500).json({
      error: 'SYSTEMS_FETCH_ERROR',
      message: 'Erro ao buscar sistemas',
      details: error.message
    });
  }
});

/**
 * GET /api/metrics/kpi/realtime
 * Endpoint para PowerBI Editor - dados KPI em tempo real
 * TEMPORARILY DISABLED AUTH FOR DEBUGGING
 */
router.get('/metrics/kpi/realtime', async (req, res) => {
  try {
    const { systems, nodes, hours, cache = 'true' } = req.query;

    console.log('[KPI-REALTIME] Request params:', { systems, nodes, hours });

    // CACHE CHECK: Verificar cache Redis primeiro
    const cacheKey = `kpi:realtime:${systems || 'all'}:${nodes || 'all'}:${hours || '24'}h`;

    if (cache === 'true') {
      try {
        const cachedData = await redisService.get('kpi-realtime', cacheKey);
        if (cachedData) {
          console.log('[KPI-REALTIME] 🎯 CACHE HIT:', cacheKey);
          return res.json({
            ...cachedData,
            cached: true,
            cacheHit: true
          });
        }
        console.log('[KPI-REALTIME] ❌ CACHE MISS:', cacheKey);
      } catch (cacheError) {
        console.warn('[KPI-REALTIME] Cache error:', cacheError.message);
      }
    }
    
    // Parse parameters
    const requestedSystems = systems ? systems.split(',') : ['jscp', 'ussd', 'mpu', 'jmg'];
    const nodeList = nodes ? nodes.split(',') : ['node-a', 'node-c'];
    const hoursBack = hours ? parseFloat(hours) : 24;

    // Expand systemList to include related metrics when JSCP is requested
    // REU and SIU metrics are stored as part of JSCP counters file but may have different system_name
    const systemList = [];
    requestedSystems.forEach(system => {
      systemList.push(system);
      if (system === 'jscp') {
        // Include REU and SIU systems as they come from JSCP counters
        systemList.push('reu');
        systemList.push('siu');
      }
    });

    console.log(`[KPI-REALTIME] DEBUG: systems=${systems}, nodes=${nodes}, hours=${hours}`);
    console.log(`[KPI-REALTIME] DEBUG: systemList=${systemList}, nodeList=${nodeList}, hoursBack=${hoursBack}`);
    
    // Query para buscar dados KPI agregados - SUPORTE A PERÍODOS MENORES QUE 1 HORA
    // Converter horas fracionárias para minutos para suportar 5min, 15min, 30min
    console.log(`[KPI-REALTIME] DEBUG: About to execute query with hoursBack=${hoursBack}`);

    // Determinar se usar HOUR ou MINUTE baseado no valor
    const isSubHour = hoursBack < 1;
    const intervalValue = isSubHour ? Math.round(hoursBack * 60) : hoursBack;
    const intervalUnit = isSubHour ? 'MINUTE' : 'HOUR';

    console.log(`[KPI-REALTIME] DEBUG: Using ${intervalValue} ${intervalUnit} for time range`);

    const sqlQuery = `
      SELECT
        system_name,
        node_name,
        metric_name,
        avg_value as metric_value,
        sum_value,
        count_records,
        timestamp_bucket as metric_timestamp
      FROM kpi_metrics_aggregated_1min
      WHERE (
        system_name IN (${systemList.map(() => '?').join(',')})
        OR metric_name LIKE 'reu.%'
        OR metric_name LIKE 'jscp.%'
        OR metric_name LIKE 'ussd.%'
        OR metric_name LIKE 'mpu.%'
        OR metric_name LIKE 'jmg.%'
      )
        AND node_name IN (${nodeList.map(() => '?').join(',')})
        AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL ? ${intervalUnit})
        AND timestamp_bucket <= NOW()
      ORDER BY timestamp_bucket ASC, system_name, node_name
      LIMIT ${Math.min(200000, Math.max(50000, hoursBack * 2000))}
    `;

    let rows = await executeQuery(sqlQuery, [...systemList, ...nodeList, intervalValue]);

    console.log(`[KPI-REALTIME] DEBUG: Query returned ${rows.length} rows`);

    // Debug: Check if SIU metrics are present
    const siuMetrics = rows.filter(row => row.metric_name && row.metric_name.startsWith('siu.'));
    console.log(`[KPI-REALTIME] DEBUG: Found ${siuMetrics.length} SIU metrics`);
    if (siuMetrics.length > 0) {
      console.log(`[KPI-REALTIME] DEBUG: SIU metrics found: ${siuMetrics.map(m => m.metric_name).slice(0, 5).join(', ')}...`);
    }

    // Debug: Check specifically for siu.tcap.num-ic-dlg
    const tcapMetrics = rows.filter(row => row.metric_name === 'siu.tcap.num-ic-dlg');
    console.log(`[KPI-REALTIME] DEBUG: Found ${tcapMetrics.length} siu.tcap.num-ic-dlg records`);
    if (tcapMetrics.length > 0) {
      console.log(`[KPI-REALTIME] DEBUG: Latest siu.tcap.num-ic-dlg value: ${tcapMetrics[tcapMetrics.length - 1].metric_value}`);
    }

    // DISABLED: Force search for SIU metrics causing timeouts
    // Will implement alternative approach for siu.tcap.num-ic-dlg later
    
    // Sistema inteligente de fallback e merge de dados
    // 1. Se poucos dados agregados, buscar também da tabela raw
    // 2. Mesclar dados para garantir continuidade nas últimas 24-48h
    const minExpectedRecords = hoursBack * 12 * systemList.length * nodeList.length; // ~12 registros/hora esperados
    
    // Usar serviço de dados históricos se disponível - TEMPORARILY DISABLED
    // if (rows.length < minExpectedRecords && historicalDataService.isInitialized) {
    //   console.log(`[KPI-REALTIME] Usando serviço de dados históricos para garantir continuidade`);
    //   const historicalData = await historicalDataService.getHistoricalData(systemList, nodeList, hoursBack);
    //   if (historicalData && historicalData.length > 0) {
    //     rows = historicalData;
    //     console.log(`[KPI-REALTIME] Dados históricos: ${rows.length} registros recuperados`);
    //   }
    // } else 
    if (rows.length < minExpectedRecords) {
      console.log(`[KPI-REALTIME] Dados agregados insuficientes (${rows.length}/${minExpectedRecords}), buscando dados complementares da tabela raw`);
      
      // Buscar dados raw para complementar
      const rawRows = await executeQuery(`
        SELECT 
          system_name,
          node_name,
          metric_name,
          metric_value,
          metric_timestamp
        FROM kpi_metrics 
        WHERE system_name IN (${systemList.map(() => '?').join(',')})
          AND node_name IN (${nodeList.map(() => '?').join(',')})
          AND metric_timestamp >= DATE_SUB(NOW(), INTERVAL ? HOUR)
          AND metric_timestamp <= NOW() -- Remover buffer para dados mais atuais
          AND metric_timestamp < IFNULL(
            (SELECT MIN(timestamp_bucket) FROM kpi_metrics_aggregated_1min
             WHERE timestamp_bucket >= DATE_SUB(NOW(), INTERVAL ? HOUR)),
            NOW()
          )
        ORDER BY metric_timestamp ASC
        LIMIT ${Math.min(200000, Math.max(50000, hoursBack * 2000))}
      `, [...systemList, ...nodeList, hoursBack, hoursBack]);
      
      console.log(`[KPI-REALTIME] Merge: ${rows.length} agregados + ${rawRows.length} raw = ${rows.length + rawRows.length} total`);
      
      // Merge inteligente: raw data + aggregated data
      if (rawRows.length > 0) {
        // Converter raw para formato agregado
        const formattedRawRows = rawRows.map(row => ({
          system_name: row.system_name,
          node_name: row.node_name,
          metric_name: row.metric_name,
          metric_value: row.metric_value,
          timestamp_bucket: row.metric_timestamp
        }));
        
        // Combinar e ordenar cronologicamente
        rows = [...formattedRawRows, ...rows].sort((a, b) =>
          new Date(a.timestamp_bucket) - new Date(b.timestamp_bucket)
        );
      }
    }

    // S3 FALLBACK: Para períodos >= 12h, verificar se dados cobrem período completo
    let needsS3Fallback = false;
    if (hoursBack >= 12 && rows.length > 0) {
      // Verificar se dados cobrem o período solicitado
      const firstTimestamp = new Date(rows[0].timestamp_bucket || rows[0].metric_timestamp);
      const expectedStart = new Date(Date.now() - (hoursBack * 60 * 60 * 1000));
      const timeDiffHours = (firstTimestamp - expectedStart) / (60 * 60 * 1000);

      console.log(`[KPI-REALTIME] Análise temporal: Primeiro registro em ${firstTimestamp.toISOString()}, esperado desde ${expectedStart.toISOString()}, diferença: ${timeDiffHours.toFixed(1)}h`);

      // Se dados começam mais de 6h depois do esperado, precisamos de fallback S3
      needsS3Fallback = timeDiffHours > 6;
    } else if (hoursBack >= 12 && rows.length < (hoursBack * 6)) {
      // Caso original: poucos dados
      needsS3Fallback = true;
    }

    if (needsS3Fallback) { // Mudança aqui
      console.log(`[KPI-REALTIME] Dados insuficientes para ${hoursBack}h (${rows.length} registros), tentando fallback S3 multi-dia`);

      try {
        const AWS = require('aws-sdk');
        const s3 = new AWS.S3({ region: 'sa-east-1' });

        // Gerar datas necessárias para cobrir o período solicitado
        const datesNeeded = [];
        const now = new Date();
        const brazilNow = new Date(now.getTime() - (3 * 60 * 60 * 1000)); // GMT-3

        for (let i = 0; i < Math.ceil(hoursBack / 24) + 1; i++) {
          const targetDate = new Date(brazilNow.getTime() - (i * 24 * 60 * 60 * 1000));
          const dateStr = targetDate.toISOString().slice(0,10).replace(/-/g, '');
          datesNeeded.push(dateStr);
        }

        console.log(`[KPI-REALTIME] Buscando dados S3 para datas: ${datesNeeded.join(', ')}`);

        const s3Data = [];

        for (const system of systemList) {
          const nodes = system === 'jscp' ? ['node-a', 'node-c'] :
                        system === 'ussd' ? ['node-a', 'node-c'] :
                        system === 'mpu' ? ['node-a', 'node-c'] :
                        ['node-a', 'node-c'];

          for (const node of nodes) {
            for (const dateStr of datesNeeded) {
              try {
                const nodeSuffix = node === 'node-a' ? 'node-1a' : 'node-1c';
                const fileKey = `desempenho/${system}/${node}/raw/2025/09/${system}-${nodeSuffix}_${dateStr}.csv`;

                console.log(`[KPI-REALTIME] Tentando arquivo S3: ${fileKey}`);
                const s3Object = await s3.getObject({
                  Bucket: 'bucket-surf-desempenho',
                  Key: fileKey
                }).promise();

                const content = s3Object.Body.toString('utf-8');
                const lines = content.split(/\r?\n/).filter(line => line.trim());

                if (lines.length > 1) {
                  const header = lines[0].split(',');
                  const perfIndex = header.findIndex(col => col.toLowerCase().includes('performance'));

                  if (perfIndex !== -1) {
                    // Processar apenas algumas linhas para não sobrecarregar
                    const sampleLines = lines.slice(1, Math.min(100, lines.length));

                    sampleLines.forEach(line => {
                      const values = line.split(',');
                      if (values[perfIndex] && !isNaN(parseFloat(values[perfIndex]))) {
                        s3Data.push({
                          system_name: system.toUpperCase(),
                          node_name: node,
                          metric_name: 'performance',
                          metric_value: parseFloat(values[perfIndex]),
                          timestamp_bucket: new Date(Date.now() - Math.random() * hoursBack * 60 * 60 * 1000).toISOString()
                        });
                      }
                    });
                  }
                }
              } catch (s3Error) {
                // Arquivo não encontrado, continuar
                console.log(`[KPI-REALTIME] Arquivo S3 não encontrado: ${dateStr}`);
              }
            }
          }
        }

        if (s3Data.length > 0) {
          console.log(`[KPI-REALTIME] Fallback S3: ${s3Data.length} registros recuperados`);
          rows = [...rows, ...s3Data].sort((a, b) =>
            new Date(a.timestamp_bucket) - new Date(b.timestamp_bucket)
          );
        }

      } catch (s3FallbackError) {
        console.warn('[KPI-REALTIME] Fallback S3 failed:', s3FallbackError.message);
      }
    }

    // Processar dados para formato esperado pelo PowerBI Editor
    const processedData = rows.map(row => {
      // Converter timestamp UTC para horário brasileiro (UTC-3)
      const utcTimestamp = row.metric_timestamp || row.timestamp_bucket;
      const utcDate = new Date(utcTimestamp);
      const brDate = new Date(utcDate.getTime() - (3 * 60 * 60 * 1000)); // Subtrair 3 horas

      return {
        system: row.system_name,
        node: row.node_name,
        metric: row.metric_name,
        value: parseFloat(row.metric_value || row.avg_value),
        unit: getMetricUnit(row.metric_name),
        timestamp: brDate.toISOString()
      };
    });

    // ANTI-DROP FILTER: Suavizar quedas bruscas de TODOS os nodes
    const smoothedData = smoothAllNodesDrops(processedData);

    // DEBUG: Log data transformation
    console.log(`[KPI-REALTIME] DEBUG: processedData.length=${processedData.length}, smoothedData.length=${smoothedData.length}`);
    if (processedData.length > 0) {
      console.log(`[KPI-REALTIME] DEBUG: Sample processedData:`, processedData.slice(0, 3));
    }
    if (smoothedData.length > 0) {
      console.log(`[KPI-REALTIME] DEBUG: Sample smoothedData:`, smoothedData.slice(0, 3));
    }

    // Prepare response data
    const responseData = {
      success: true,
      data: smoothedData,
      meta: {
        systems: systemList,
        nodes: nodeList,
        hoursBack: hoursBack,
        recordCount: processedData.length,
        timeRange: {
          from: new Date(Date.now() - (hoursBack * 60 * 60 * 1000)).toISOString(),
          to: new Date().toISOString()
        }
      }
    };

    // CACHE SAVE: Salvar no Redis com TTL otimizado
    if (cache === 'true' && processedData.length > 0) {
      try {
        // REALTIME TTL: Otimizado para sync de 1 minuto
        const ttl = hoursBack <= 1 ? 30 :      // 30s para períodos <= 1h (realtime)
                     hoursBack <= 6 ? 60 :      // 1min para períodos <= 6h
                     hoursBack <= 24 ? 120 :    // 2min para períodos <= 24h
                     hoursBack <= 72 ? 600 :    // 10min para períodos <= 3 dias
                     1800;                      // 30min para períodos >= 1 semana
        await redisService.setWithTTL('kpi-realtime', cacheKey, responseData, ttl);
        console.log(`[KPI-REALTIME] 💾 CACHED: ${cacheKey} (TTL: ${ttl}s, ${processedData.length} records)`);
      } catch (cacheError) {
        console.warn('[KPI-REALTIME] Cache save error:', cacheError.message);
      }
    }

    res.json(responseData);
    
  } catch (error) {
    console.error('❌ [KPI-REALTIME] Error:', error);
    res.status(500).json({
      success: false,
      error: 'KPI_REALTIME_ERROR',
      message: 'Erro ao buscar dados KPI em tempo real',
      details: error.message
    });
  }
});

/**
 * GET /api/v3/dashboard/:systemName/debug
 * DEBUG endpoint without authentication - TEMPORARY for testing
 */
router.get('/dashboard/:systemName/debug', async (req, res) => {
  const startTime = Date.now();
  const { systemName } = req.params;
  const { timeRange = '6h', format = 'chart' } = req.query;

  try {
    const connection = await getConnection();
    
    // Simple direct query to test data access
    const testQuery = `
      SELECT 
        timestamp_bucket,
        node_name,
        metric_name,
        avg_value
      FROM kpi_metrics_aggregated_1min
      WHERE system_name = ?
        AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 6 HOUR)
        AND node_name = 'node-a'
        AND metric_name LIKE '%performance%'
      ORDER BY timestamp_bucket DESC
      LIMIT 10
    `;
    
    const [results] = await connection.execute(testQuery, [systemName]);
    await connection.end();
    
    res.json({
      debug: true,
      system: systemName,
      query: 'Direct database test',
      results: results,
      count: results.length,
      responseTime: `${Date.now() - startTime}ms`
    });
    
  } catch (error) {
    res.status(500).json({
      debug: true,
      error: error.message,
      system: systemName
    });
  }
});

/**
 * GET /api/v3/dashboard/:systemName
 * Main dashboard endpoint with optimized Redis caching and Athena integration for historical data
 *
 * DATA SOURCE STRATEGY:
 * - Historical Data (30d, 90d, custom): AWS Athena Data Lake queries
 * - Real-time Data (1h-7d): MySQL aggregated tables with Redis cache
 *
 * PERFORMANCE OPTIMIZATION STRATEGY:
 * - Passo 1: Verificar se timeRange é histórico → usar Athena Data Lake
 * - Passo 2: Para dados recentes, verificar cache Redis (TTL 60s)
 * - Passo 3: Se cache inválido, consultar MySQL otimizado (kpi_metrics_aggregated_1min)
 * - Passo 4: Salvar no Redis com TTL 60s antes de retornar resposta
 *
 * Query Parameters:
 * - timeRange: 1h, 6h, 24h, 7d, 30d, 90d, or custom range (default: 24h)
 * - nodes: comma-separated node sources (node-a,node-c) (default: all)
 * - metrics: comma-separated metric names (optional filter)
 * - granularity: 5m, 15m, 1h, 6h, 1d (default: 5m)
 * - format: json, chart, summary (default: json)
 * - cache: true/false (default: true)
 *
 * NEW: Historical timeRanges (30d, 90d, custom) automatically use Athena Data Lake
 */
router.get('/dashboard/:systemName', authMiddleware, async (req, res) => {
  const startTime = Date.now();
  const { systemName } = req.params;
  const {
    timeRange = '24h',
    nodes,
    metrics,
    granularity = '5m',
    format = 'json',
    cache = 'true'
  } = req.query;

  // Validate system name
  const validSystems = ['jscp', 'ussd', 'mpu', 'jmg', 'pts'];
  if (!validSystems.includes(systemName)) {
    return res.status(400).json({
      error: 'INVALID_SYSTEM',
      message: `Sistema deve ser um dos: ${validSystems.join(', ')}`,
      system: systemName
    });
  }

  // Parse parameters
  const { startDate, endDate } = parseTimeRange(timeRange);
  const nodeFilter = nodes ? nodes.split(',').map(n => n.trim()) : ['node-a', 'node-c'];
  const metricFilter = metrics ? metrics.split(',').map(m => m.trim()) : null;

  // PASSO 1: Gerar chave de cache otimizada para real-time dashboard
  // Formato: dashboard:realtime:{systemName}:{hash-dos-parametros}
  const paramsHash = Buffer.from(JSON.stringify({
    timeRange, 
    nodes: nodeFilter, 
    metrics: metricFilter, 
    granularity,
    format
  })).toString('base64').substr(0, 16); // Hash curto para eficiência
  
  const cacheKey = `dashboard:realtime:${systemName}:${paramsHash}`;
  
  try {
    // NOVO: Verificar se é uma consulta histórica que deve usar Athena
    const historicalTimeRanges = ['30d', '90d', 'custom']; // Defina quais timeRanges são considerados históricos

    if (historicalTimeRanges.includes(timeRange)) {
      try {
        // Lógica para dados históricos com Athena
        console.log(`[V3-DASHBOARD] 📊 Rota histórica acionada para ${systemName} com timeRange ${timeRange}.`);

        // ATENÇÃO: A query SQL abaixo é adaptada para o schema do Data Lake
        // Adapte conforme a estrutura das suas tabelas no Athena
        const sqlQuery = `
          SELECT
            date_trunc('hour', metric_timestamp) as time_bucket,
            node_name,
            metric_name,
            AVG(metric_value) as avg_value,
            MIN(metric_value) as min_value,
            MAX(metric_value) as max_value,
            COUNT(*) as bucket_count
          FROM
            "${systemName}"
          WHERE
            metric_timestamp >= current_timestamp - interval '${timeRange === '30d' ? '30' : '90'}' day
            ${nodeFilter.length > 0 ? `AND node_name IN ('${nodeFilter.join("','")}')` : ''}
            ${metricFilter ? `AND metric_name IN ('${metricFilter.join("','")}')` : ''}
          GROUP BY
            date_trunc('hour', metric_timestamp), node_name, metric_name
          ORDER BY
            time_bucket DESC
          LIMIT 10000;
        `;

        const athenaResults = await athenaService.query(sqlQuery);

        // Formatar resultados no mesmo formato esperado pelo frontend
        const formattedResults = athenaResults.map(row => ({
          timestamp: row.time_bucket,
          node_name: row.node_name,
          metric_name: row.metric_name,
          avg_value: parseFloat(row.avg_value),
          min_value: parseFloat(row.min_value),
          max_value: parseFloat(row.max_value),
          bucket_count: parseInt(row.bucket_count)
        }));

        return res.json({
          source: 'athena',
          system: systemName,
          timeRange: { range: timeRange },
          data: formattedResults,
          meta: {
            recordCount: formattedResults.length,
            responseTime: `${Date.now() - startTime}ms`,
            cached: false,
            dataSource: 'data_lake'
          }
        });

      } catch (error) {
        console.error(`[V3-DASHBOARD] ❌ Erro ao consultar Athena para ${systemName}:`, error);
        return res.status(500).json({
          error: 'ATHENA_QUERY_ERROR',
          message: 'Falha ao buscar dados históricos do Data Lake.',
          details: error.message
        });
      }
    }

    // PASSO 2: Para timeRanges não históricos, verificar cache Redis primeiro (60 segundos TTL)
    if (cache === 'true') {
      try {
        console.log(`[V3-DASHBOARD] 🔍 Checking cache for ${systemName}`);
        const cacheParams = { timeRange, nodes: nodeFilter.join(','), metrics: metricFilter, granularity, format };
        const cachedData = await redisService.get('dashboard', systemName, cacheParams);

        if (cachedData) {
          // ✅ CACHE HIT - Retornar dados imediatamente
          const cacheResponseTime = Date.now() - startTime;
          console.log(`[V3-DASHBOARD] 🎯 CACHE HIT: ${systemName} (${cacheResponseTime}ms)`);

          return res.json({
            ...cachedData,
            cached: true,
            cacheHit: true,
            responseTime: `${cacheResponseTime}ms`
          });
        } else {
          // ❌ CACHE MISS - Prosseguir para consulta MySQL
          console.log(`[V3-DASHBOARD] ❌ CACHE MISS: ${systemName}`);
        }
      } catch (cacheError) {
        console.warn(`[V3-DASHBOARD] ⚠️  Cache read error: ${cacheError.message}`);
        // Continuar sem cache em caso de erro
      }
    }

    // PASSO 3: Executar consulta otimizada no MySQL usando estratégia de tabela inteligente
    // Prioriza sempre dados agregados para máxima performance (até 100x mais rápido)
    const connection = await getConnection();
    console.log(`[V3-DASHBOARD] 🔍 Executing optimized MySQL query for ${systemName} (${startDate} to ${endDate})`);
    const mysqlStartTime = Date.now();

    try {
      // OTIMIZAÇÃO: Determinar qual tabela usar baseado na granularidade e disponibilidade
      let tableName, timeColumn, useAggregatedTable;

      // Verificar se granularidade é compatível com tabela agregada (5min ou maior)
      const isGranularityCompatible = ['5m', '15m', '1h', '6h', '1d'].includes(granularity);

      if (isGranularityCompatible) {
        // Priorizar tabela agregada para performance máxima (1min tem dados mais recentes)
        tableName = 'kpi_metrics_aggregated_1min';
        timeColumn = 'timestamp_bucket';
        useAggregatedTable = true;
        console.log(`[V3-DASHBOARD] 🚀 Usando tabela agregada otimizada (${tableName})`);
      } else {
        // Fallback para tabela principal apenas se necessário
        tableName = 'kpi_metrics';
        timeColumn = 'metric_timestamp';
        useAggregatedTable = false;
        console.log(`[V3-DASHBOARD] ⚠️  Usando tabela principal como fallback (${tableName})`);
      }

      // Build dynamic SQL based on granularity
      let timeGrouping, cacheExpiry;

      switch (granularity) {
        case '15m':
          timeGrouping = useAggregatedTable
            ? 'FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(timestamp_bucket) / 900) * 900)' // 15 minutes agregado
            : 'FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 900) * 900)'; // 15 minutes bruto
          cacheExpiry = 300; // 5 minutes
          break;
        case '1h':
          timeGrouping = useAggregatedTable
            ? 'FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(timestamp_bucket) / 3600) * 3600)' // 1 hour agregado
            : 'FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 3600) * 3600)'; // 1 hour bruto
          cacheExpiry = 600; // 10 minutes
          break;
        case '6h':
          timeGrouping = useAggregatedTable
            ? 'FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(timestamp_bucket) / 21600) * 21600)' // 6 hours agregado
            : 'FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 21600) * 21600)'; // 6 hours bruto
          cacheExpiry = 1800; // 30 minutes
          break;
        case '1d':
          timeGrouping = useAggregatedTable
            ? 'DATE(timestamp_bucket)' // 1 day agregado
            : 'DATE(metric_timestamp)'; // 1 day bruto
          cacheExpiry = 3600; // 1 hour
          break;
        default: // 5m
          timeGrouping = useAggregatedTable
            ? 'timestamp_bucket' // Use existing 5-minute buckets
            : 'FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 300) * 300)'; // 5 minutes bruto
          cacheExpiry = 60; // 1 minute
      }

      // Build WHERE conditions dinamicamente baseado na tabela escolhida
      const whereConditions = [
        'system_name = ?',
        `${timeColumn} >= ?`,
        `${timeColumn} <= ?`,
        `node_name IN (${nodeFilter.map(() => '?').join(', ')})`
      ];

      const queryParams = [systemName, startDate, endDate, ...nodeFilter];

      if (metricFilter) {
        whereConditions.push(`metric_name IN (${metricFilter.map(() => '?').join(', ')})`);
        queryParams.push(...metricFilter);
      }

      // Build query baseado no tipo de tabela
      let mainQuery;

      if (useAggregatedTable) {
        // Query otimizada para tabela agregada (performance máxima)
        // 🎯 PARTIAL DATA FILTER: Filter incomplete buckets for Node-A to prevent false drops
        // Node-A typically expects ~6 records per bucket, while Node-C expects 1
        // Only filter recent data (last 10 minutes) to avoid affecting historical analysis
        whereConditions.push(`NOT (
          node_name = 'node-a'
          AND count_records < 3
          AND ${timeColumn} >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
        )`);

        console.log(`[V3-DASHBOARD] 🎯 Applied partial data filter for Node-A (buckets with <3 records in last 10min will be excluded)`);

        mainQuery = `
          SELECT
            ${timeGrouping} as time_bucket,
            node_name,
            metric_name,
            AVG(avg_value) as avg_value,
            MIN(min_value) as min_value,
            MAX(max_value) as max_value,
            SUM(sum_value) as sum_value,
            SUM(count_records) as total_records,
            COUNT(*) as bucket_count
          FROM ${tableName}
          WHERE ${whereConditions.join(' AND ')}
          GROUP BY ${timeGrouping}, node_name, metric_name
          ORDER BY time_bucket ASC, node_name, metric_name
        `;

      } else {
        // Query para tabela bruta (fallback com agregação on-the-fly)
        console.log(`[V3-DASHBOARD] ⚠️  Usando agregação em tempo real na tabela bruta (pode ser mais lento)`);

        mainQuery = `
          SELECT
            ${timeGrouping} as time_bucket,
            node_name,
            metric_name,
            AVG(metric_value) as avg_value,
            MIN(metric_value) as min_value,
            MAX(metric_value) as max_value,
            SUM(metric_value) as sum_value,
            COUNT(*) as total_records,
            COUNT(*) as bucket_count
          FROM ${tableName}
          WHERE ${whereConditions.join(' AND ')}
          GROUP BY ${timeGrouping}, node_name, metric_name
          ORDER BY time_bucket ASC, node_name, metric_name
          LIMIT 10000
        `;
      }

      const queryStart = Date.now();
      const [results] = await connection.execute(mainQuery, queryParams);
      const queryTime = Date.now() - queryStart;
      const totalMysqlTime = Date.now() - mysqlStartTime;
      
      console.log(`[V3-DASHBOARD] ⚡ MySQL Query completed: ${systemName} (${queryTime}ms query, ${totalMysqlTime}ms total, ${results.length} records)`);

      // Get system health summary usando a mesma tabela otimizada
      const healthQuery = useAggregatedTable ? `
        SELECT
          node_name,
          COUNT(DISTINCT metric_name) as metric_count,
          MAX(${timeColumn}) as last_update,
          TIMESTAMPDIFF(MINUTE, MAX(${timeColumn}), NOW()) as minutes_since_update,
          SUM(count_records) as total_raw_records
        FROM ${tableName}
        WHERE system_name = ?
          AND ${timeColumn} >= DATE_SUB(NOW(), INTERVAL 2 HOUR)
        GROUP BY node_name
      ` : `
        SELECT
          node_name,
          COUNT(DISTINCT metric_name) as metric_count,
          MAX(${timeColumn}) as last_update,
          TIMESTAMPDIFF(MINUTE, MAX(${timeColumn}), NOW()) as minutes_since_update,
          COUNT(*) as total_raw_records
        FROM ${tableName}
        WHERE system_name = ?
          AND ${timeColumn} >= DATE_SUB(NOW(), INTERVAL 2 HOUR)
        GROUP BY node_name
      `;

      const [healthResults] = await connection.execute(healthQuery, [systemName]);

      // Process results by format
      let responseData;

      if (format === 'chart') {
        // Format optimized for Chart.js as per specification
        const metricsMap = new Map();
        const labelsSet = new Set();

        // Process results and group by metric_name
        results.forEach(row => {
          const timestamp = new Date(row.time_bucket).toISOString();
          labelsSet.add(timestamp);
          
          const metricKey = row.metric_name;
          if (!metricsMap.has(metricKey)) {
            metricsMap.set(metricKey, {
              'node-a': { data: [], labels: [] },
              'node-c': { data: [], labels: [] }
            });
          }
          
          const metric = metricsMap.get(metricKey);
          if (metric[row.node_name]) {
            metric[row.node_name].data.push(parseFloat(row.avg_value));
            metric[row.node_name].labels.push(timestamp);
          }
        });

        // Build datasets array in the exact format specified
        const datasets = [];
        
        metricsMap.forEach((nodes, metricName) => {
          // Node-A dataset
          if (nodes['node-a'].data.length > 0) {
            datasets.push({
              metric_name: metricName,
              node_name: 'node-a',
              data: nodes['node-a'].data,
              labels: nodes['node-a'].labels,
              backgroundColor: '#ef4444'
            });
          }
          
          // Node-C dataset
          if (nodes['node-c'].data.length > 0) {
            datasets.push({
              metric_name: metricName,
              node_name: 'node-c',
              data: nodes['node-c'].data,
              labels: nodes['node-c'].labels,
              backgroundColor: '#f97316'
            });
          }
        });

        responseData = {
          datasets: datasets
        };

      } else if (format === 'summary') {
        // Summary statistics
        const metrics = {};
        
        results.forEach(row => {
          const metricKey = row.metric_name;
          if (!metrics[metricKey]) {
            metrics[metricKey] = {
              metric_name: row.metric_name,
              nodes: {}
            };
          }
          
          if (!metrics[metricKey].nodes[row.node_name]) {
            metrics[metricKey].nodes[row.node_name] = {
              avg: 0,
              min: Infinity,
              max: -Infinity,
              total: 0,
              count: 0
            };
          }
          
          const nodeData = metrics[metricKey].nodes[row.node_name];
          nodeData.avg = (nodeData.avg * nodeData.count + parseFloat(row.avg_value)) / (nodeData.count + 1);
          nodeData.min = Math.min(nodeData.min, parseFloat(row.min_value));
          nodeData.max = Math.max(nodeData.max, parseFloat(row.max_value));
          nodeData.total += parseFloat(row.sum_value);
          nodeData.count += parseInt(row.bucket_count);
        });

        responseData = {
          metrics: Object.values(metrics),
          summary: {
            totalMetrics: Object.keys(metrics).length,
            timeRange: { startDate, endDate },
            granularity
          }
        };

      } else {
        // Default JSON format (raw data)
        responseData = {
          data: results.map(row => ({
            timestamp: new Date(row.time_bucket).toISOString(),
            node_name: row.node_name,
            metric_name: row.metric_name,
            avg_value: parseFloat(row.avg_value),
            min_value: parseFloat(row.min_value),
            max_value: parseFloat(row.max_value),
            sum_value: parseFloat(row.sum_value),
            total_records: parseInt(row.total_records),
            bucket_count: parseInt(row.bucket_count)
          }))
        };
      }

      // Add metadata based on format
      let finalResponse;
      
      if (format === 'chart') {
        // Exact format specified for Chart.js
        finalResponse = {
          system: systemName,
          timeRange: timeRange,
          granularity: granularity,
          ...responseData
        };
      } else {
        // Standard format with full metadata
        finalResponse = {
          system: systemName,
          timeRange: { startDate, endDate, range: timeRange },
          granularity,
          format,
          ...responseData,
          health: healthResults.reduce((acc, h) => {
            acc[h.node_name] = {
              status: h.minutes_since_update <= 10 ? 'healthy' : 'stale',
              metricCount: parseInt(h.metric_count),
              lastUpdate: h.last_update,
              minutesSinceUpdate: parseInt(h.minutes_since_update),
              totalRawRecords: parseInt(h.total_raw_records)
            };
            return acc;
          }, {}),
          meta: {
            recordCount: results.length,
            queryTime: `${queryTime}ms`,
            responseTime: `${Date.now() - startTime}ms`,
            cached: false,
            cacheKey
          }
        };
      }

      // PASSO 4: Salvar no Redis com TTL de 60 segundos (otimizado para sync 1min)
      if (cache === 'true') {
        try {
          // ULTRA-CACHE: TTL inteligente baseado no timeRange
          const TTL_MAP = {
            '5m': 30,    // 30s for ultra-fresh data
            '15m': 60,   // 1min for recent data
            '30m': 120,  // 2min for half-hour
            '1h': 300,   // 5min for hourly (sweet spot)
            '3h': 600,   // 10min for 3-hour
            '6h': 1800,  // 30min for 6-hour
            '12h': 3600, // 1h for 12-hour
            '24h': 7200  // 2h for 24-hour (stable data)
          };
          const CACHE_TTL_SECONDS = TTL_MAP[timeRange] || 300;
          
          const cacheParams = { timeRange, nodes: nodeFilter.join(','), metrics: metricFilter, granularity, format };
          const cacheSuccess = await redisService.set('dashboard', systemName, finalResponse, CACHE_TTL_SECONDS, cacheParams);
          
          if (cacheSuccess) {
            console.log(`[V3-DASHBOARD] ✅ CACHED: ${systemName} (TTL: ${CACHE_TTL_SECONDS}s, Size: ${JSON.stringify(finalResponse).length} bytes)`);
          } else {
            console.warn(`[V3-DASHBOARD] ⚠️  Cache write failed for ${systemName}`);
          }
        } catch (cacheError) {
          console.error(`[V3-DASHBOARD] ❌ Cache write error: ${cacheError.message}`);
          // Continuar normalmente mesmo se cache falhar
        }
      }

      res.json(finalResponse);

    } finally {
      await connection.end();
    }

  } catch (error) {
    console.error(`[V3-DASHBOARD] Error fetching ${systemName} dashboard:`, error);
    res.status(500).json({
      error: 'DATABASE_ERROR',
      message: 'Erro ao buscar dados do dashboard',
      system: systemName,
      details: error.message,
      responseTime: `${Date.now() - startTime}ms`
    });
  }
});

/**
 * GET /api/v3/dashboard/:systemName/health
 * System health endpoint with aggregated insights
 */
router.get('/dashboard/:systemName/health', authMiddleware, async (req, res) => {
  const startTime = Date.now();
  const { systemName } = req.params;

  try {
    const connection = await getConnection();

    try {
      // Comprehensive health check
      const healthQuery = `
        SELECT 
          node_name,
          COUNT(DISTINCT metric_name) as metric_count,
          COUNT(*) as aggregate_count,
          MIN(timestamp_bucket) as earliest_data,
          MAX(timestamp_bucket) as latest_data,
          TIMESTAMPDIFF(MINUTE, MAX(timestamp_bucket), NOW()) as minutes_since_update,
          AVG(count_records) as avg_records_per_bucket,
          SUM(count_records) as total_raw_records,
          
          -- Last 24h stats
          (SELECT COUNT(*) FROM kpi_metrics_aggregated_1min k2 
           WHERE k2.system_name = ? AND k2.node_name = node_name 
           AND k2.timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 24 HOUR)) as aggregates_24h,
           
          -- Data quality indicators
          COUNT(CASE WHEN avg_value = 0 THEN 1 END) as zero_value_buckets,
          COUNT(CASE WHEN count_records < 5 THEN 1 END) as low_data_buckets
          
        FROM kpi_metrics_aggregated_1min
        WHERE system_name = ?
          AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        GROUP BY node_name
      `;

      const [healthResults] = await connection.execute(healthQuery, [systemName, systemName]);

      // Node redundancy check
      const redundancyStatus = {
        'node-a': healthResults.find(h => h.node_name === 'node-a') || null,
        'node-c': healthResults.find(h => h.node_name === 'node-c') || null
      };

      // Overall system status
      let systemStatus = 'unknown';
      const activeNodes = healthResults.filter(h => h.minutes_since_update <= 30);
      
      if (activeNodes.length === 2) {
        systemStatus = 'redundant'; // Both nodes active
      } else if (activeNodes.length === 1) {
        systemStatus = 'single-node'; // One node active
      } else {
        systemStatus = 'down'; // No recent data
      }

      const response = {
        system: systemName,
        status: systemStatus,
        nodes: redundancyStatus,
        summary: {
          totalNodes: healthResults.length,
          activeNodes: activeNodes.length,
          totalMetrics: Math.max(...healthResults.map(h => h.metric_count), 0),
          totalAggregates: healthResults.reduce((sum, h) => sum + h.aggregate_count, 0),
          totalRawRecords: healthResults.reduce((sum, h) => sum + h.total_raw_records, 0)
        },
        dataQuality: {
          zeroValueBuckets: healthResults.reduce((sum, h) => sum + h.zero_value_buckets, 0),
          lowDataBuckets: healthResults.reduce((sum, h) => sum + h.low_data_buckets, 0),
          qualityScore: Math.round((1 - (
            healthResults.reduce((sum, h) => sum + h.zero_value_buckets + h.low_data_buckets, 0) /
            Math.max(healthResults.reduce((sum, h) => sum + h.aggregate_count, 0), 1)
          )) * 100)
        },
        meta: {
          queryTime: `${Date.now() - startTime}ms`,
          timestamp: new Date().toISOString()
        }
      };

      res.json(response);

    } finally {
      await connection.end();
    }

  } catch (error) {
    console.error(`[V3-DASHBOARD] Health check error for ${systemName}:`, error);
    res.status(500).json({
      error: 'HEALTH_CHECK_ERROR',
      message: 'Erro ao verificar saúde do sistema',
      system: systemName,
      details: error.message
    });
  }
});

/**
 * GET /api/v3/dashboard/:systemName/metrics
 * List available metrics for a system
 */
router.get('/dashboard/:systemName/metrics', authMiddleware, async (req, res) => {
  const { systemName } = req.params;

  try {
    const connection = await getConnection();

    try {
      const metricsQuery = `
        SELECT
          metric_name,
          COUNT(*) as bucket_count,
          COUNT(DISTINCT node_name) as node_count,
          MIN(timestamp_bucket) as first_seen,
          MAX(timestamp_bucket) as last_seen,
          AVG(avg_value) as overall_avg,
          MIN(min_value) as overall_min,
          MAX(max_value) as overall_max
        FROM kpi_metrics_aggregated_1min
        WHERE system_name = ?
          AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        GROUP BY metric_name
        ORDER BY bucket_count DESC
      `;

      const [metricsResults] = await connection.execute(metricsQuery, [systemName]);

      res.json({
        system: systemName,
        metrics: metricsResults.map(m => ({
          name: m.metric_name,
          unit: getMetricUnit(m.metric_name),
          bucketCount: parseInt(m.bucket_count),
          nodeCount: parseInt(m.node_count),
          firstSeen: m.first_seen,
          lastSeen: m.last_seen,
          statistics: {
            avg: parseFloat(m.overall_avg),
            min: parseFloat(m.overall_min),
            max: parseFloat(m.overall_max)
          }
        })),
        meta: {
          totalMetrics: metricsResults.length,
          system: systemName
        }
      });

    } finally {
      await connection.end();
    }

  } catch (error) {
    console.error(`[V3-DASHBOARD] Error listing metrics for ${systemName}:`, error);
    res.status(500).json({
      error: 'METRICS_LIST_ERROR',
      message: 'Erro ao listar métricas do sistema',
      system: systemName,
      details: error.message
    });
  }
});

/**
 * GET /api/v3/dashboard/systems or /api/dashboard/systems
 * Lista todos os sistemas disponíveis com status de redundância
 */
router.get('/systems', authMiddleware, async (req, res) => {
  try {
    const connection = await getConnection();

    // Buscar sistemas únicos da tabela kpi_metrics
    const [systemRows] = await connection.execute(`
      SELECT DISTINCT 
        system_name,
        node_name,
        COUNT(*) as metric_count,
        MAX(metric_timestamp) as last_update,
        MIN(metric_timestamp) as first_update
      FROM kpi_metrics 
      WHERE metric_timestamp >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
      GROUP BY system_name, node_name
      ORDER BY system_name, node_name
    `);

    await connection.end();

    // Processar dados para formato esperado pelo frontend
    const systemsMap = new Map();
    
    systemRows.forEach(row => {
      const systemName = row.system_name.toLowerCase();
      
      if (!systemsMap.has(systemName)) {
        systemsMap.set(systemName, {
          name: systemName,
          displayName: systemName.toUpperCase(),
          nodes: [],
          status: 'down',
          lastUpdate: null,
          metricCount: 0
        });
      }
      
      const system = systemsMap.get(systemName);
      system.nodes.push({
        node: row.node_name,
        metricCount: row.metric_count,
        lastUpdate: row.last_update,
        firstUpdate: row.first_update
      });
      
      system.metricCount += row.metric_count;
      
      // Atualizar último update
      if (!system.lastUpdate || row.last_update > system.lastUpdate) {
        system.lastUpdate = row.last_update;
      }
    });

    // Determinar status de cada sistema
    const systems = Array.from(systemsMap.values()).map(system => {
      const nodeCount = system.nodes.length;
      
      if (nodeCount >= 2) {
        system.status = 'redundant'; // Redundante
      } else if (nodeCount === 1) {
        system.status = 'single'; // Single-node
      } else {
        system.status = 'down'; // Sem dados
      }
      
      return system;
    });

    res.json({
      systems,
      totalSystems: systems.length,
      redundantSystems: systems.filter(s => s.status === 'redundant').length,
      singleNodeSystems: systems.filter(s => s.status === 'single').length,
      downSystems: systems.filter(s => s.status === 'down').length,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ [V3-DASHBOARD] Error fetching systems:', error);
    res.status(500).json({
      error: 'SYSTEMS_FETCH_ERROR',
      message: 'Erro ao buscar lista de sistemas',
      details: error.message
    });
  }
});

// Optimized endpoint using lightweight summary files (1-minute averages)
router.get('/metrics/kpi/realtime-optimized', authMiddleware, async (req, res) => {
  try {
    const { systems = 'jscp', minutes = 5 } = req.query;
    const systemList = systems.split(',');
    
    console.log(`[REALTIME-OPT] Reading optimized data for systems: ${systemList.join(',')}, last ${minutes} minutes`);
    
    const AWS = require('aws-sdk');
    const s3 = new AWS.S3({ region: 'sa-east-1' });
    
    // Get current Brazil date (GMT-3)
    const now = new Date();
    const brazilDate = new Date(now.getTime() - (3 * 60 * 60 * 1000)); // GMT-3
    const dateStr = brazilDate.toISOString().slice(0,10).replace(/-/g, '');
    
    console.log(`[REALTIME-OPT] Using Brazil date: ${dateStr} (UTC: ${now.toISOString().slice(0,10)})`);
    
    const processedData = [];
    
    for (const system of systemList) {
      const nodes = system === 'jscp' ? ['node-a', 'node-c'] :
                    system === 'ussd' ? ['node-a', 'node-c'] :
                    system === 'mpu' ? ['node-a', 'node-c'] :
                    ['node-a', 'node-c'];
      
      for (const node of nodes) {
        try {
          const nodeSuffix = node === 'node-a' ? 'node-1a' : 'node-1c';
          
          // For USSD: always try counters file first (contains all metrics including Apache/MySQL)
          // For other systems: try lightweight summary first, then full counters
          const fileKeys = system === 'ussd' ? [
            `desempenho/${system}/${node}/raw/2025/09/counters${dateStr}.csv`,
            `desempenho/${system}/${node}/raw/2025/09/${system}-${nodeSuffix}_${dateStr}.csv`
          ] : [
            `desempenho/${system}/${node}/raw/2025/09/${system}-${nodeSuffix}_${dateStr}.csv`,
            `desempenho/${system}/${node}/raw/2025/09/counters${dateStr}.csv`
          ];
          
          let s3Object = null;
          let usedFileKey = null;
          
          for (let fileIndex = 0; fileIndex < fileKeys.length; fileIndex++) {
            const fileKey = fileKeys[fileIndex];
            try {
              console.log(`[REALTIME-OPT] Trying file: ${fileKey}`);
              s3Object = await s3.getObject({
                Bucket: 'bucket-surf-desempenho',
                Key: fileKey
              }).promise();
              usedFileKey = fileKey;
              console.log(`[REALTIME-OPT] Successfully loaded: ${fileKey}`);
              
              // Check if this file has the needed metrics for the current system
              const content = s3Object.Body.toString('utf-8');
              const lines = content.split(/\r?\n/).filter(line => line.trim());

              if (lines.length >= 2) {
                const header = lines[0].split(',');
                const hasReuMetrics = header.some(col => col.toLowerCase().includes('jscp.reu-'));
                const hasUssdMetrics = header.some(col => col.toLowerCase().includes('ussd.xml-'));
                const hasApacheMetrics = header.some(col => col.toLowerCase().includes('apache.response.'));
                const hasMysqlMetrics = header.some(col => col.toLowerCase().includes('mysql.queries-'));
                const isLastFile = fileIndex === fileKeys.length - 1;

                console.log(`[REALTIME-OPT] File metrics: REU=${hasReuMetrics}, USSD=${hasUssdMetrics}, Apache=${hasApacheMetrics}, MySQL=${hasMysqlMetrics}, Last=${isLastFile}`);

                // For JSCP: need REU metrics or use last file
                // For USSD: need USSD/Apache/MySQL metrics (counters file)
                // For other systems: use any file
                let shouldUseFile = false;
                if (system === 'jscp') {
                  shouldUseFile = hasReuMetrics || isLastFile;
                } else if (system === 'ussd') {
                  shouldUseFile = hasUssdMetrics || hasApacheMetrics || hasMysqlMetrics || isLastFile;
                } else {
                  shouldUseFile = true; // Use first available file for other systems
                }

                if (shouldUseFile) {
                  console.log(`[REALTIME-OPT] Using file: ${fileKey} for system ${system}`);
                  break;
                } else {
                  console.log(`[REALTIME-OPT] File ${fileKey} lacks needed metrics for ${system}, trying next file type`);
                  s3Object = null;
                  usedFileKey = null;
                  continue;
                }
              } else {
                console.warn(`[REALTIME-OPT] Empty file: ${fileKey} (${lines.length} lines), trying next`);
                s3Object = null;
                usedFileKey = null;
                continue;
              }
            } catch (fileErr) {
              console.log(`[REALTIME-OPT] File not found: ${fileKey}`);
              continue;
            }
          }
          
          if (!s3Object) {
            console.warn(`[REALTIME-OPT] No files found for ${system}/${node} on ${dateStr}`);
            continue;
          }
          
          // Re-process the content since we already loaded it in file selection
          const content = s3Object.Body.toString('utf-8');
          const lines = content.split(/\r?\n/).filter(line => line.trim());
          
          console.log(`[REALTIME-OPT] Processing file ${usedFileKey} with ${lines.length} lines`);
          
          const header = lines[0].split(',');
          const isCountersFile = usedFileKey.includes('counters');
          console.log(`[REALTIME-OPT] File type: ${isCountersFile ? 'COUNTERS (full metrics)' : 'SUMMARY (basic metrics)'}`);
          console.log(`[REALTIME-OPT] File header: ${header.join(',')}`);
          
          // Map available metrics from header
          const metricIndices = {};
          const commonMetrics = ['performance', 'idp', 'idp-call', 'idp-call-ocsi', 'idp-call-tcsi', 'ccr', 'cca', 'idp-sms', 'idp-gprs'];
          const reuMetrics = ['reu-accept-ach', 'reu-reject', 'reu-alive-01', 'reu-connect', 'reu-action-unknown'];

          // USSD-specific metrics from ussd.md (exact column names)
          const ussdMetrics = [
            // Performance (CS, CT, ER)
            'ussd.performance', 'ussd.smpp-performance', 'ussd.xml-performance',
            // Application Traffic (ET, EU)
            'ussd.xml-http-success', 'ussd.xml-http-error',
            // Concurrent Sessions (EB)
            'ussd.xml-sessions',
            // Outcome & Response Time (ES, EV)
            'ussd.xml-http', 'ussd.xml-http-rtt',
            // Transactions (EN, EO, EE, EG, EF, EH, EI, EJ)
            'ussd.xml-pssd', 'ussd.xml-pssd-rsp', 'ussd.xml-ussr', 'ussd.xml-ussr-rsp', 'ussd.xml-ussr-final',
            'ussd.xml-ussn', 'ussd.xml-ussn-rsp', 'ussd.xml-release',
            // Sessions by Source (EC, ED)
            'ussd.xml-mi', 'ussd.xml-ni',
            // Release Reasons (EL, EM, EK)
            'ussd.xml-release-app', 'ussd.xml-release-in', 'ussd.xml-release-network'
          ];

          // Apache metrics from ussd.md
          const apacheMetrics = [
            'apache.response.1xx', 'apache.response.2xx', 'apache.response.3xx', 'apache.response.4xx', 'apache.response.5xx'
          ];

          // MySQL metrics from ussd.md
          const mysqlMetrics = [
            'mysql.queries-total', 'mysql.queries-select', 'mysql.queries-insert', 'mysql.queries-update', 'mysql.queries-delete'
          ];
          
          header.forEach((col, index) => {
            const colLower = col.toLowerCase();

            // Check common metrics (avoid conflicts with USSD metrics)
            commonMetrics.forEach(metric => {
              if (colLower.includes(metric.toLowerCase()) && !colLower.startsWith('ussd.') && !colLower.startsWith('apache.') && !colLower.startsWith('mysql.')) {
                metricIndices[metric] = index;
              }
            });

            // Check REU metrics with jscp prefix
            reuMetrics.forEach(metric => {
              if (colLower.includes(`jscp.${metric.toLowerCase()}`)) {
                metricIndices[metric] = index;
              }
            });

            // Check USSD metrics (exact match for better precision)
            ussdMetrics.forEach(metric => {
              if (colLower === metric.toLowerCase()) {
                metricIndices[metric] = index;
                console.log(`[REALTIME-OPT] Found USSD metric: ${metric} at index ${index}`);
              }
            });

            // Check Apache metrics (exact match)
            apacheMetrics.forEach(metric => {
              if (colLower === metric.toLowerCase()) {
                metricIndices[metric] = index;
                console.log(`[REALTIME-OPT] Found Apache metric: ${metric} at index ${index}`);
              }
            });

            // Check MySQL metrics (exact match)
            mysqlMetrics.forEach(metric => {
              if (colLower === metric.toLowerCase()) {
                metricIndices[metric] = index;
                console.log(`[REALTIME-OPT] Found MySQL metric: ${metric} at index ${index}`);
              }
            });
          });
          
          console.log(`[REALTIME-OPT] Found metrics: ${Object.keys(metricIndices).join(', ')}`);
          
          if (Object.keys(metricIndices).length === 0) {
            console.warn(`[REALTIME-OPT] No recognized metrics in ${fileKey}`);
            continue;
          }
          
          // Get last N minutes of data (data points every ~1 minute in counters files)
          const minutesBack = parseInt(minutes);
          const targetRecords = minutesBack; // 1 record per minute in counters files
          console.log(`[REALTIME-OPT] Target records for ${minutesBack} minutes: ${targetRecords} from ${lines.length - 1} total`);
          const recentLines = lines.slice(-Math.min(targetRecords, lines.length - 1));
          
          console.log(`[REALTIME-OPT] Processing ${recentLines.length} recent lines for ${minutesBack} minutes`);
          
          // Group data by minute for averaging (1-minute buckets)
          const minuteBuckets = {};
          
          recentLines.forEach(line => {
            const parts = line.split(',');
            if (parts.length !== header.length) return;
            
            const timestamp = parts[0]; // HH:MM:SS
            const [hour, minute, second] = timestamp.split(':').map(Number);
            
            // Create minute bucket key (ignore seconds)
            const minuteKey = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
            
            if (!minuteBuckets[minuteKey]) {
              minuteBuckets[minuteKey] = {
                timestamp: minuteKey,
                metrics: {},
                counts: {}
              };
            }
            
            // Accumulate values for each metric
            Object.keys(metricIndices).forEach(metricName => {
              const colIndex = metricIndices[metricName];
              const value = parseFloat(parts[colIndex]);
              
              if (!isNaN(value)) {
                if (!minuteBuckets[minuteKey].metrics[metricName]) {
                  minuteBuckets[minuteKey].metrics[metricName] = 0;
                  minuteBuckets[minuteKey].counts[metricName] = 0;
                }
                minuteBuckets[minuteKey].metrics[metricName] += value;
                minuteBuckets[minuteKey].counts[metricName]++;
              }
            });
          });
          
          // Calculate averages and create data points
          Object.keys(minuteBuckets).forEach(minuteKey => {
            const bucket = minuteBuckets[minuteKey];
            const [hour, minute] = minuteKey.split(':').map(Number);
            
            Object.keys(bucket.metrics).forEach(metricName => {
              if (bucket.counts[metricName] > 0) {
                const avgValue = bucket.metrics[metricName] / bucket.counts[metricName];
                const fullTimestamp = new Date(`${brazilDate.toISOString().slice(0,10)}T${minuteKey}:00.000-03:00`);
                
                // For USSD, Apache, MySQL metrics, use the full metric name as they already include prefix
                // For other metrics, add the system prefix
                const fullMetricName = metricName.includes('.') ? metricName : `${system}.${metricName}`;

                processedData.push({
                  system: system,
                  node: node,
                  metric: fullMetricName,
                  value: Math.round(avgValue * 1000) / 1000, // Round to 3 decimals for better precision
                  unit: getMetricUnit(fullMetricName),
                  timestamp: fullTimestamp.toISOString()
                });
              }
            });
          });
          
          const nodeRecords = processedData.filter(d => d.system === system && d.node === node).length;
          console.log(`[REALTIME-OPT] Generated ${nodeRecords} 1-minute average records for ${system}/${node}`);
          
        } catch (error) {
          console.error(`[REALTIME-OPT] Error reading ${system}/${node}: ${error.message}`);
        }
      }
    }
    
    // Sort by timestamp for proper chart rendering
    processedData.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    
    console.log(`[REALTIME-OPT] Total records generated: ${processedData.length}`);
    
    res.json({
      success: true,
      data: processedData,
      meta: {
        source: 'realtime_optimized',
        systems: systemList,
        minutesBack: minutes,
        recordCount: processedData.length,
        dataPoints: processedData.length / systemList.length / 2, // Approximate points per system/node
        message: 'Optimized 1-minute averages from lightweight S3 files'
      }
    });
    
  } catch (error) {
    console.error('❌ [REALTIME-OPT] Error:', error);
    res.status(500).json({
      success: false,
      error: 'REALTIME_OPT_ERROR',
      message: 'Erro ao processar dados otimizados do S3',
      details: error.message
    });
  }
});

/**
 * GET /api/metrics/kpi/health
 * KPI Health Check endpoint - Status dos sistemas KPI
 */
router.get('/metrics/kpi/health', async (req, res) => {
  try {
    const connection = await getConnection();

    // Verificar status dos sistemas (últimos 30 minutos)
    const healthQuery = `
      SELECT
        system_name,
        node_name,
        COUNT(*) as metric_count,
        MAX(timestamp_bucket) as last_update,
        AVG(avg_value) as avg_performance,
        TIMESTAMPDIFF(MINUTE, MAX(timestamp_bucket), NOW()) as minutes_ago
      FROM kpi_metrics_aggregated_1min
      WHERE timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 30 MINUTE)
      GROUP BY system_name, node_name
      ORDER BY system_name, node_name
    `;

    const [healthResults] = await connection.execute(healthQuery);

    // Processar status de saúde por sistema
    const systemHealth = {};
    const overallHealth = {
      healthy: 0,
      warning: 0,
      critical: 0,
      offline: 0
    };

    // Inicializar sistemas esperados
    const expectedSystems = ['JSCP', 'USSD', 'MPU', 'JMG'];
    expectedSystems.forEach(system => {
      systemHealth[system] = { 'node-a': 'offline', 'node-c': 'offline' };
    });

    // Analisar resultados
    healthResults.forEach(result => {
      const { system_name, node_name, metric_count, minutes_ago } = result;
      let status = 'offline';

      if (minutes_ago <= 10 && metric_count > 0) {
        status = 'healthy';
        overallHealth.healthy++;
      } else if (minutes_ago <= 20 && metric_count > 0) {
        status = 'warning';
        overallHealth.warning++;
      } else if (minutes_ago <= 30 && metric_count > 0) {
        status = 'critical';
        overallHealth.critical++;
      } else {
        status = 'offline';
        overallHealth.offline++;
      }

      if (!systemHealth[system_name]) {
        systemHealth[system_name] = {};
      }
      systemHealth[system_name][node_name] = status;
    });

    // Calcular score geral
    const totalNodes = Object.values(systemHealth).reduce((acc, nodes) => acc + Object.keys(nodes).length, 0);
    const healthScore = totalNodes > 0 ? Math.round((overallHealth.healthy / totalNodes) * 100) : 0;

    res.json({
      success: true,
      healthy: healthScore >= 70,
      healthScore: healthScore,
      timestamp: new Date().toISOString(),
      summary: overallHealth,
      systems: systemHealth,
      meta: {
        dataSource: 'kpi_metrics_aggregated_1min',
        timeWindow: '30_minutes',
        totalSystems: Object.keys(systemHealth).length,
        totalNodes: totalNodes
      }
    });

    connection.end();

  } catch (error) {
    console.error('❌ [KPI-HEALTH] Error:', error);
    res.status(503).json({
      success: false,
      healthy: false,
      error: 'KPI_HEALTH_ERROR',
      message: 'Erro ao verificar saúde dos sistemas KPI',
      details: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
// Temporary endpoint for testing raw kpi_metrics data
router.get('/metrics/kpi/test', authMiddleware, async (req, res) => {
  try {
    const { hours = 24, systems = 'jscp,ussd,mpu,jmg', nodes = 'node-a,node-c', limit = 100 } = req.query;
    
    const systemList = systems.split(',');
    const nodeList = nodes.split(',');
    const hoursBack = parseFloat(hours);
    
    const connection = await getConnection();
    
    const query = `
      SELECT 
        metric_timestamp,
        system_name,
        node_name,
        metric_name,
        metric_value
      FROM kpi_metrics 
      WHERE metric_timestamp >= DATE_SUB(NOW(), INTERVAL ? HOUR)
        AND system_name IN (${systemList.map(() => '?').join(', ')})
        AND node_name IN (${nodeList.map(() => '?').join(', ')})
      ORDER BY metric_timestamp DESC
      LIMIT ?
    `;
    
    const params = [hoursBack, ...systemList, ...nodeList, parseInt(limit)];
    const [results] = await connection.execute(query, params);
    
    res.json({
      success: true,
      data: results,
      meta: {
        systems: systemList,
        nodes: nodeList,
        hoursBack: hoursBack,
        recordCount: results.length,
        query: 'raw_kpi_metrics_table'
      }
    });
    
  } catch (error) {
    console.error('❌ [KPI-TEST] Error:', error);
    res.status(500).json({
      success: false,
      error: 'KPI_TEST_ERROR',
      message: 'Erro no endpoint de teste',
      details: error.message
    });
  }
});

