/**
 * PGW/SAEGW Data Parser - 3GPP XML (32.435) to Chart.js Transformer
 *
 * Parse XML performance metrics from Nokia PGW nodes (SNE/SPO) and transform
 * into Chart.js compatible formats for the Surf Telecom Dashboard.
 *
 * @module pgwDataParser
 * @author Claude Code
 * @date 2025-09-30
 */

const xml2js = require('xml2js');
const fs = require('fs').promises;
const path = require('path');

// ============================================================================
// CONFIGURATION & CONSTANTS
// ============================================================================

/**
 * Color scheme for Chart.js datasets
 * Following Surf Telecom Dashboard design system
 */
const CHART_COLORS = {
  sne: {
    primary: '#2563eb',    // Blue - Node SNE (São Paulo Northeast)
    light: '#93c5fd',
    dark: '#1e40af'
  },
  spo: {
    primary: '#059669',    // Green - Node SPO (São Paulo)
    light: '#6ee7b7',
    dark: '#047857'
  },
  alert: {
    green: '#10b981',
    yellow: '#f59e0b',
    red: '#ef4444'
  }
};

/**
 * Health status thresholds
 * Based on KPI Guide from CLAUDE.md
 */
const HEALTH_THRESHOLDS = {
  cpu: { yellow: 75, red: 85 },
  memory: { yellow: 80, red: 90 },
  flows: { yellow: 85, red: 85 },  // SDFsFpUtilization
  cam: { yellow: 85, red: 85 },     // v4CamEntriesUtilization
  rtt: { yellow: 500, red: 1000 },  // milliseconds
  jitter: { yellow: 300, red: 500 } // milliseconds
};

/**
 * Metric mapping for KPI extraction
 * Maps XML measType names to our internal metric keys
 */
const METRIC_MAPPINGS = {
  // Health/System metrics (KPISystemCP-ISA and KPISystemCPM)
  health: {
    'VS.avgCpuUtilization': 'cpu',
    'VS.avgMemoryUtilization': 'memory',
    'VS.SDFsFpUtilization': 'flows',
    'VS.v4CamEntriesUtilization': 'cam'
  },

  // Connectivity metrics (KPIGtpuPathTxErrorInd)
  connectivity: {
    'VS.pathTxErrorInd': 'txErrors',
    'VS.SessnsDeletedByRxErrInd': 'sessionsDropped',
    'VS.vmCntrl1FabricPathMaxJitter': 'jitterCtrl1',
    'VS.vmCntrl2FabricPathMaxJitter': 'jitterCtrl2',
    'VS.vmData1FabricPathMaxJitter': 'jitterData1',
    'VS.vmData2FabricPathMaxJitter': 'jitterData2'
  },

  // Policy/Gx metrics (KPIReferencePointGX)
  policy: {
    'VS.RxCcaI': 'ccaI',          // CCA Initial
    'VS.RxCcaU': 'ccaU',          // CCA Update
    'VS.RxCcaT': 'ccaT',          // CCA Terminate
    'VS.CcrIFailures': 'ccrIFail',
    'VS.CcrUFailures': 'ccrUFail',
    'VS.CcrTFailures': 'ccrTFail',
    'VS.RxRar': 'rar',            // Re-Auth Request
    'VS.TxRaaNack': 'rarNack'     // Re-Auth Answer Nack
  }
};

/**
 * measInfo groups to extract from XML
 */
const TARGET_MEAS_INFO = {
  health: ['KPISystemCP-ISA', 'KPISystemCPM'],
  connectivity: ['KPIGtpuPathTxErrorInd', 'KPISystemCP-ISA'],  // Jitter is in CP-ISA
  policy: ['KPIReferencePointGX']
};

// ============================================================================
// CORE PARSING FUNCTIONS
// ============================================================================

/**
 * Main XML Parser - Converts 3GPP XML to structured metric object
 *
 * @param {string} xmlString - Raw XML content (3GPP 32.435 format)
 * @param {string} nodeType - Optional node type override ('sne' or 'spo')
 * @returns {Promise<Object>} Parsed metrics object
 *
 * @example
 * const xmlContent = await fs.readFile('pgw_sample.xml', 'utf-8');
 * const metrics = await parsePGWXML(xmlContent);
 * // Returns: { timestamp, node, health: {...}, connectivity: {...}, policy: {...} }
 */
async function parsePGWXML(xmlString, nodeType = null) {
  try {
    // Parse XML using xml2js
    const parser = new xml2js.Parser({
      explicitArray: false,
      mergeAttrs: true,
      ignoreAttrs: false
    });

    const result = await parser.parseStringPromise(xmlString);
    const measCollec = result.measCollecFile;

    if (!measCollec) {
      throw new Error('Invalid 3GPP XML structure: missing measCollecFile root');
    }

    // Extract metadata
    const fileHeader = measCollec.fileHeader;
    const measData = measCollec.measData;

    // Determine node from localDn or override
    let node = nodeType;
    if (!node && fileHeader?.fileSender?.localDn) {
      const localDn = fileHeader.fileSender.localDn;
      if (localDn.includes('SAEGW01STA') || localDn.includes('SNE')) {
        node = 'sne';
      } else if (localDn.includes('SAEGW01SPO') || localDn.includes('SPO')) {
        node = 'spo';
      }
    }

    // Extract timestamp from fileHeader - mantém hora local BRT
    let timestamp;
    let timestampISO;
    if (fileHeader?.measCollec?.beginTime) {
      // Parse timestamp (formato: 2025-09-30T15:20:00-03:00)
      // Usar hora local do arquivo (BRT), não converter para UTC
      const timestampStr = fileHeader.measCollec.beginTime;

      // Remover timezone para usar hora local: "2025-09-30T15:20:00-03:00" -> "2025-09-30T15:20:00"
      const localTimeStr = timestampStr.split(/[+-]\d{2}:\d{2}$/)[0];

      // Para MySQL: YYYY-MM-DD HH:MM:SS em horário local (BRT)
      timestamp = localTimeStr.replace('T', ' ');

      // Para JavaScript: ISO format com timezone original
      timestampISO = timestampStr;
    } else {
      // Fallback: usar hora atual em BRT
      const now = new Date();
      const brTime = now.toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', 'T');
      timestamp = brTime.replace('T', ' ');
      timestampISO = now.toISOString();
    }

    // Initialize result object
    const parsedData = {
      timestamp,
      timestampISO, // ISO format for JavaScript Date parsing
      node: node || 'unknown',
      health: {},
      connectivity: {},
      policy: {},
      raw: {}  // Store raw values for debugging
    };

    // Extract metrics from each measInfo group
    const measInfoArray = Array.isArray(measData.measInfo)
      ? measData.measInfo
      : [measData.measInfo];

    for (const measInfo of measInfoArray) {
      const measInfoId = measInfo.measInfoId;

      // Health metrics
      if (TARGET_MEAS_INFO.health.includes(measInfoId)) {
        const healthMetrics = extractMetricsFromGroup(measInfo, METRIC_MAPPINGS.health);
        Object.assign(parsedData.health, healthMetrics);
      }

      // Connectivity metrics
      if (TARGET_MEAS_INFO.connectivity.includes(measInfoId)) {
        const connectivityMetrics = extractMetricsFromGroup(measInfo, METRIC_MAPPINGS.connectivity);
        Object.assign(parsedData.connectivity, connectivityMetrics);
      }

      // Policy/Gx metrics
      if (TARGET_MEAS_INFO.policy.includes(measInfoId)) {
        const policyMetrics = extractMetricsFromGroup(measInfo, METRIC_MAPPINGS.policy);
        Object.assign(parsedData.policy, policyMetrics);
      }
    }

    // Calculate derived metrics
    parsedData.policy = calculatePolicyMetrics(parsedData.policy);
    parsedData.connectivity = calculateConnectivityMetrics(parsedData.connectivity);

    // Add health status indicators
    parsedData.health.status = calculateHealthStatuses(parsedData.health);

    return parsedData;

  } catch (error) {
    console.error('[PGW Parser] XML parsing error:', error.message);
    throw new Error(`Failed to parse PGW XML: ${error.message}`);
  }
}

/**
 * Extract metrics from a single measInfo group
 * Handles multiple measValue entries and aggregates according to metric type
 *
 * @param {Object} measInfo - Single measInfo block from XML
 * @param {Object} targetMetrics - Mapping of measType names to internal keys
 * @returns {Object} Extracted and aggregated metrics
 */
function extractMetricsFromGroup(measInfo, targetMetrics) {
  const extractedMetrics = {};

  try {
    // Parse measType array to create position map
    const measTypes = Array.isArray(measInfo.measType)
      ? measInfo.measType
      : [measInfo.measType];

    const typeMap = {}; // { position: metricName }
    measTypes.forEach(mt => {
      const position = mt.p || mt.$.p;
      const typeName = typeof mt === 'string' ? mt : mt._;

      // Check if this measType is in our target list
      if (targetMetrics[typeName]) {
        typeMap[position] = targetMetrics[typeName];
      }
    });

    if (Object.keys(typeMap).length === 0) {
      return extractedMetrics; // No target metrics in this group
    }

    // Extract values from measValue entries
    const measValues = Array.isArray(measInfo.measValue)
      ? measInfo.measValue
      : [measInfo.measValue];

    const valueArrays = {}; // { metricKey: [values...] }

    for (const measValue of measValues) {
      if (measValue.suspect === 'true') {
        continue; // Skip suspect data
      }

      const rValues = Array.isArray(measValue.r) ? measValue.r : [measValue.r];

      rValues.forEach(r => {
        const position = r.p || r.$.p;
        const value = parseFloat(typeof r === 'string' ? r : r._);

        if (typeMap[position] && !isNaN(value)) {
          const metricKey = typeMap[position];
          if (!valueArrays[metricKey]) {
            valueArrays[metricKey] = [];
          }
          valueArrays[metricKey].push(value);
        }
      });
    }

    // Aggregate values based on metric type
    for (const [metricKey, values] of Object.entries(valueArrays)) {
      if (values.length === 0) continue;

      // Determine aggregation method
      if (shouldSum(metricKey)) {
        extractedMetrics[metricKey] = values.reduce((sum, v) => sum + v, 0);
      } else {
        // Average (default for health/performance metrics)
        extractedMetrics[metricKey] = values.reduce((sum, v) => sum + v, 0) / values.length;
      }
    }

  } catch (error) {
    console.error('[PGW Parser] Metric extraction error:', error.message);
  }

  return extractedMetrics;
}

/**
 * Determine if a metric should be summed (vs averaged)
 *
 * @param {string} metricKey - Internal metric key
 * @returns {boolean} True if metric should be summed
 */
function shouldSum(metricKey) {
  const sumMetrics = [
    'sessions', 'txErrors', 'sessionsDropped',
    'ccaI', 'ccaU', 'ccaT', 'ccrIFail', 'ccrUFail', 'ccrTFail',
    'rar', 'rarNack'
  ];
  return sumMetrics.includes(metricKey);
}

/**
 * Calculate derived policy metrics (success rates, totals)
 *
 * @param {Object} policyMetrics - Raw policy metrics from extraction
 * @returns {Object} Enhanced policy metrics with calculated values
 */
function calculatePolicyMetrics(policyMetrics) {
  const enhanced = { ...policyMetrics };

  // Calculate total CCA requests and successes
  const ccaSucc = (enhanced.ccaI || 0) + (enhanced.ccaU || 0) + (enhanced.ccaT || 0);
  const ccaFail = (enhanced.ccrIFail || 0) + (enhanced.ccrUFail || 0) + (enhanced.ccrTFail || 0);
  const ccaReq = ccaSucc + ccaFail;

  enhanced.ccaSucc = ccaSucc;
  enhanced.ccaReq = ccaReq;
  enhanced.ccaFail = ccaFail;

  // Calculate success rate
  if (ccaReq > 0) {
    enhanced.successRate = (ccaSucc / ccaReq) * 100;
  } else {
    enhanced.successRate = 100; // No requests = 100% success
  }

  // Calculate RAR failure count
  enhanced.rarFail = enhanced.rarNack || 0;

  return enhanced;
}

/**
 * Calculate derived connectivity metrics (average jitter, etc.)
 *
 * @param {Object} connectivityMetrics - Raw connectivity metrics
 * @returns {Object} Enhanced connectivity metrics with calculated values
 */
function calculateConnectivityMetrics(connectivityMetrics) {
  const enhanced = { ...connectivityMetrics };

  // Calculate average jitter across all fabric paths
  const jitterValues = [
    enhanced.jitterCtrl1,
    enhanced.jitterCtrl2,
    enhanced.jitterData1,
    enhanced.jitterData2
  ].filter(v => v !== undefined && v !== null && !isNaN(v));

  if (jitterValues.length > 0) {
    enhanced.avgJitter = jitterValues.reduce((sum, v) => sum + v, 0) / jitterValues.length;
    enhanced.maxJitter = Math.max(...jitterValues);
  } else {
    enhanced.avgJitter = 0;
    enhanced.maxJitter = 0;
  }

  return enhanced;
}

/**
 * Calculate health status for each metric
 *
 * @param {Object} healthMetrics - Raw health metrics
 * @returns {Object} Status indicators for each metric
 */
function calculateHealthStatuses(healthMetrics) {
  const statuses = {};

  for (const [metric, value] of Object.entries(healthMetrics)) {
    if (metric === 'status' || value === undefined) continue;

    const status = calculateHealthStatus(metric, value);
    statuses[metric] = status;
  }

  return statuses;
}

/**
 * Calculate health status for a single metric
 *
 * @param {string} metricName - Metric key (cpu, memory, flows, cam)
 * @param {number} value - Metric value
 * @returns {Object} Status object with status, value, and threshold
 *
 * @example
 * calculateHealthStatus('cpu', 82)
 * // Returns: { status: 'yellow', value: 82, threshold: { yellow: 75, red: 85 } }
 */
function calculateHealthStatus(metricName, value) {
  const threshold = HEALTH_THRESHOLDS[metricName];

  if (!threshold) {
    return { status: 'neutral', value };
  }

  let status = 'green';
  if (value >= threshold.red) {
    status = 'red';
  } else if (value >= threshold.yellow) {
    status = 'yellow';
  }

  return { status, value, threshold };
}

// ============================================================================
// CHART.JS TRANSFORMATION FUNCTIONS
// ============================================================================

/**
 * Transform parsed data array into Chart.js configuration
 *
 * @param {Array<Object>} parsedDataArray - Array of parsed metric objects (multiple timestamps)
 * @param {string} metricCategory - Category to visualize: 'health', 'connectivity', 'policy'
 * @param {Object} options - Chart options (chartType, timeFormat, etc.)
 * @returns {Object} Chart.js config with labels and datasets
 *
 * @example
 * const chartData = transformToChartData(metricsArray, 'health', { chartType: 'line' });
 * // Returns: { labels: ['12:00', '12:10', ...], datasets: [...] }
 */
function transformToChartData(parsedDataArray, metricCategory, options = {}) {
  const { chartType = 'line', timeFormat = 'HH:mm' } = options;

  if (!parsedDataArray || parsedDataArray.length === 0) {
    return { labels: [], datasets: [] };
  }

  // Group data by node (SNE and SPO)
  const nodeData = {
    sne: parsedDataArray.filter(d => d.node === 'sne'),
    spo: parsedDataArray.filter(d => d.node === 'spo')
  };

  // Extract labels from timestamps
  const allTimestamps = [...new Set(parsedDataArray.map(d => d.timestamp))].sort();
  const labels = allTimestamps.map(ts => formatTimestamp(ts, timeFormat));

  // Generate datasets based on category
  let datasets = [];

  switch (metricCategory) {
    case 'health':
      datasets = generateHealthDatasets(nodeData, allTimestamps);
      break;
    case 'connectivity':
      datasets = generateConnectivityDatasets(nodeData, allTimestamps);
      break;
    case 'policy':
      datasets = generatePolicyDatasets(nodeData, allTimestamps);
      break;
    default:
      throw new Error(`Unknown metric category: ${metricCategory}`);
  }

  return { labels, datasets };
}

/**
 * Generate Chart.js datasets for health metrics
 */
function generateHealthDatasets(nodeData, timestamps) {
  const datasets = [];

  // CPU Utilization
  datasets.push(
    createDataset('CPU SNE', nodeData.sne, timestamps, 'health.cpu', {
      borderColor: CHART_COLORS.sne.primary,
      backgroundColor: CHART_COLORS.sne.light + '20',
      yAxisID: 'y-percent'
    }),
    createDataset('CPU SPO', nodeData.spo, timestamps, 'health.cpu', {
      borderColor: CHART_COLORS.spo.primary,
      backgroundColor: CHART_COLORS.spo.light + '20',
      yAxisID: 'y-percent'
    })
  );

  // Memory Utilization
  datasets.push(
    createDataset('Memory SNE', nodeData.sne, timestamps, 'health.memory', {
      borderColor: CHART_COLORS.sne.dark,
      backgroundColor: CHART_COLORS.sne.light + '20',
      borderDash: [5, 5],
      yAxisID: 'y-percent'
    }),
    createDataset('Memory SPO', nodeData.spo, timestamps, 'health.memory', {
      borderColor: CHART_COLORS.spo.dark,
      backgroundColor: CHART_COLORS.spo.light + '20',
      borderDash: [5, 5],
      yAxisID: 'y-percent'
    })
  );

  return datasets;
}

/**
 * Generate Chart.js datasets for connectivity metrics
 */
function generateConnectivityDatasets(nodeData, timestamps) {
  const datasets = [];

  // Average Jitter (primary metric)
  datasets.push(
    createDataset('Avg Jitter SNE', nodeData.sne, timestamps, 'connectivity.avgJitter', {
      borderColor: CHART_COLORS.sne.primary,
      backgroundColor: CHART_COLORS.sne.primary + '20',
      yAxisID: 'y-latency',
      fill: true
    }),
    createDataset('Avg Jitter SPO', nodeData.spo, timestamps, 'connectivity.avgJitter', {
      borderColor: CHART_COLORS.spo.primary,
      backgroundColor: CHART_COLORS.spo.primary + '20',
      yAxisID: 'y-latency',
      fill: true
    })
  );

  // TX Errors
  datasets.push(
    createDataset('TX Errors SNE', nodeData.sne, timestamps, 'connectivity.txErrors', {
      borderColor: CHART_COLORS.sne.dark,
      backgroundColor: CHART_COLORS.sne.dark + '40',
      yAxisID: 'y-count',
      type: 'bar'
    }),
    createDataset('TX Errors SPO', nodeData.spo, timestamps, 'connectivity.txErrors', {
      borderColor: CHART_COLORS.spo.dark,
      backgroundColor: CHART_COLORS.spo.dark + '40',
      yAxisID: 'y-count',
      type: 'bar'
    })
  );

  // Sessions Dropped
  datasets.push(
    createDataset('Sessions Dropped SNE', nodeData.sne, timestamps, 'connectivity.sessionsDropped', {
      borderColor: CHART_COLORS.alert.red,
      backgroundColor: CHART_COLORS.alert.red + '40',
      yAxisID: 'y-count',
      type: 'bar'
    }),
    createDataset('Sessions Dropped SPO', nodeData.spo, timestamps, 'connectivity.sessionsDropped', {
      borderColor: CHART_COLORS.alert.yellow,
      backgroundColor: CHART_COLORS.alert.yellow + '40',
      yAxisID: 'y-count',
      type: 'bar'
    })
  );

  return datasets;
}

/**
 * Generate Chart.js datasets for policy/Gx metrics
 */
function generatePolicyDatasets(nodeData, timestamps) {
  const datasets = [];

  // Success Rate (%)
  datasets.push(
    createDataset('Success Rate SNE', nodeData.sne, timestamps, 'policy.successRate', {
      borderColor: CHART_COLORS.sne.primary,
      backgroundColor: CHART_COLORS.sne.primary + '20',
      yAxisID: 'y-percent',
      fill: true
    }),
    createDataset('Success Rate SPO', nodeData.spo, timestamps, 'policy.successRate', {
      borderColor: CHART_COLORS.spo.primary,
      backgroundColor: CHART_COLORS.spo.primary + '20',
      yAxisID: 'y-percent',
      fill: true
    })
  );

  // CCA Requests (total volume)
  datasets.push(
    createDataset('CCA Requests SNE', nodeData.sne, timestamps, 'policy.ccaReq', {
      borderColor: CHART_COLORS.sne.dark,
      backgroundColor: CHART_COLORS.sne.dark + '20',
      yAxisID: 'y-count',
      type: 'bar'
    }),
    createDataset('CCA Requests SPO', nodeData.spo, timestamps, 'policy.ccaReq', {
      borderColor: CHART_COLORS.spo.dark,
      backgroundColor: CHART_COLORS.spo.dark + '20',
      yAxisID: 'y-count',
      type: 'bar'
    })
  );

  return datasets;
}

/**
 * Create a single Chart.js dataset
 *
 * @param {string} label - Dataset label
 * @param {Array} nodeDataArray - Data points for specific node
 * @param {Array} timestamps - All timestamps (for alignment)
 * @param {string} metricPath - Dot-notation path to metric (e.g., 'health.cpu')
 * @param {Object} styleOptions - Chart.js style options
 * @returns {Object} Chart.js dataset object
 */
function createDataset(label, nodeDataArray, timestamps, metricPath, styleOptions = {}) {
  // Create timestamp-indexed map
  const dataMap = {};
  nodeDataArray.forEach(d => {
    const value = getNestedValue(d, metricPath);
    if (value !== undefined && value !== null) {
      dataMap[d.timestamp] = value;
    }
  });

  // Align data with timestamps (fill nulls for missing data)
  const data = timestamps.map(ts => dataMap[ts] !== undefined ? dataMap[ts] : null);

  return {
    label,
    data,
    tension: 0.3,
    pointRadius: 3,
    pointHoverRadius: 5,
    borderWidth: 2,
    ...styleOptions
  };
}

/**
 * Get nested object value using dot notation
 */
function getNestedValue(obj, path) {
  return path.split('.').reduce((current, key) => current?.[key], obj);
}

/**
 * Format ISO timestamp to display format
 */
function formatTimestamp(isoString, format = 'HH:mm') {
  const date = new Date(isoString);

  if (format === 'HH:mm') {
    return date.toTimeString().substring(0, 5);
  } else if (format === 'HH:mm:ss') {
    return date.toTimeString().substring(0, 8);
  } else if (format === 'DD/MM HH:mm') {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const time = date.toTimeString().substring(0, 5);
    return `${day}/${month} ${time}`;
  }

  return isoString;
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Parse PGW XML file from filesystem
 *
 * @param {string} filePath - Absolute path to XML file
 * @param {string} nodeType - Optional node type override
 * @returns {Promise<Object>} Parsed metrics
 */
async function parsePGWFile(filePath, nodeType = null) {
  try {
    const xmlContent = await fs.readFile(filePath, 'utf-8');
    return await parsePGWXML(xmlContent, nodeType);
  } catch (error) {
    console.error(`[PGW Parser] File read error: ${filePath}`, error.message);
    throw error;
  }
}

/**
 * Parse multiple PGW XML files (batch processing)
 *
 * @param {Array<string>} filePaths - Array of file paths
 * @returns {Promise<Array<Object>>} Array of parsed metrics
 */
async function parsePGWFiles(filePaths) {
  const results = [];

  for (const filePath of filePaths) {
    try {
      const parsed = await parsePGWFile(filePath);
      results.push(parsed);
    } catch (error) {
      console.error(`[PGW Parser] Failed to parse ${filePath}:`, error.message);
      // Continue with other files
    }
  }

  return results;
}

/**
 * Get system overview from parsed data
 * Useful for dashboard summary cards
 *
 * @param {Object} parsedData - Single parsed metric object
 * @returns {Object} System overview with status indicators
 */
function getSystemOverview(parsedData) {
  return {
    node: parsedData.node.toUpperCase(),
    timestamp: parsedData.timestamp,
    overallStatus: calculateOverallStatus(parsedData),
    metrics: {
      cpu: parsedData.health.cpu,
      memory: parsedData.health.memory,
      flows: parsedData.health.flows,
      gxSuccessRate: parsedData.policy.successRate,
      sessionsDropped: parsedData.connectivity.sessionsDropped
    },
    alerts: generateAlerts(parsedData)
  };
}

/**
 * Calculate overall system status (green/yellow/red)
 */
function calculateOverallStatus(parsedData) {
  const statuses = parsedData.health.status || {};

  // Check if any metric is red
  if (Object.values(statuses).some(s => s.status === 'red')) {
    return 'red';
  }

  // Check if any metric is yellow
  if (Object.values(statuses).some(s => s.status === 'yellow')) {
    return 'yellow';
  }

  return 'green';
}

/**
 * Generate alerts from parsed data
 */
function generateAlerts(parsedData) {
  const alerts = [];
  const statuses = parsedData.health.status || {};

  for (const [metric, statusObj] of Object.entries(statuses)) {
    if (statusObj.status === 'red' || statusObj.status === 'yellow') {
      alerts.push({
        severity: statusObj.status,
        metric,
        value: statusObj.value,
        threshold: statusObj.threshold,
        message: `${metric.toUpperCase()} at ${statusObj.value.toFixed(2)}% (threshold: ${statusObj.threshold[statusObj.status]}%)`
      });
    }
  }

  return alerts;
}

// ============================================================================
// TEST FUNCTION
// ============================================================================

/**
 * Test parser with sample files
 * Run with: node backend/services/pgwDataParser.js
 */
async function testParser() {
  console.log('\n========================================');
  console.log('PGW XML Parser - Test Suite');
  console.log('========================================\n');

  const sampleFiles = [
    '/tmp/pgw_sne_sample.xml.gz',
    '/tmp/pgw_spo_sample.xml.gz'
  ];

  try {
    // Test 1: Parse individual files
    console.log('Test 1: Parsing Individual Files');
    console.log('----------------------------------');

    for (const filePath of sampleFiles) {
      console.log(`\nParsing: ${path.basename(filePath)}`);
      const parsed = await parsePGWFile(filePath);

      console.log(`  Node: ${parsed.node.toUpperCase()}`);
      console.log(`  Timestamp: ${parsed.timestamp}`);
      console.log(`  Health Metrics:`, {
        cpu: parsed.health.cpu?.toFixed(2),
        memory: parsed.health.memory?.toFixed(2),
        flows: parsed.health.flows?.toFixed(2),
        cam: parsed.health.cam?.toFixed(2)
      });
      console.log(`  Policy Metrics:`, {
        ccaReq: parsed.policy.ccaReq,
        ccaSucc: parsed.policy.ccaSucc,
        successRate: parsed.policy.successRate?.toFixed(2) + '%'
      });
      console.log(`  Connectivity:`, {
        txErrors: parsed.connectivity.txErrors,
        sessionsDropped: parsed.connectivity.sessionsDropped,
        avgJitter: parsed.connectivity.avgJitter?.toFixed(2) + 'ms',
        maxJitter: parsed.connectivity.maxJitter?.toFixed(2) + 'ms'
      });

      // System overview
      const overview = getSystemOverview(parsed);
      console.log(`  Overall Status: ${overview.overallStatus.toUpperCase()}`);
      if (overview.alerts.length > 0) {
        console.log(`  Alerts:`);
        overview.alerts.forEach(alert => {
          console.log(`    - [${alert.severity.toUpperCase()}] ${alert.message}`);
        });
      }
    }

    // Test 2: Batch parsing
    console.log('\n\nTest 2: Batch Parsing');
    console.log('----------------------');
    const batchResults = await parsePGWFiles(sampleFiles);
    console.log(`Successfully parsed ${batchResults.length} files`);

    // Test 3: Chart.js transformation
    console.log('\n\nTest 3: Chart.js Transformation');
    console.log('--------------------------------');

    const healthChart = transformToChartData(batchResults, 'health');
    console.log(`Health Chart:`);
    console.log(`  Labels: ${healthChart.labels.length} timestamps`);
    console.log(`  Datasets: ${healthChart.datasets.length} series`);
    console.log(`  Dataset names:`, healthChart.datasets.map(d => d.label));

    const policyChart = transformToChartData(batchResults, 'policy');
    console.log(`\nPolicy Chart:`);
    console.log(`  Labels: ${policyChart.labels.length} timestamps`);
    console.log(`  Datasets: ${policyChart.datasets.length} series`);
    console.log(`  Dataset names:`, policyChart.datasets.map(d => d.label));

    // Test 4: Sample chart data output
    console.log('\n\nTest 4: Sample Chart Data Output');
    console.log('----------------------------------');
    console.log('Health Chart Sample (first 3 data points):');
    healthChart.datasets.slice(0, 2).forEach(ds => {
      console.log(`  ${ds.label}: [${ds.data.slice(0, 3).map(v => v?.toFixed(2)).join(', ')}...]`);
    });

    console.log('\n========================================');
    console.log('All Tests Completed Successfully! ✓');
    console.log('========================================\n');

  } catch (error) {
    console.error('\n[ERROR] Test failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

module.exports = {
  // Core functions
  parsePGWXML,
  parsePGWFile,
  parsePGWFiles,

  // Transformation functions
  transformToChartData,
  extractMetricsFromGroup,

  // Utility functions
  calculateHealthStatus,
  getSystemOverview,

  // Constants
  CHART_COLORS,
  HEALTH_THRESHOLDS,
  METRIC_MAPPINGS
};

// ============================================================================
// USAGE EXAMPLES
// ============================================================================

/**
 * Example 1: Parse single XML file and display metrics
 *
 * const { parsePGWFile } = require('./services/pgwDataParser');
 *
 * const metrics = await parsePGWFile('/path/to/pgw_sample.xml');
 * console.log('CPU Usage:', metrics.health.cpu + '%');
 * console.log('GX Success Rate:', metrics.policy.successRate.toFixed(2) + '%');
 */

/**
 * Example 2: Create Chart.js visualization from multiple files
 *
 * const { parsePGWFiles, transformToChartData } = require('./services/pgwDataParser');
 *
 * // Parse multiple XML files (time series)
 * const files = [
 *   '/data/pgw_sne_2025-09-25_12-00.xml',
 *   '/data/pgw_sne_2025-09-25_12-10.xml',
 *   '/data/pgw_sne_2025-09-25_12-20.xml'
 * ];
 *
 * const metricsArray = await parsePGWFiles(files);
 *
 * // Transform to Chart.js format
 * const healthChart = transformToChartData(metricsArray, 'health');
 *
 * // Use in Chart.js (React)
 * <Line data={healthChart} options={{ ... }} />
 */

/**
 * Example 3: Real-time dashboard with system overview
 *
 * const { parsePGWFile, getSystemOverview } = require('./services/pgwDataParser');
 *
 * // Parse latest XML file
 * const latestMetrics = await parsePGWFile('/data/latest.xml');
 *
 * // Get dashboard summary
 * const overview = getSystemOverview(latestMetrics);
 *
 * // Display alerts
 * if (overview.alerts.length > 0) {
 *   overview.alerts.forEach(alert => {
 *     console.log(`[${alert.severity}] ${alert.message}`);
 *   });
 * }
 */

/**
 * Example 4: API endpoint integration
 *
 * // Express.js route
 * app.get('/api/pgw/:node/metrics', async (req, res) => {
 *   try {
 *     const { node } = req.params;
 *     const filePath = `/data/pgw_${node}_latest.xml`;
 *
 *     const metrics = await parsePGWFile(filePath, node);
 *     const overview = getSystemOverview(metrics);
 *
 *     res.json({
 *       success: true,
 *       node: metrics.node,
 *       timestamp: metrics.timestamp,
 *       overview,
 *       metrics: {
 *         health: metrics.health,
 *         connectivity: metrics.connectivity,
 *         policy: metrics.policy
 *       }
 *     });
 *   } catch (error) {
 *     res.status(500).json({ success: false, error: error.message });
 *   }
 * });
 */

/**
 * Example 5: Compare SNE vs SPO nodes
 *
 * const { parsePGWFiles, transformToChartData } = require('./services/pgwDataParser');
 *
 * // Parse files from both nodes
 * const sne = await parsePGWFile('/data/pgw_sne_latest.xml', 'sne');
 * const spo = await parsePGWFile('/data/pgw_spo_latest.xml', 'spo');
 *
 * // Create comparison chart
 * const comparisonChart = transformToChartData([sne, spo], 'policy');
 *
 * // Result: Chart with SNE and SPO datasets side-by-side
 */

// Run tests if executed directly
if (require.main === module) {
  testParser();
}