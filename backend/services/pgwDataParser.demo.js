/**
 * PGW Data Parser - Usage Demonstration
 *
 * This demo script shows practical examples of using the pgwDataParser
 * in a real-world scenario (API integration, dashboard, alerts, etc.)
 *
 * Run: node backend/services/pgwDataParser.demo.js
 */

const {
  parsePGWFile,
  parsePGWFiles,
  transformToChartData,
  getSystemOverview,
  CHART_COLORS,
  HEALTH_THRESHOLDS
} = require('./pgwDataParser');

const path = require('path');

// ============================================================================
// DEMO 1: Single File Analysis
// ============================================================================

async function demo1_singleFileAnalysis() {
  console.log('\n==========================================');
  console.log('DEMO 1: Single File Analysis');
  console.log('==========================================\n');

  try {
    const filePath = '/tmp/pgw_sne_sample.xml.gz';
    console.log(`Analyzing file: ${path.basename(filePath)}\n`);

    const metrics = await parsePGWFile(filePath);

    console.log('RAW METRICS EXTRACTED:');
    console.log('----------------------');
    console.log(JSON.stringify(metrics, null, 2));

    console.log('\n\nSYSTEM OVERVIEW (Dashboard Summary):');
    console.log('-------------------------------------');
    const overview = getSystemOverview(metrics);
    console.log(JSON.stringify(overview, null, 2));

  } catch (error) {
    console.error('Demo 1 failed:', error.message);
  }
}

// ============================================================================
// DEMO 2: Chart.js Transformation (Multiple Files)
// ============================================================================

async function demo2_chartTransformation() {
  console.log('\n\n==========================================');
  console.log('DEMO 2: Chart.js Transformation');
  console.log('==========================================\n');

  try {
    const files = [
      '/tmp/pgw_sne_sample.xml.gz',
      '/tmp/pgw_spo_sample.xml.gz'
    ];

    console.log('Parsing files:', files.map(f => path.basename(f)).join(', '));

    const metricsArray = await parsePGWFiles(files);

    console.log(`\nParsed ${metricsArray.length} files successfully.\n`);

    // Generate charts for each category
    const categories = ['health', 'connectivity', 'policy'];

    for (const category of categories) {
      console.log(`\n${category.toUpperCase()} CHART DATA:`);
      console.log('-'.repeat(40));

      const chartData = transformToChartData(metricsArray, category);

      console.log(`Labels: [${chartData.labels.join(', ')}]`);
      console.log(`Datasets (${chartData.datasets.length}):`);

      chartData.datasets.forEach((ds, idx) => {
        console.log(`  ${idx + 1}. ${ds.label}`);
        console.log(`     - Data: [${ds.data.map(v => v?.toFixed(2) || 'null').join(', ')}]`);
        console.log(`     - Color: ${ds.borderColor}`);
        console.log(`     - Y-Axis: ${ds.yAxisID}`);
        if (ds.type) console.log(`     - Type: ${ds.type}`);
      });
    }

  } catch (error) {
    console.error('Demo 2 failed:', error.message);
  }
}

// ============================================================================
// DEMO 3: Alert System Simulation
// ============================================================================

async function demo3_alertSystem() {
  console.log('\n\n==========================================');
  console.log('DEMO 3: Alert System Simulation');
  console.log('==========================================\n');

  try {
    const files = [
      '/tmp/pgw_sne_sample.xml.gz',
      '/tmp/pgw_spo_sample.xml.gz'
    ];

    console.log('Monitoring PGW nodes for alerts...\n');

    for (const filePath of files) {
      const metrics = await parsePGWFile(filePath);
      const overview = getSystemOverview(metrics);

      console.log(`Node: ${overview.node} | Status: ${getStatusEmoji(overview.overallStatus)} ${overview.overallStatus.toUpperCase()}`);
      console.log(`Timestamp: ${overview.timestamp}`);
      console.log(`Metrics:`);
      console.log(`  - CPU: ${overview.metrics.cpu?.toFixed(2)}%`);
      console.log(`  - Memory: ${overview.metrics.memory?.toFixed(2)}%`);
      console.log(`  - Flows: ${overview.metrics.flows?.toFixed(2)}%`);
      console.log(`  - GX Success: ${overview.metrics.gxSuccessRate?.toFixed(2)}%`);
      console.log(`  - Sessions Dropped: ${overview.metrics.sessionsDropped}`);

      if (overview.alerts.length > 0) {
        console.log(`\nALERTS (${overview.alerts.length}):`);
        overview.alerts.forEach(alert => {
          console.log(`  ${getStatusEmoji(alert.severity)} [${alert.severity.toUpperCase()}] ${alert.message}`);
        });
      } else {
        console.log(`\nNo alerts. System healthy.`);
      }

      console.log('\n' + '-'.repeat(60) + '\n');
    }

  } catch (error) {
    console.error('Demo 3 failed:', error.message);
  }
}

// ============================================================================
// DEMO 4: Comparison Analysis (SNE vs SPO)
// ============================================================================

async function demo4_nodeComparison() {
  console.log('\n\n==========================================');
  console.log('DEMO 4: Node Comparison (SNE vs SPO)');
  console.log('==========================================\n');

  try {
    const sneMetrics = await parsePGWFile('/tmp/pgw_sne_sample.xml.gz', 'sne');
    const spoMetrics = await parsePGWFile('/tmp/pgw_spo_sample.xml.gz', 'spo');

    console.log('HEALTH COMPARISON:');
    console.log('------------------');
    console.log(`                    SNE          SPO`);
    console.log(`CPU:               ${formatCompare(sneMetrics.health.cpu, spoMetrics.health.cpu, '%')}`);
    console.log(`Memory:            ${formatCompare(sneMetrics.health.memory, spoMetrics.health.memory, '%')}`);
    console.log(`Flows:             ${formatCompare(sneMetrics.health.flows, spoMetrics.health.flows, '%')}`);
    console.log(`CAM:               ${formatCompare(sneMetrics.health.cam, spoMetrics.health.cam, '%')}`);

    console.log('\n\nCONNECTIVITY COMPARISON:');
    console.log('------------------------');
    console.log(`                    SNE          SPO`);
    console.log(`Avg Jitter:        ${formatCompare(sneMetrics.connectivity.avgJitter, spoMetrics.connectivity.avgJitter, 'ms')}`);
    console.log(`Max Jitter:        ${formatCompare(sneMetrics.connectivity.maxJitter, spoMetrics.connectivity.maxJitter, 'ms')}`);
    console.log(`TX Errors:         ${formatCompare(sneMetrics.connectivity.txErrors, spoMetrics.connectivity.txErrors, '')}`);
    console.log(`Sessions Dropped:  ${formatCompare(sneMetrics.connectivity.sessionsDropped, spoMetrics.connectivity.sessionsDropped, '')}`);

    console.log('\n\nPOLICY/GX COMPARISON:');
    console.log('---------------------');
    console.log(`                    SNE          SPO`);
    console.log(`CCA Requests:      ${formatCompare(sneMetrics.policy.ccaReq, spoMetrics.policy.ccaReq, '')}`);
    console.log(`CCA Success:       ${formatCompare(sneMetrics.policy.ccaSucc, spoMetrics.policy.ccaSucc, '')}`);
    console.log(`Success Rate:      ${formatCompare(sneMetrics.policy.successRate, spoMetrics.policy.successRate, '%')}`);
    console.log(`Failures:          ${formatCompare(sneMetrics.policy.ccaFail, spoMetrics.policy.ccaFail, '')}`);

  } catch (error) {
    console.error('Demo 4 failed:', error.message);
  }
}

// ============================================================================
// DEMO 5: API Response Simulation
// ============================================================================

async function demo5_apiResponse() {
  console.log('\n\n==========================================');
  console.log('DEMO 5: API Response Simulation');
  console.log('==========================================\n');

  try {
    const filePath = '/tmp/pgw_sne_sample.xml.gz';
    const metrics = await parsePGWFile(filePath);
    const overview = getSystemOverview(metrics);

    // Simulate Express.js API response
    const apiResponse = {
      success: true,
      timestamp: new Date().toISOString(),
      node: metrics.node,
      data: {
        overview: {
          status: overview.overallStatus,
          node: overview.node,
          timestamp: overview.timestamp,
          alertCount: overview.alerts.length
        },
        health: {
          cpu: {
            value: metrics.health.cpu,
            unit: '%',
            status: metrics.health.status?.cpu?.status || 'green',
            threshold: HEALTH_THRESHOLDS.cpu
          },
          memory: {
            value: metrics.health.memory,
            unit: '%',
            status: metrics.health.status?.memory?.status || 'green',
            threshold: HEALTH_THRESHOLDS.memory
          },
          flows: {
            value: metrics.health.flows,
            unit: '%',
            status: metrics.health.status?.flows?.status || 'green',
            threshold: HEALTH_THRESHOLDS.flows
          }
        },
        connectivity: {
          jitter: {
            avg: metrics.connectivity.avgJitter,
            max: metrics.connectivity.maxJitter,
            unit: 'ms'
          },
          errors: {
            txErrors: metrics.connectivity.txErrors,
            sessionsDropped: metrics.connectivity.sessionsDropped
          }
        },
        policy: {
          gx: {
            requests: metrics.policy.ccaReq,
            successes: metrics.policy.ccaSucc,
            failures: metrics.policy.ccaFail,
            successRate: metrics.policy.successRate
          }
        },
        alerts: overview.alerts
      }
    };

    console.log('API Endpoint: GET /api/pgw/sne/metrics');
    console.log('Response:\n');
    console.log(JSON.stringify(apiResponse, null, 2));

  } catch (error) {
    console.error('Demo 5 failed:', error.message);
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function getStatusEmoji(status) {
  const emojis = {
    green: '🟢',
    yellow: '🟡',
    red: '🔴',
    neutral: '⚪'
  };
  return emojis[status] || '⚪';
}

function formatCompare(val1, val2, unit) {
  const v1 = val1?.toFixed(2) || 'N/A';
  const v2 = val2?.toFixed(2) || 'N/A';
  return `${String(v1 + unit).padEnd(12)} ${String(v2 + unit)}`;
}

// ============================================================================
// RUN ALL DEMOS
// ============================================================================

async function runAllDemos() {
  console.log('\n');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║    PGW DATA PARSER - COMPREHENSIVE USAGE DEMONSTRATION    ║');
  console.log('╚════════════════════════════════════════════════════════════╝');

  await demo1_singleFileAnalysis();
  await demo2_chartTransformation();
  await demo3_alertSystem();
  await demo4_nodeComparison();
  await demo5_apiResponse();

  console.log('\n\n==========================================');
  console.log('All Demos Completed Successfully!');
  console.log('==========================================\n');
}

// Run demos
if (require.main === module) {
  runAllDemos().catch(error => {
    console.error('Demo execution failed:', error);
    process.exit(1);
  });
}

module.exports = {
  demo1_singleFileAnalysis,
  demo2_chartTransformation,
  demo3_alertSystem,
  demo4_nodeComparison,
  demo5_apiResponse
};