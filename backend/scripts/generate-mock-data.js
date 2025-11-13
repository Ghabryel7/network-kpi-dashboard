#!/usr/bin/env node

/**
 * Generate Additional Mock Data
 *
 * This script generates additional mock KPI metrics data
 * Useful for testing dashboards with different data volumes
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDatabase, runQuery, closeConnections } = require('../config/database');

const SYSTEMS = ['jscp', 'ussd', 'mpu', 'jmg', 'pgw'];
const NODES = {
  jscp: ['node-a', 'node-c'],
  ussd: ['node-a'],
  mpu: ['node-c'],
  jmg: ['node-a', 'node-c'],
  pgw: ['sne', 'spo']
};

const METRICS = {
  jscp: ['performance', 'cpu-usage', 'memory-usage', 'idp-call', 'ccr', 'cca', 'reu-connect'],
  ussd: ['performance', 'cpu-usage', 'memory-usage', 'sessions', 'timeouts'],
  mpu: ['performance', 'cpu-usage', 'memory-usage', 'transactions', 'errors'],
  jmg: ['performance', 'cpu-usage', 'memory-usage', 'messages', 'queue-size'],
  pgw: ['performance', 'cpu-usage', 'memory-usage', 'data-throughput', 'active-sessions']
};

function generateMetricValue(metric, hoursAgo) {
  const baseValues = {
    'performance': 85 + Math.random() * 10,
    'cpu-usage': 20 + Math.random() * 30,
    'memory-usage': 40 + Math.random() * 30,
    'idp-call': 1000 + Math.random() * 2000,
    'ccr': 500 + Math.random() * 1500,
    'cca': 450 + Math.random() * 1400,
    'reu-connect': 100 + Math.random() * 200,
    'sessions': 500 + Math.random() * 1500,
    'timeouts': Math.random() * 50,
    'transactions': 800 + Math.random() * 1200,
    'errors': Math.random() * 20,
    'messages': 1000 + Math.random() * 3000,
    'queue-size': Math.random() * 100,
    'data-throughput': 1000 + Math.random() * 5000,
    'active-sessions': 200 + Math.random() * 800
  };

  let value = baseValues[metric] || 50 + Math.random() * 50;

  // Time-based variation
  const hourOfDay = hoursAgo % 24;
  if (hourOfDay >= 22 || hourOfDay <= 6) {
    value *= 0.7;
  }

  // Random spikes
  if (Math.random() < 0.05) {
    value *= 1.3;
  }

  return Math.round(value * 100) / 100;
}

function getMetricUnit(metric) {
  if (metric.includes('usage') || metric.includes('performance')) {
    return '%';
  } else if (metric.includes('throughput')) {
    return 'Mbps';
  } else {
    return 'count';
  }
}

async function generateData(hours = 24) {
  console.log(`\n📊 Generating ${hours} hours of mock data...`);

  const now = new Date();
  const dataPointsPerHour = 12;
  let totalInserted = 0;

  for (let hour = 0; hour < hours; hour++) {
    for (let point = 0; point < dataPointsPerHour; point++) {
      const timestamp = new Date(now.getTime() - (hour * 60 * 60 * 1000) - (point * 5 * 60 * 1000));

      for (const system of SYSTEMS) {
        const nodes = NODES[system];
        const metrics = METRICS[system];

        for (const node of nodes) {
          for (const metric of metrics) {
            const value = generateMetricValue(metric, hour);

            try {
              await runQuery(
                `INSERT INTO kpi_metrics_aggregated_5min
                 (timestamp, system_name, node_source, metric_name, metric_value, metric_unit, object_id_name)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                  timestamp.toISOString(),
                  system,
                  node,
                  `${system}.${metric}`,
                  value,
                  getMetricUnit(metric),
                  `${system}.${node}`
                ]
              );

              totalInserted++;
            } catch (error) {
              // Ignore duplicates
            }
          }
        }
      }
    }

    if ((hour + 1) % 24 === 0) {
      console.log(`   ✓ Generated ${hour + 1} hours (${totalInserted} records)...`);
    }
  }

  console.log(`✅ Generated ${totalInserted} new metric data points`);
}

async function main() {
  const hours = parseInt(process.argv[2]) || 24;

  console.log('🌱 Mock Data Generator');
  console.log('='.repeat(50));

  try {
    await initDatabase();
    await generateData(hours);

    console.log('\n' + '='.repeat(50));
    console.log('✅ Data generation complete!');
  } catch (error) {
    console.error('\n❌ Generation failed:', error.message);
    process.exit(1);
  } finally {
    await closeConnections();
  }
}

main();
