/**
 * PGW/SAEGW API Routes
 * Endpoints para métricas do PGW (SNE e SPO nodes)
 */

const express = require('express');
const router = express.Router();
const { mysqlQuery } = require('../config/database');
const { authenticateToken } = require('../middleware/auth');

/**
 * GET /api/pgw/realtime
 * Retorna métricas em tempo real para ambos os nodes (SNE e SPO)
 */
router.get('/realtime', authenticateToken, async (req, res) => {
  try {
    console.log('[PGW-REALTIME] Request received:', req.query);
    const hours = parseInt(req.query.hours) || 1;
    const startTime = new Date();
    startTime.setHours(startTime.getHours() - hours);

    console.log(`[PGW-REALTIME] Fetching data for last ${hours} hours`);

    // Query otimizada para buscar métricas dos últimos X horas
    const rows = await mysqlQuery(`
      SELECT
        node_name,
        metric_category,
        metric_name,
        avg_value,
        alert_status,
        timestamp_bucket
      FROM pgw_metrics_aggregated_10min
      WHERE timestamp_bucket >= ?
      ORDER BY timestamp_bucket DESC, node_name, metric_category
    `, [startTime]);

    console.log(`[PGW-REALTIME] Found ${rows.length} rows`);

    // Transformar em estrutura hierárquica
    const data = {
      sne: { health: {}, connectivity: {}, policy: {} },
      spo: { health: {}, connectivity: {}, policy: {} },
      timestamps: []
    };

    const timestampSet = new Set();

    rows.forEach(row => {
      const node = row.node_name.toLowerCase();
      const category = row.metric_category;
      const metric = row.metric_name;

      if (!data[node][category][metric]) {
        data[node][category][metric] = [];
      }

      data[node][category][metric].push({
        value: parseFloat(row.avg_value),
        status: row.alert_status,
        timestamp: row.timestamp_bucket
      });

      timestampSet.add(row.timestamp_bucket.toISOString());
    });

    data.timestamps = Array.from(timestampSet).sort();

    const response = {
      success: true,
      data,
      metadata: {
        hours,
        startTime,
        totalRecords: rows.length
      }
    };

    console.log('[PGW-REALTIME] Sending response with', rows.length, 'records');
    res.json(response);

  } catch (error) {
    console.error('Error fetching PGW realtime data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch PGW metrics',
      message: error.message
    });
  }
});

/**
 * GET /api/pgw/:node/health
 * Retorna métricas de saúde para um node específico (SNE ou SPO)
 */
router.get('/:node/health', authenticateToken, async (req, res) => {
  const { node } = req.params;

  if (!['sne', 'spo'].includes(node.toLowerCase())) {
    return res.status(400).json({
      success: false,
      error: 'Invalid node. Use "sne" or "spo"'
    });
  }

  try {
    // Buscar métricas mais recentes de saúde
    const rows = await mysqlQuery(`
      SELECT
        metric_name,
        avg_value,
        alert_status,
        timestamp_bucket
      FROM pgw_metrics_aggregated_10min
      WHERE node_name = ?
        AND metric_category = 'health'
        AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
      ORDER BY timestamp_bucket DESC, metric_name
      LIMIT 50
    `, [node.toLowerCase()]);

    const healthMetrics = {};
    rows.forEach(row => {
      if (!healthMetrics[row.metric_name]) {
        healthMetrics[row.metric_name] = {
          current: parseFloat(row.avg_value),
          status: row.alert_status,
          lastUpdate: row.timestamp_bucket
        };
      }
    });

    // Determinar status geral
    const statuses = Object.values(healthMetrics).map(m => m.status);
    const overallStatus = statuses.includes('red') ? 'red' :
                         statuses.includes('yellow') ? 'yellow' : 'green';

    res.json({
      success: true,
      node: node.toUpperCase(),
      overallStatus,
      metrics: healthMetrics,
      timestamp: new Date()
    });

  } catch (error) {
    console.error(`Error fetching ${node} health:`, error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch health metrics',
      message: error.message
    });
  }
});

/**
 * GET /api/pgw/comparison
 * Compara métricas entre SNE e SPO
 */
router.get('/comparison', authenticateToken, async (req, res) => {
  try {
    const hours = parseInt(req.query.hours) || 24;
    const startTime = new Date();
    startTime.setHours(startTime.getHours() - hours);

    // Query para comparação de métricas chave
    const rows = await mysqlQuery(`
      SELECT
        node_name,
        metric_category,
        metric_name,
        AVG(avg_value) as avg_value,
        MIN(min_value) as min_value,
        MAX(max_value) as max_value,
        COUNT(*) as sample_count
      FROM pgw_metrics_aggregated_10min
      WHERE timestamp_bucket >= ?
        AND metric_name IN ('cpu', 'memory', 'flows', 'successRate', 'avgJitter')
      GROUP BY node_name, metric_category, metric_name
    `, [startTime]);

    const comparison = {
      sne: {},
      spo: {}
    };

    rows.forEach(row => {
      const node = row.node_name.toLowerCase();
      const key = `${row.metric_category}.${row.metric_name}`;

      comparison[node][key] = {
        avg: parseFloat(row.avg_value),
        min: parseFloat(row.min_value),
        max: parseFloat(row.max_value),
        samples: row.sample_count
      };
    });

    res.json({
      success: true,
      comparison,
      period: { hours, startTime },
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Error in PGW comparison:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to compare PGW nodes',
      message: error.message
    });
  }
});

/**
 * GET /api/pgw/chart/:category
 * Retorna dados formatados para Chart.js de uma categoria específica
 */
router.get('/chart/:category', authenticateToken, async (req, res) => {
  const { category } = req.params;

  if (!['health', 'connectivity', 'policy'].includes(category)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid category. Use "health", "connectivity", or "policy"'
    });
  }

  try {
    const hours = parseInt(req.query.hours) || 6;
    const startTime = new Date();
    startTime.setHours(startTime.getHours() - hours);

    const rows = await mysqlQuery(`
      SELECT
        node_name,
        metric_name,
        avg_value,
        timestamp_bucket
      FROM pgw_metrics_aggregated_10min
      WHERE metric_category = ?
        AND timestamp_bucket >= ?
      ORDER BY timestamp_bucket ASC, node_name, metric_name
    `, [category, startTime]);

    // Estruturar dados para Chart.js
    const timestamps = [...new Set(rows.map(r => r.timestamp_bucket.toISOString()))].sort();
    const metrics = [...new Set(rows.map(r => r.metric_name))];

    const datasets = [];
    const colors = {
      sne: { primary: '#2563eb', secondary: '#60a5fa' },
      spo: { primary: '#059669', secondary: '#34d399' }
    };

    metrics.forEach(metric => {
      ['sne', 'spo'].forEach(node => {
        const nodeData = rows.filter(r => r.node_name === node && r.metric_name === metric);
        const data = timestamps.map(ts => {
          const point = nodeData.find(d => d.timestamp_bucket.toISOString() === ts);
          return point ? parseFloat(point.avg_value) : null;
        });

        datasets.push({
          label: `${metric} (${node.toUpperCase()})`,
          data,
          borderColor: colors[node].primary,
          backgroundColor: colors[node].secondary,
          borderWidth: 2,
          fill: false
        });
      });
    });

    res.json({
      success: true,
      category,
      chartData: {
        labels: timestamps.map(ts => new Date(ts).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit'
        })),
        datasets
      },
      metadata: {
        hours,
        metricsCount: metrics.length,
        dataPoints: timestamps.length
      }
    });

  } catch (error) {
    console.error(`Error fetching chart data for ${category}:`, error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch chart data',
      message: error.message
    });
  }
});

/**
 * GET /api/pgw/summary
 * Retorna resumo executivo de ambos os nodes
 */
router.get('/summary', authenticateToken, async (req, res) => {
  try {
    // Buscar últimas métricas de cada node (últimas 4 horas para garantir dados)
    const rows = await mysqlQuery(`
      SELECT
        node_name,
        metric_category,
        metric_name,
        avg_value,
        alert_status,
        timestamp_bucket
      FROM pgw_metrics_aggregated_10min
      WHERE timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 4 HOUR)
      ORDER BY timestamp_bucket DESC
    `);

    const summary = {
      sne: { status: 'green', lastUpdate: null, metrics: {} },
      spo: { status: 'green', lastUpdate: null, metrics: {} }
    };

    rows.forEach(row => {
      const node = row.node_name.toLowerCase();
      const key = `${row.metric_category}.${row.metric_name}`;

      if (!summary[node].metrics[key]) {
        summary[node].metrics[key] = {
          value: parseFloat(row.avg_value),
          status: row.alert_status
        };

        if (!summary[node].lastUpdate || row.timestamp_bucket > summary[node].lastUpdate) {
          summary[node].lastUpdate = row.timestamp_bucket;
        }

        // Atualizar status geral do node
        if (row.alert_status === 'red') {
          summary[node].status = 'red';
        } else if (row.alert_status === 'yellow' && summary[node].status !== 'red') {
          summary[node].status = 'yellow';
        }
      }
    });

    res.json({
      success: true,
      summary,
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Error fetching PGW summary:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch summary',
      message: error.message
    });
  }
});

module.exports = router;