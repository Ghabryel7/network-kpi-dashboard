const sqlite3 = require('sqlite3').verbose();
const { promisify } = require('util');
const winston = require('winston');
const path = require('path');
require('dotenv').config();

// Enhanced logging for database operations
const dbLogger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/database.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

// SQLite database configuration
const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'database.sqlite');
let db = null;

// Initialize SQLite database
const initDatabase = async () => {
  return new Promise((resolve, reject) => {
    try {
      dbLogger.info('Initializing SQLite database...', { path: DB_PATH });

      // Create database connection
      db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, async (err) => {
        if (err) {
          dbLogger.error('Failed to create SQLite database', { error: err.message });
          return reject(err);
        }

        dbLogger.info('✅ SQLite database connected successfully', { path: DB_PATH });

        // Enable foreign keys
        db.run('PRAGMA foreign_keys = ON');

        // Create tables if they don't exist
        try {
          await createTables();
          dbLogger.info('✅ Database tables initialized');
          resolve(db);
        } catch (tableError) {
          dbLogger.error('Failed to create tables', { error: tableError.message });
          reject(tableError);
        }
      });

      // Error handler
      db.on('error', (err) => {
        dbLogger.error('SQLite database error', { error: err.message });
      });

    } catch (error) {
      dbLogger.error('Database initialization failed', { error: error.message });
      reject(error);
    }
  });
};

// Create database tables
const createTables = async () => {
  const tables = [
    // Users table with RBAC
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username VARCHAR(100) UNIQUE NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(255),
      role_id INTEGER DEFAULT 4,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login DATETIME,
      FOREIGN KEY (role_id) REFERENCES roles(id)
    )`,

    // Roles table
    `CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name VARCHAR(50) UNIQUE NOT NULL,
      description TEXT,
      level INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    // Permissions table
    `CREATE TABLE IF NOT EXISTS permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name VARCHAR(100) UNIQUE NOT NULL,
      description TEXT,
      resource VARCHAR(50),
      action VARCHAR(50),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,

    // Role permissions junction table
    `CREATE TABLE IF NOT EXISTS role_permissions (
      role_id INTEGER NOT NULL,
      permission_id INTEGER NOT NULL,
      granted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (role_id, permission_id),
      FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
      FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
    )`,

    // KPI metrics table (aggregated 5-minute data)
    `CREATE TABLE IF NOT EXISTS kpi_metrics_aggregated_5min (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp DATETIME NOT NULL,
      system_name VARCHAR(50) NOT NULL,
      node_source VARCHAR(50),
      metric_name VARCHAR(100) NOT NULL,
      metric_value REAL,
      metric_unit VARCHAR(20),
      object_id_name VARCHAR(100),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_timestamp (timestamp),
      INDEX idx_system_node (system_name, node_source),
      INDEX idx_metric_name (metric_name),
      INDEX idx_composite (system_name, node_source, metric_name, timestamp)
    )`,

    // Audit log table
    `CREATE TABLE IF NOT EXISTS rbac_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action VARCHAR(100),
      resource VARCHAR(100),
      details TEXT,
      ip_address VARCHAR(45),
      user_agent TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )`
  ];

  for (const tableSql of tables) {
    await runQuery(tableSql);
  }
};

// Promisified query functions
const runQuery = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    if (!db) {
      return reject(new Error('Database not initialized'));
    }

    db.run(sql, params, function(err) {
      if (err) {
        dbLogger.error('Query execution failed', {
          error: err.message,
          sql: sql.substring(0, 100)
        });
        return reject(err);
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};

const query = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    if (!db) {
      return reject(new Error('Database not initialized'));
    }

    const startTime = Date.now();

    db.all(sql, params, (err, rows) => {
      if (err) {
        dbLogger.error('Query failed', {
          error: err.message,
          sql: sql.substring(0, 100)
        });
        return reject(err);
      }

      const executionTime = Date.now() - startTime;

      // Log slow queries
      if (executionTime > 1000) {
        dbLogger.warn('Slow query detected', {
          sql: sql.substring(0, 100),
          executionTime: `${executionTime}ms`
        });
      }

      resolve(rows);
    });
  });
};

// Get single row
const getOne = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    if (!db) {
      return reject(new Error('Database not initialized'));
    }

    db.get(sql, params, (err, row) => {
      if (err) {
        dbLogger.error('Query failed', { error: err.message });
        return reject(err);
      }
      resolve(row);
    });
  });
};

// Close database connection
const closeConnections = async () => {
  return new Promise((resolve, reject) => {
    if (!db) {
      return resolve();
    }

    db.close((err) => {
      if (err) {
        dbLogger.error('Failed to close database', { error: err.message });
        return reject(err);
      }
      dbLogger.info('✅ Database connection closed');
      resolve();
    });
  });
};

// Transaction support
const beginTransaction = async () => {
  return runQuery('BEGIN TRANSACTION');
};

const commitTransaction = async () => {
  return runQuery('COMMIT');
};

const rollbackTransaction = async () => {
  return runQuery('ROLLBACK');
};

module.exports = {
  initDatabase,
  query,
  runQuery,
  getOne,
  closeConnections,
  beginTransaction,
  commitTransaction,
  rollbackTransaction,
  db: () => db
};
