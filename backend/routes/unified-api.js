/**
 * UNIFIED API v4.0 - Single endpoint for all data needs
 * 
 * REVOLUTIONARY APPROACH: 
 * - 1 coleta → 1 processamento → múltiplos formatos de saída
 * - Timezone handling centralizado 
 * - Cache inteligente por formato de saída
 * - Real-time processing sem duplicação
 */

const express = require('express');
const router = express.Router();
const UnifiedDataProcessor = require('../services/UnifiedDataProcessor');

// Cache Redis
const redisService = require('../services/redisService');

/**
 * GET /api/unified/data
 * Endpoint único que serve múltiplos casos de uso:
 * 
 * Parâmetros:
 * - systems: jscp,ussd,mpu,jmg (padrão: todos)
 * - nodes: node-a,node-c (padrão: todos disponíveis) 
 * - format: realtime_api|charts_api|aggregated_5min (padrão: realtime_api)
 * - hours: 1,2,24 (padrão: 1) - APENAS para dados do banco
 * - source: live|database (padrão: live)
 * 
 * Exemplos:
 * /api/unified/data?systems=jscp&format=realtime_api&source=live
 * /api/unified/data?systems=jscp,ussd&format=charts_api&hours=24&source=database
 */
router.get('/data', async (req, res) => {
  const startTime = Date.now();
  
  try {
    const {
      systems = 'jscp,ussd,mpu,jmg',
      nodes = 'node-a,node-c',
      format = 'realtime_api',
      hours = '1',
      source = 'live'
    } = req.query;
    
    const systemList = systems.split(',');
    const nodeList = nodes.split(',');
    const outputFormat = format;
    const hoursBack = parseInt(hours);
    
    console.log(`[UNIFIED-API] Request: systems=${systemList.join(',')} format=${outputFormat} source=${source}`);
    
    // CACHE KEY baseado nos parâmetros
    const cacheKey = `unified:${systemList.sort().join(',')}:${nodeList.sort().join(',')}:${outputFormat}:${source}:${hoursBack}`;
    
    // Tentar cache primeiro (TTL menor para dados live)
    const cacheTTL = source === 'live' ? 60 : 300; // 1min live, 5min database
    const cachedData = await redisService.getWithFallback(cacheKey);
    
    if (cachedData) {
      console.log(`[UNIFIED-API] Cache hit: ${cacheKey}`);
      return res.json({
        success: true,
        cached: true,
        ...cachedData,
        meta: {
          ...cachedData.meta,
          requestTime: `${Date.now() - startTime}ms`
        }
      });
    }
    
    let responseData;
    
    if (source === 'live') {
      // PROCESSAMENTO EM TEMPO REAL - Direto do S3
      responseData = await processLiveData(systemList, nodeList, outputFormat);
      
    } else {
      // DADOS HISTÓRICOS - Do banco de dados
      responseData = await processDatabaseData(systemList, nodeList, outputFormat, hoursBack);
    }
    
    // Adicionar metadados
    const response = {
      success: true,
      cached: false,
      ...responseData,
      meta: {
        source,
        systems: systemList,
        nodes: nodeList.filter(n => systemList.some(s => getSystemNodes(s).includes(n))),
        format: outputFormat,
        hoursBack: source === 'database' ? hoursBack : undefined,
        timestamp: new Date().toISOString(),
        requestTime: `${Date.now() - startTime}ms`,
        recordCount: getRecordCount(responseData, outputFormat)
      }
    };
    
    // Cache da resposta
    await redisService.setWithTTL(cacheKey, response, cacheTTL);
    
    console.log(`[UNIFIED-API] Processed: ${response.meta.recordCount} records in ${response.meta.requestTime}`);
    
    res.json(response);
    
  } catch (error) {
    console.error('[UNIFIED-API] Error:', error.message);
    res.status(500).json({
      success: false,
      error: 'UNIFIED_API_ERROR',
      message: 'Erro no processamento unificado de dados',
      details: error.message
    });
  }
});

/**
 * LIVE DATA PROCESSOR - Processamento em tempo real do S3
 */
async function processLiveData(systemList, nodeList, outputFormat) {
  const processor = new UnifiedDataProcessor();
  const results = [];
  
  // Processar cada sistema
  for (const systemName of systemList) {
    const system = processor.systems.find(s => s.name === systemName);
    if (!system) continue;
    
    // Filtrar apenas nodes válidos para este sistema
    const validNodes = system.nodes.filter(node => nodeList.includes(node));
    
    for (const node of validNodes) {
      // Obter arquivos para processar
      const filesToProcess = await processor.getFilesToProcess(system, node, 1); // Apenas arquivo mais recente
      
      for (const fileKey of filesToProcess) {
        console.log(`[LIVE-PROCESSING] ${systemName}/${node}: ${fileKey}`);
        
        // 1. EXTRAIR dados do arquivo
        const extractedData = await processor.extractDataFromFile(fileKey);
        
        if (!extractedData.success) {
          console.warn(`⚠️  Failed to extract ${fileKey}: ${extractedData.error}`);
          continue;
        }
        
        // 2. PROCESSAR no formato solicitado
        const processedData = processor.processExtractedData(extractedData, systemName, node, outputFormat);
        
        if (processedData.success) {
          results.push(processedData);
        }
      }
    }
  }
  
  // 3. CONSOLIDAR resultados por formato
  return consolidateResults(results, outputFormat);
}

/**
 * DATABASE PROCESSOR - Dados históricos do banco
 */
async function processDatabaseData(systemList, nodeList, outputFormat, hoursBack) {
  const mysql = require('mysql2/promise');
  
  const connection = await mysql.createConnection({
    host: process.env.RDS_MYSQL_HOST,
    user: process.env.RDS_MYSQL_USER,
    password: process.env.RDS_MYSQL_PASSWORD,
    database: process.env.RDS_MYSQL_DATABASE,
    charset: 'utf8mb4',
    timezone: '+00:00'
  });
  
  try {
    // Query otimizada baseada no formato solicitado
    const query = buildDatabaseQuery(outputFormat, hoursBack, systemList.length, nodeList.length);
    const params = [...systemList, ...nodeList, hoursBack];
    
    console.log(`[DATABASE-PROCESSING] Query: systems=${systemList.join(',')} nodes=${nodeList.join(',')} hours=${hoursBack}`);
    
    const [rows] = await connection.execute(query, params);
    
    // Processar resultados baseado no formato
    return processDatabaseResults(rows, outputFormat);
    
  } finally {
    await connection.end();
  }
}

/**
 * RESULT CONSOLIDATORS - Consolida resultados por formato
 */
function consolidateResults(results, format) {
  switch (format) {
    case 'realtime_api':
      const allData = results.flatMap(r => r.data || []);
      // Ordenar por timestamp
      allData.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      return { data: allData };
      
    case 'charts_api':
      const allCharts = results.flatMap(r => r.charts || []);
      // Agrupar por métrica
      const chartsByMetric = new Map();
      
      allCharts.forEach(chart => {
        const key = chart.metric;
        if (!chartsByMetric.has(key)) {
          chartsByMetric.set(key, {
            metric: chart.metric,
            unit: chart.unit,
            nodes: new Map()
          });
        }
        
        chartsByMetric.get(key).nodes.set(chart.node, {
          labels: chart.labels,
          data: chart.data
        });
      });
      
      return { 
        charts: Array.from(chartsByMetric.values()).map(chart => ({
          metric: chart.metric,
          unit: chart.unit,
          datasets: Array.from(chart.nodes.entries()).map(([node, data]) => ({
            label: node,
            data: data.data,
            labels: data.labels
          }))
        }))
      };
      
    case 'aggregated_5min':
      return { 
        message: 'Aggregated data stored in database',
        recordsProcessed: results.reduce((sum, r) => sum + (r.records?.length || 0), 0)
      };
      
    default:
      return { results };
  }
}

/**
 * DATABASE QUERY BUILDERS
 */
function buildDatabaseQuery(format, hoursBack, systemCount, nodeCount) {
  const baseQuery = `
    SELECT
      system_name,
      node_name,
      metric_name,
      timestamp_bucket,
      avg_value,
      sum_value,
      count_records
    FROM kpi_metrics_aggregated_1min
    WHERE system_name IN (${Array(systemCount).fill('?').join(',')})
      AND node_name IN (${Array(nodeCount).fill('?').join(',')})
      AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL ? HOUR)
      AND NOT (
        node_name = 'node-a'
        AND count_records < 3
        AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
      )
  `;

  switch (format) {
    case 'realtime_api':
      return baseQuery + `
        ORDER BY timestamp_bucket DESC, system_name, node_name
        LIMIT 10000`;

    case 'charts_api':
      return baseQuery + `
        ORDER BY timestamp_bucket ASC, metric_name, node_name
        LIMIT 50000`;

    default:
      return baseQuery + ` ORDER BY timestamp_bucket DESC LIMIT 5000`;
  }
}

function processDatabaseResults(rows, format) {
  switch (format) {
    case 'realtime_api':
      return {
        data: rows.map(row => ({
          system: row.system_name,
          node: row.node_name,
          metric: row.metric_name,
          value: parseFloat(row.avg_value),
          unit: 'ops/s',
          timestamp: new Date(row.timestamp_bucket).toISOString()
        }))
      };
      
    case 'charts_api':
      // Agrupar por métrica e node para Chart.js
      const chartData = new Map();
      
      rows.forEach(row => {
        const key = `${row.metric_name}|${row.node_name}`;
        
        if (!chartData.has(key)) {
          chartData.set(key, {
            metric: row.metric_name,
            node: row.node_name,
            unit: 'ops/s',
            points: []
          });
        }
        
        chartData.get(key).points.push({
          x: new Date(row.timestamp_bucket).toISOString(),
          y: parseFloat(row.avg_value)
        });
      });
      
      return {
        charts: Array.from(chartData.values()).map(chart => ({
          metric: chart.metric,
          node: chart.node,
          unit: chart.unit,
          labels: chart.points.map(p => p.x),
          data: chart.points.map(p => p.y)
        }))
      };
      
    default:
      return { raw: rows };
  }
}

/**
 * UTILITIES
 */
function getSystemNodes(systemName) {
  const nodeMap = {
    jscp: ['node-a', 'node-c'],
    jmg: ['node-a', 'node-c'],
    ussd: ['node-a'],
    mpu: ['node-c']
  };
  return nodeMap[systemName] || [];
}

function getRecordCount(data, format) {
  switch (format) {
    case 'realtime_api':
      return data.data?.length || 0;
    case 'charts_api':
      return data.charts?.reduce((sum, chart) => sum + (chart.data?.length || chart.labels?.length || 0), 0) || 0;
    default:
      return data.recordsProcessed || data.raw?.length || 0;
  }
}

/**
 * GET /api/unified/health
 * Health check endpoint
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    service: 'unified-data-processor',
    version: '4.0',
    timestamp: new Date().toISOString(),
    features: [
      'real-time S3 processing',
      'historical database queries', 
      'multiple output formats',
      'intelligent caching',
      'timezone handling',
      'node synchronization'
    ]
  });
});

/**
 * GET /api/unified/systems
 * Lista sistemas disponíveis e suas configurações
 */
router.get('/systems', (req, res) => {
  const processor = new UnifiedDataProcessor();
  
  const systems = processor.systems.map(system => ({
    name: system.name,
    nodes: system.nodes,
    requiresSync: system.requiresSync,
    metrics: Object.keys(processor.metricsConfig[system.name] || {}),
    supportedFormats: ['realtime_api', 'charts_api', 'aggregated_5min']
  }));
  
  res.json({
    success: true,
    systems,
    totalSystems: systems.length,
    totalMetrics: systems.reduce((sum, s) => sum + s.metrics.length, 0),
    supportedFormats: ['realtime_api', 'charts_api', 'aggregated_5min'],
    sources: ['live', 'database']
  });
});

module.exports = router;