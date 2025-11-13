/**
 * Endpoint otimizado para servir dados Parquet
 * Performance superior e tamanho drasticamente menor
 */

const express = require('express');
const fs = require('fs');
const parquet = require('parquetjs');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');

const PARQUET_FILE = '/tmp/realtime-cache.parquet';
const METADATA_FILE = '/tmp/realtime-cache-metadata.json';

// Cache em memória para dados frequentemente acessados
let memoryCache = {
  data: null,
  timestamp: null,
  ttl: 5 * 60 * 1000 // 5 minutos
};

/**
 * Lê arquivo Parquet e converte para formato API
 */
async function readParquetData(filters = {}) {
  console.log('📖 [PARQUET] Reading parquet file...');
  
  const reader = await parquet.ParquetReader.openFile(PARQUET_FILE);
  const cursor = reader.getCursor();
  
  let record = null;
  const data = [];
  
  while (record = await cursor.next()) {
    // Aplicar filtros se fornecidos
    if (filters.system && record.system !== filters.system) continue;
    if (filters.node && record.node !== filters.node) continue;
    if (filters.hours) {
      const hoursDiff = (Date.now() - record.timestamp) / (1000 * 60 * 60);
      if (hoursDiff > filters.hours) continue;
    }
    
    data.push({
      metric_name: record.metric,
      metric_value: record.value.toFixed(4),
      metric_unit: 'count',
      metric_timestamp: new Date(record.timestamp).toISOString(),
      node_source: record.node,
      object_id_name: new Date(record.timestamp).toISOString().split('T')[1],
      data_age_seconds: Math.floor((Date.now() - record.timestamp) / 1000),
      latest_timestamp: new Date(record.timestamp).toISOString(),
      timestamp: new Date(record.timestamp).toISOString(),
      freshness_status: 'fresh',
      sampling_strategy: 'parquet_cache'
    });
  }
  
  await reader.close();
  console.log(`📊 [PARQUET] Read ${data.length} records from parquet file`);
  return data;
}

/**
 * Converte dados para formato KPI API compatível
 */
function formatForKPIAPI(data) {
  const grouped = {};
  
  data.forEach(record => {
    // Use system field from parquet data directly
    const system = record.metric_name.startsWith('jscp') ? 'jscp' :
                   record.metric_name.startsWith('ussd') ? 'ussd' :
                   record.metric_name.startsWith('mpu') ? 'mpu' :
                   record.metric_name.startsWith('jmg') ? 'jmg' : 'jscp'; // Default to jscp for now
    
    if (!grouped[system]) {
      grouped[system] = {};
    }
    
    if (!grouped[system][record.node_source]) {
      grouped[system][record.node_source] = [];
    }
    
    grouped[system][record.node_source].push(record);
  });
  
  return grouped;
}

// GET /api/parquet-cache/kpi/realtime - Serve dados Parquet otimizados
router.get('/kpi/realtime', authMiddleware, async (req, res) => {
  try {
    console.log('🚀 [PARQUET] KPI realtime request received');
    
    // Verificar se arquivo existe
    if (!fs.existsSync(PARQUET_FILE)) {
      return res.status(404).json({
        error: 'PARQUET_FILE_NOT_FOUND',
        message: 'Arquivo parquet não encontrado. Execute populate-parquet-cache.js primeiro.',
        timestamp: new Date().toISOString()
      });
    }

    // Usar cache em memória se válido
    const cacheAge = memoryCache.timestamp ? Date.now() - memoryCache.timestamp : Infinity;
    if (memoryCache.data && cacheAge < memoryCache.ttl) {
      console.log(`💾 [PARQUET] Using memory cache, age: ${Math.round(cacheAge/1000)}s`);
      return res.json({
        data: memoryCache.data,
        source: 'parquet_memory_cache',
        cache_age_seconds: Math.round(cacheAge/1000),
        timestamp: new Date().toISOString()
      });
    }

    // Ler filtros da query
    const filters = {
      system: req.query.system,
      node: req.query.node,
      hours: req.query.hours ? parseFloat(req.query.hours) : null
    };

    // Ler dados do Parquet
    const rawData = await readParquetData(filters);
    const formattedData = formatForKPIAPI(rawData);
    
    // Atualizar cache em memória
    memoryCache = {
      data: formattedData,
      timestamp: Date.now(),
      ttl: memoryCache.ttl
    };
    
    const response = {
      data: formattedData,
      source: 'parquet_cache',
      total_records: rawData.length,
      filters_applied: filters,
      timestamp: new Date().toISOString(),
      cache_status: 'refreshed'
    };
    
    console.log(`✅ [PARQUET] Returned ${rawData.length} records for ${Object.keys(formattedData).length} systems`);
    res.json(response);
    
  } catch (error) {
    console.error('❌ [PARQUET] Error:', error.message);
    res.status(500).json({
      error: 'PARQUET_CACHE_ERROR',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/parquet-cache/status - Status do cache Parquet
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const parquetExists = fs.existsSync(PARQUET_FILE);
    const metadataExists = fs.existsSync(METADATA_FILE);
    
    let parquetStats = null;
    let metadata = null;
    
    if (parquetExists) {
      parquetStats = fs.statSync(PARQUET_FILE);
    }
    
    if (metadataExists) {
      try {
        metadata = JSON.parse(fs.readFileSync(METADATA_FILE, 'utf8'));
      } catch (e) {
        // Ignore metadata parse errors
      }
    }
    
    res.json({
      parquet_file_exists: parquetExists,
      metadata_file_exists: metadataExists,
      parquet_file_size_mb: parquetExists ? (parquetStats.size / 1024 / 1024).toFixed(2) : null,
      parquet_modified: parquetExists ? parquetStats.mtime.toISOString() : null,
      memory_cache_active: !!memoryCache.data,
      memory_cache_age_seconds: memoryCache.timestamp ? Math.round((Date.now() - memoryCache.timestamp) / 1000) : null,
      metadata: metadata,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    res.status(500).json({
      error: 'STATUS_ERROR',
      message: error.message
    });
  }
});

// POST /api/parquet-cache/refresh - Regenerar cache Parquet
router.post('/refresh', authMiddleware, async (req, res) => {
  try {
    const { spawn } = require('child_process');
    const scriptPath = '/projetos/dash_desempenho/backend/scripts/populate-parquet-cache.js';
    
    console.log('🔄 [PARQUET] Triggering parquet cache refresh...');
    
    // Limpar cache em memória
    memoryCache = {
      data: null,
      timestamp: null,
      ttl: memoryCache.ttl
    };
    
    const child = spawn('node', [scriptPath], { 
      detached: true,
      stdio: 'ignore'
    });
    
    child.unref();
    
    res.json({
      message: 'Parquet cache refresh triggered',
      script_path: scriptPath,
      pid: child.pid,
      memory_cache_cleared: true,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    res.status(500).json({
      error: 'REFRESH_ERROR',
      message: error.message
    });
  }
});

// GET /api/parquet-cache/metadata - Metadados detalhados
router.get('/metadata', authMiddleware, async (req, res) => {
  try {
    if (!fs.existsSync(METADATA_FILE)) {
      return res.status(404).json({
        error: 'METADATA_NOT_FOUND',
        message: 'Arquivo de metadados não encontrado'
      });
    }
    
    const metadata = JSON.parse(fs.readFileSync(METADATA_FILE, 'utf8'));
    res.json(metadata);
    
  } catch (error) {
    res.status(500).json({
      error: 'METADATA_ERROR',
      message: error.message
    });
  }
});

module.exports = router;