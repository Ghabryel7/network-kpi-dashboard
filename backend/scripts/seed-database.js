#!/usr/bin/env node

/**
 * Database Seeding Script
 *
 * This script populates the SQLite database with:
 * - RBAC roles and permissions
 * - Sample users (admin, manager, analyst)
 * - Mock KPI metrics data for telecom systems
 */

const path = require('path');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDatabase, query, runQuery, closeConnections } = require('../config/database');

// System configurations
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

/**
 * Seed RBAC roles
 */
async function seedRoles() {
  console.log('\n📋 Seeding roles...');

  const roles = [
    { id: 1, name: 'admin', description: 'Administrator with full access', level: 1 },
    { id: 2, name: 'gerente', description: 'Manager with management access', level: 2 },
    { id: 3, name: 'analista', description: 'Analyst with read/write access', level: 3 },
    { id: 4, name: 'assistente', description: 'Assistant with read-only access', level: 4 }
  ];

  for (const role of roles) {
    try {
      await runQuery(
        `INSERT OR IGNORE INTO roles (id, name, description, level) VALUES (?, ?, ?, ?)`,
        [role.id, role.name, role.description, role.level]
      );
      console.log(`  ✓ Role created: ${role.name}`);
    } catch (error) {
      console.error(`  ✗ Failed to create role ${role.name}:`, error.message);
    }
  }
}

/**
 * Seed permissions
 */
async function seedPermissions() {
  console.log('\n🔑 Seeding permissions...');

  const permissions = [
    { id: 1, name: 'view_dashboard', description: 'View dashboard', resource: 'dashboard', action: 'read' },
    { id: 2, name: 'edit_dashboard', description: 'Edit dashboard', resource: 'dashboard', action: 'write' },
    { id: 3, name: 'view_users', description: 'View users', resource: 'users', action: 'read' },
    { id: 4, name: 'manage_users', description: 'Manage users', resource: 'users', action: 'write' },
    { id: 5, name: 'view_metrics', description: 'View metrics', resource: 'metrics', action: 'read' },
    { id: 6, name: 'export_data', description: 'Export data', resource: 'data', action: 'export' },
    { id: 7, name: 'system_admin', description: 'System administration', resource: 'system', action: 'admin' }
  ];

  for (const perm of permissions) {
    try {
      await runQuery(
        `INSERT OR IGNORE INTO permissions (id, name, description, resource, action) VALUES (?, ?, ?, ?, ?)`,
        [perm.id, perm.name, perm.description, perm.resource, perm.action]
      );
      console.log(`  ✓ Permission created: ${perm.name}`);
    } catch (error) {
      console.error(`  ✗ Failed to create permission ${perm.name}:`, error.message);
    }
  }
}

/**
 * Assign permissions to roles
 */
async function assignRolePermissions() {
  console.log('\n🔗 Assigning permissions to roles...');

  const assignments = [
    // Admin gets all permissions
    ...Array.from({ length: 7 }, (_, i) => ({ role_id: 1, permission_id: i + 1 })),
    // Manager gets most permissions
    { role_id: 2, permission_id: 1 },
    { role_id: 2, permission_id: 3 },
    { role_id: 2, permission_id: 5 },
    { role_id: 2, permission_id: 6 },
    // Analyst gets view and export
    { role_id: 3, permission_id: 1 },
    { role_id: 3, permission_id: 5 },
    { role_id: 3, permission_id: 6 },
    // Assistant gets read-only
    { role_id: 4, permission_id: 1 },
    { role_id: 4, permission_id: 5 }
  ];

  for (const assignment of assignments) {
    try {
      await runQuery(
        `INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)`,
        [assignment.role_id, assignment.permission_id]
      );
    } catch (error) {
      console.error(`  ✗ Failed to assign permission:`, error.message);
    }
  }

  console.log(`  ✓ Assigned ${assignments.length} role-permission relationships`);
}

/**
 * Seed sample users
 */
async function seedUsers() {
  console.log('\n👥 Seeding sample users...');

  const users = [
    {
      username: 'admin',
      email: 'admin@example.com',
      password: 'admin123',
      full_name: 'Administrator',
      role_id: 1
    },
    {
      username: 'manager',
      email: 'manager@example.com',
      password: 'manager123',
      full_name: 'John Manager',
      role_id: 2
    },
    {
      username: 'analyst',
      email: 'analyst@example.com',
      password: 'analyst123',
      full_name: 'Jane Analyst',
      role_id: 3
    },
    {
      username: 'viewer',
      email: 'viewer@example.com',
      password: 'viewer123',
      full_name: 'Bob Viewer',
      role_id: 4
    }
  ];

  for (const user of users) {
    try {
      const hashedPassword = await bcrypt.hash(user.password, 10);

      await runQuery(
        `INSERT OR IGNORE INTO users (username, email, password_hash, full_name, role_id)
         VALUES (?, ?, ?, ?, ?)`,
        [user.username, user.email, hashedPassword, user.full_name, user.role_id]
      );

      console.log(`  ✓ User created: ${user.username} (${user.email}) - password: ${user.password}`);
    } catch (error) {
      console.error(`  ✗ Failed to create user ${user.username}:`, error.message);
    }
  }
}

/**
 * Generate mock KPI metrics
 */
async function seedKPIMetrics() {
  console.log('\n📊 Generating mock KPI metrics...');
  console.log('   This may take a minute...');

  const now = new Date();
  const hoursToGenerate = 168; // Last 7 days
  const dataPointsPerHour = 12; // One per 5 minutes
  let totalInserted = 0;

  for (let hour = 0; hour < hoursToGenerate; hour++) {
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
              // Silently ignore duplicate entries
            }
          }
        }
      }
    }

    // Progress indicator
    if ((hour + 1) % 24 === 0) {
      console.log(`   ✓ Generated ${hour + 1} hours of data (${totalInserted} records)...`);
    }
  }

  console.log(`  ✓ Generated ${totalInserted} metric data points`);
}

/**
 * Generate realistic metric values based on metric type
 */
function generateMetricValue(metric, hoursAgo) {
  const baseValues = {
    'performance': 85 + Math.random() * 10, // 85-95%
    'cpu-usage': 20 + Math.random() * 30, // 20-50%
    'memory-usage': 40 + Math.random() * 30, // 40-70%
    'idp-call': 1000 + Math.random() * 2000, // 1000-3000
    'ccr': 500 + Math.random() * 1500, // 500-2000
    'cca': 450 + Math.random() * 1400, // 450-1850
    'reu-connect': 100 + Math.random() * 200, // 100-300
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

  // Add time-based variation (lower values at night, higher during day)
  const hourOfDay = hoursAgo % 24;
  if (hourOfDay >= 22 || hourOfDay <= 6) {
    value *= 0.7; // 30% lower at night
  }

  // Add random spikes occasionally
  if (Math.random() < 0.05) {
    value *= 1.3; // 30% spike
  }

  return Math.round(value * 100) / 100; // 2 decimal places
}

/**
 * Get metric unit based on metric type
 */
function getMetricUnit(metric) {
  if (metric.includes('usage') || metric.includes('performance')) {
    return '%';
  } else if (metric.includes('throughput')) {
    return 'Mbps';
  } else {
    return 'count';
  }
}

/**
 * Main seeding function
 */
async function seed() {
  console.log('🌱 Starting database seeding...');
  console.log('='.repeat(50));

  try {
    // Initialize database
    await initDatabase();
    console.log('✅ Database connection established');

    // Seed data in order
    await seedRoles();
    await seedPermissions();
    await assignRolePermissions();
    await seedUsers();
    await seedKPIMetrics();

    console.log('\n' + '='.repeat(50));
    console.log('✅ Database seeding completed successfully!');
    console.log('\n📝 Sample user credentials:');
    console.log('   Admin:    admin@example.com / admin123');
    console.log('   Manager:  manager@example.com / manager123');
    console.log('   Analyst:  analyst@example.com / analyst123');
    console.log('   Viewer:   viewer@example.com / viewer123');
    console.log('\n🚀 You can now start the application!');

  } catch (error) {
    console.error('\n❌ Seeding failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await closeConnections();
    console.log('\n👋 Database connection closed');
  }
}

// Run the seeding
seed();
