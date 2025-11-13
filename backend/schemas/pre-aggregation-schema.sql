-- SURF Dashboard Pre-Aggregation System Database Schema
-- Optimized for sub-500ms dashboard response times

-- =============================================================================
-- 1. Pre-Aggregated 5-minute buckets table (PRIMARY CACHE TABLE)
-- =============================================================================
CREATE TABLE IF NOT EXISTS `kpi_aggregated_5min` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  
  -- Time and System Identifiers
  `bucket_timestamp` DATETIME NOT NULL COMMENT '5-minute aligned timestamp (00:00, 00:05, 00:10, etc)',
  `system_name` VARCHAR(50) NOT NULL,
  `node_source` ENUM('node-a', 'node-c') NOT NULL,
  `metric_name` VARCHAR(255) NOT NULL,
  
  -- Aggregated Values (covering all dashboard needs)
  `avg_value` DECIMAL(20,4) NOT NULL DEFAULT 0,
  `min_value` DECIMAL(20,4) NOT NULL DEFAULT 0, 
  `max_value` DECIMAL(20,4) NOT NULL DEFAULT 0,
  `sum_value` DECIMAL(20,8) NOT NULL DEFAULT 0,
  `count_points` INT NOT NULL DEFAULT 0,
  `first_value` DECIMAL(20,4) NULL COMMENT 'First value in bucket',
  `last_value` DECIMAL(20,4) NULL COMMENT 'Last value in bucket',
  
  -- Metadata
  `metric_unit` VARCHAR(50) NULL,
  `data_quality_score` TINYINT DEFAULT 100 COMMENT '0-100 quality score based on data completeness',
  `source_records` INT NOT NULL DEFAULT 0 COMMENT 'Number of raw records that created this aggregate',
  
  -- Timestamps
  `aggregated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `bucket_start` DATETIME NOT NULL COMMENT 'Actual start of 5min bucket',
  `bucket_end` DATETIME NOT NULL COMMENT 'Actual end of 5min bucket',
  
  PRIMARY KEY (`id`),
  
  -- CRITICAL INDEXES for dashboard performance
  UNIQUE KEY `idx_unique_bucket` (`bucket_timestamp`, `system_name`, `node_source`, `metric_name`),
  KEY `idx_system_time_range` (`system_name`, `bucket_timestamp` DESC),
  KEY `idx_node_time_range` (`system_name`, `node_source`, `bucket_timestamp` DESC),
  KEY `idx_metric_lookup` (`metric_name`, `bucket_timestamp` DESC),
  KEY `idx_time_desc` (`bucket_timestamp` DESC), -- For latest data queries
  KEY `idx_aggregated_at` (`aggregated_at`), -- For monitoring freshness
  
  -- Partitioning hint (for future optimization)
  PARTITION BY RANGE (TO_DAYS(bucket_timestamp)) (
    PARTITION p_current VALUES LESS THAN (TO_DAYS(NOW() + INTERVAL 1 DAY)),
    PARTITION p_future VALUES LESS THAN MAXVALUE
  )
) ENGINE=InnoDB 
COMMENT='5-minute pre-aggregated KPI data for instant dashboard loading';

-- =============================================================================
-- 2. System Health Snapshot (ULTRA-FAST HEALTH CHECK)
-- =============================================================================
CREATE TABLE IF NOT EXISTS `system_health_snapshot` (
  `id` INT NOT NULL AUTO_INCREMENT,
  
  -- System Identity
  `system_name` VARCHAR(50) NOT NULL,
  `node_source` ENUM('node-a', 'node-c') NOT NULL,
  
  -- Health Status
  `status` ENUM('online', 'offline', 'degraded', 'maintenance') NOT NULL DEFAULT 'offline',
  `redundancy_status` ENUM('redundant', 'single', 'down') NOT NULL DEFAULT 'down',
  `is_primary_node` BOOLEAN DEFAULT FALSE,
  
  -- Data Freshness
  `last_data_timestamp` DATETIME NULL,
  `data_age_minutes` INT NULL COMMENT 'Minutes since last data',
  `freshness_status` ENUM('real-time', 'recent', 'stale', 'offline') DEFAULT 'offline',
  
  -- Performance Metrics
  `total_metrics_count` INT DEFAULT 0,
  `active_metrics_count` INT DEFAULT 0,
  `avg_value_last_hour` DECIMAL(20,4) NULL,
  `data_completeness_percent` DECIMAL(5,2) DEFAULT 0.0,
  
  -- Alert Thresholds
  `alert_level` ENUM('normal', 'warning', 'critical') DEFAULT 'normal',
  `alert_message` VARCHAR(500) NULL,
  
  -- Update Tracking
  `snapshot_timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `next_update_due` TIMESTAMP NULL,
  
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_system_node` (`system_name`, `node_source`),
  KEY `idx_status_lookup` (`status`, `freshness_status`),
  KEY `idx_snapshot_time` (`snapshot_timestamp` DESC)
) ENGINE=InnoDB 
COMMENT='Real-time system health for instant status display';

-- =============================================================================
-- 3. Dashboard Cache Metadata (CACHE MANAGEMENT)
-- =============================================================================
CREATE TABLE IF NOT EXISTS `dashboard_cache_metadata` (
  `id` INT NOT NULL AUTO_INCREMENT,
  
  -- Cache Identity
  `cache_key` VARCHAR(255) NOT NULL,
  `cache_type` ENUM('system_snapshot', 'metrics_24h', 'health_status', 'comparison') NOT NULL,
  `system_name` VARCHAR(50) NULL,
  `parameters_hash` VARCHAR(64) NOT NULL COMMENT 'MD5 of query parameters',
  
  -- Cache Status
  `is_valid` BOOLEAN DEFAULT TRUE,
  `data_size_bytes` INT DEFAULT 0,
  `generation_time_ms` INT DEFAULT 0,
  `hit_count` INT DEFAULT 0,
  `last_hit` TIMESTAMP NULL,
  
  -- Lifecycle
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `expires_at` TIMESTAMP NULL,
  `invalidated_at` TIMESTAMP NULL,
  `invalidation_reason` VARCHAR(255) NULL,
  
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_cache_key` (`cache_key`),
  KEY `idx_system_type` (`system_name`, `cache_type`),
  KEY `idx_expires_at` (`expires_at`),
  KEY `idx_hit_metrics` (`hit_count` DESC, `last_hit` DESC)
) ENGINE=InnoDB
COMMENT='Metadata for dashboard cache management and analytics';

-- =============================================================================
-- 4. Aggregation Control Table (BACKGROUND PROCESSING)
-- =============================================================================
CREATE TABLE IF NOT EXISTS `aggregation_control` (
  `id` INT NOT NULL AUTO_INCREMENT,
  
  -- Processing Control
  `process_name` VARCHAR(100) NOT NULL,
  `system_name` VARCHAR(50) NOT NULL,
  `node_source` ENUM('node-a', 'node-c') NOT NULL,
  
  -- Processing Status
  `status` ENUM('idle', 'running', 'completed', 'failed', 'maintenance') DEFAULT 'idle',
  `last_processed_timestamp` DATETIME NULL COMMENT 'Last successfully processed data timestamp',
  `next_process_timestamp` DATETIME NULL COMMENT 'Next expected processing timestamp',
  
  -- Performance Metrics
  `processing_lag_minutes` INT DEFAULT 0,
  `records_processed_last_run` INT DEFAULT 0,
  `avg_processing_time_ms` INT DEFAULT 0,
  `error_count_today` INT DEFAULT 0,
  
  -- Process Health
  `consecutive_failures` INT DEFAULT 0,
  `last_success_timestamp` TIMESTAMP NULL,
  `last_error_message` VARCHAR(500) NULL,
  `recovery_mode` BOOLEAN DEFAULT FALSE,
  
  -- Update Tracking  
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_process_system_node` (`process_name`, `system_name`, `node_source`),
  KEY `idx_status_lookup` (`status`, `updated_at`),
  KEY `idx_lag_monitoring` (`processing_lag_minutes` DESC, `system_name`)
) ENGINE=InnoDB
COMMENT='Controls and monitors background aggregation processes';

-- =============================================================================
-- INSERT INITIAL CONTROL RECORDS
-- =============================================================================
INSERT INTO `aggregation_control` (`process_name`, `system_name`, `node_source`, `status`) VALUES
('5min_aggregator', 'jscp', 'node-a', 'idle'),
('5min_aggregator', 'jscp', 'node-c', 'idle'),
('5min_aggregator', 'jmg', 'node-a', 'idle'),
('5min_aggregator', 'jmg', 'node-c', 'idle'),
('5min_aggregator', 'ussd', 'node-a', 'idle'),
('5min_aggregator', 'ussd', 'node-c', 'idle'),
('5min_aggregator', 'mpu', 'node-a', 'idle'),
('5min_aggregator', 'mpu', 'node-c', 'idle'),
('health_monitor', 'jscp', 'node-a', 'idle'),
('health_monitor', 'jscp', 'node-c', 'idle'),
('health_monitor', 'jmg', 'node-a', 'idle'),
('health_monitor', 'jmg', 'node-c', 'idle'),
('health_monitor', 'ussd', 'node-a', 'idle'),
('health_monitor', 'ussd', 'node-c', 'idle'),
('health_monitor', 'mpu', 'node-a', 'idle'),
('health_monitor', 'mpu', 'node-c', 'idle')
ON DUPLICATE KEY UPDATE 
  `updated_at` = CURRENT_TIMESTAMP;

-- =============================================================================
-- INDEXES FOR OPTIMAL QUERY PERFORMANCE
-- =============================================================================

-- Composite index for dashboard snapshot queries (MOST CRITICAL)
ALTER TABLE `kpi_aggregated_5min` 
ADD INDEX `idx_dashboard_snapshot` (`system_name`, `node_source`, `bucket_timestamp` DESC, `metric_name`);

-- Index for 24h range queries with node separation
ALTER TABLE `kpi_aggregated_5min` 
ADD INDEX `idx_24h_range` (`bucket_timestamp` DESC, `system_name`, `node_source`);

-- Index for real-time latest value queries
ALTER TABLE `kpi_aggregated_5min` 
ADD INDEX `idx_latest_values` (`bucket_timestamp` DESC, `system_name`, `metric_name`);

-- =============================================================================
-- OPTIMIZATION HINTS
-- =============================================================================

-- Enable query cache for repetitive dashboard queries
-- SET GLOBAL query_cache_size = 1073741824; -- 1GB
-- SET GLOBAL query_cache_type = ON;

-- Optimize InnoDB buffer pool for dashboard workload
-- SET GLOBAL innodb_buffer_pool_size = 2147483648; -- 2GB (adjust based on available RAM)
-- SET GLOBAL innodb_log_file_size = 268435456; -- 256MB

-- =============================================================================
-- MAINTENANCE PROCEDURES
-- =============================================================================

-- Cleanup old aggregated data (keep 90 days)
DELIMITER //
CREATE PROCEDURE CleanupOldAggregatedData()
BEGIN
  DELETE FROM `kpi_aggregated_5min` 
  WHERE `bucket_timestamp` < DATE_SUB(NOW(), INTERVAL 90 DAY);
  
  DELETE FROM `dashboard_cache_metadata` 
  WHERE `expires_at` < NOW() OR `invalidated_at` IS NOT NULL;
  
  -- Reset daily error counts
  UPDATE `aggregation_control` 
  SET `error_count_today` = 0 
  WHERE DATE(`updated_at`) < CURDATE();
END//
DELIMITER ;

-- Health check procedure
DELIMITER //
CREATE PROCEDURE CheckSystemHealth()
BEGIN
  SELECT 
    ac.system_name,
    ac.node_source,
    ac.status,
    ac.processing_lag_minutes,
    ac.consecutive_failures,
    shs.freshness_status,
    shs.data_age_minutes,
    COUNT(ka.id) as aggregated_records_last_hour
  FROM aggregation_control ac
  LEFT JOIN system_health_snapshot shs ON ac.system_name = shs.system_name AND ac.node_source = shs.node_source
  LEFT JOIN kpi_aggregated_5min ka ON ac.system_name = ka.system_name 
    AND ac.node_source = ka.node_source 
    AND ka.bucket_timestamp >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
  WHERE ac.process_name = '5min_aggregator'
  GROUP BY ac.system_name, ac.node_source
  ORDER BY ac.processing_lag_minutes DESC;
END//
DELIMITER ;