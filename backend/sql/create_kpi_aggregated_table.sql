-- =====================================================
-- KPI Metrics Aggregated Table - Dashboard v3.0
-- =====================================================
-- 
-- Esta tabela armazena dados agregados em intervalos de 5 minutos
-- para otimização de performance das consultas do dashboard.
-- 
-- Design principles:
-- 1. Buckets de 5 minutos para reduzir volume de dados
-- 2. Índices otimizados para consultas por sistema e período
-- 3. Estatísticas completas (avg, min, max, count) para análise
-- 4. Particionamento por data para performance
-- 5. Compressão para economia de espaço
-- =====================================================

USE surf_telecom;

-- Drop tables if they exist (for development)
DROP TABLE IF EXISTS kpi_metrics_aggregated_5min;
DROP TABLE IF EXISTS kpi_aggregated_5min;

-- Create main aggregated table
CREATE TABLE kpi_metrics_aggregated_5min (
    id BIGINT NOT NULL AUTO_INCREMENT,
    
    -- Time bucket (5-minute intervals)
    timestamp_bucket DATETIME NOT NULL COMMENT 'Timestamp rounded to 5-minute intervals',
    
    -- System identification
    system_name VARCHAR(50) NOT NULL COMMENT 'System name (jscp, ussd, mpu, jmg)',
    node_source ENUM('node-a', 'node-c') NOT NULL COMMENT 'Node source for redundancy',
    
    -- Metric identification
    metric_name VARCHAR(255) NOT NULL COMMENT 'Name of the metric',
    metric_unit VARCHAR(50) NULL COMMENT 'Unit of measurement',
    
    -- Aggregated statistics
    avg_value DECIMAL(20,6) NOT NULL COMMENT 'Average value in the 5-minute bucket',
    min_value DECIMAL(20,6) NOT NULL COMMENT 'Minimum value in the 5-minute bucket',
    max_value DECIMAL(20,6) NOT NULL COMMENT 'Maximum value in the 5-minute bucket',
    sum_value DECIMAL(20,6) NOT NULL COMMENT 'Sum of all values in the bucket',
    count_records INT NOT NULL COMMENT 'Number of records aggregated',
    
    -- First and last values for trend analysis
    first_value DECIMAL(20,6) NULL COMMENT 'First value in the time bucket',
    last_value DECIMAL(20,6) NULL COMMENT 'Last value in the time bucket',
    
    -- Statistical metrics
    stddev_value DECIMAL(20,6) NULL COMMENT 'Standard deviation of values',
    
    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'When this aggregate was created',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Last update timestamp',
    
    -- Primary key
    PRIMARY KEY (id),
    
    -- Unique constraint to prevent duplicates
    UNIQUE KEY unique_aggregate (timestamp_bucket, system_name, node_source, metric_name),
    
    -- Performance indexes
    INDEX idx_system_time (system_name, timestamp_bucket),
    INDEX idx_system_node_time (system_name, node_source, timestamp_bucket),
    INDEX idx_time_system (timestamp_bucket, system_name),
    INDEX idx_metric_time (metric_name, timestamp_bucket),
    INDEX idx_node_time (node_source, timestamp_bucket),
    
    -- Composite indexes for dashboard queries
    INDEX idx_dashboard_main (system_name, node_source, timestamp_bucket, metric_name),
    INDEX idx_dashboard_time_range (timestamp_bucket, system_name, node_source),
    
    -- Coverage index for statistics queries
    INDEX idx_statistics (system_name, metric_name, timestamp_bucket, avg_value, count_records)
    
) ENGINE=InnoDB 
  DEFAULT CHARSET=utf8mb4 
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Aggregated KPI metrics in 5-minute buckets for dashboard performance'
  ROW_FORMAT=COMPRESSED
  KEY_BLOCK_SIZE=8;

-- =====================================================
-- Table Partitioning for Performance
-- =====================================================

-- Partition by month for better performance and maintenance
ALTER TABLE kpi_metrics_aggregated_5min 
PARTITION BY RANGE (YEAR(timestamp_bucket) * 100 + MONTH(timestamp_bucket)) (
    PARTITION p202501 VALUES LESS THAN (202502),
    PARTITION p202502 VALUES LESS THAN (202503),
    PARTITION p202503 VALUES LESS THAN (202504),
    PARTITION p202504 VALUES LESS THAN (202505),
    PARTITION p202505 VALUES LESS THAN (202506),
    PARTITION p202506 VALUES LESS THAN (202507),
    PARTITION p202507 VALUES LESS THAN (202508),
    PARTITION p202508 VALUES LESS THAN (202509),
    PARTITION p202509 VALUES LESS THAN (202510),
    PARTITION p202510 VALUES LESS THAN (202511),
    PARTITION p202511 VALUES LESS THAN (202512),
    PARTITION p202512 VALUES LESS THAN (202601),
    PARTITION p_future VALUES LESS THAN MAXVALUE
);

-- =====================================================
-- Helper View for Easy Querying
-- =====================================================

CREATE OR REPLACE VIEW kpi_aggregated_dashboard AS
SELECT 
    timestamp_bucket,
    system_name,
    node_source,
    metric_name,
    metric_unit,
    avg_value,
    min_value,
    max_value,
    count_records,
    
    -- Calculated fields for dashboard
    (max_value - min_value) AS value_range,
    (stddev_value / avg_value * 100) AS coefficient_variation_pct,
    
    -- Time calculations
    DATE(timestamp_bucket) AS date_only,
    TIME(timestamp_bucket) AS time_only,
    HOUR(timestamp_bucket) AS hour_bucket,
    
    -- Node status indicators
    CASE 
        WHEN node_source = 'node-a' THEN 'Primary'
        WHEN node_source = 'node-c' THEN 'Secondary'
        ELSE 'Unknown'
    END AS node_status,
    
    created_at,
    updated_at
    
FROM kpi_metrics_aggregated_5min
ORDER BY timestamp_bucket DESC, system_name, node_source;

-- =====================================================
-- Stored Procedure for Aggregation
-- =====================================================

DELIMITER //

CREATE PROCEDURE GenerateKPIAggregates(
    IN start_date DATETIME,
    IN end_date DATETIME,
    IN target_system VARCHAR(50)
)
BEGIN
    DECLARE done INT DEFAULT FALSE;
    DECLARE v_system VARCHAR(50);
    DECLARE v_node VARCHAR(10);
    DECLARE systems_cursor CURSOR FOR 
        SELECT DISTINCT system_name, node_source 
        FROM kpi_metrics 
        WHERE (target_system IS NULL OR system_name = target_system)
        AND metric_timestamp BETWEEN start_date AND end_date;
    
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
    
    -- Start transaction
    START TRANSACTION;
    
    OPEN systems_cursor;
    
    read_loop: LOOP
        FETCH systems_cursor INTO v_system, v_node;
        IF done THEN
            LEAVE read_loop;
        END IF;
        
        -- Generate aggregates for this system/node combination
        INSERT INTO kpi_metrics_aggregated_5min (
            timestamp_bucket,
            system_name,
            node_source,
            metric_name,
            metric_unit,
            avg_value,
            min_value,
            max_value,
            sum_value,
            count_records,
            first_value,
            last_value,
            stddev_value
        )
        SELECT 
            -- Round to 5-minute buckets
            FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 300) * 300) AS timestamp_bucket,
            system_name,
            node_source,
            metric_name,
            MAX(metric_unit) AS metric_unit, -- Use MAX to get non-null value
            AVG(metric_value) AS avg_value,
            MIN(metric_value) AS min_value,
            MAX(metric_value) AS max_value,
            SUM(metric_value) AS sum_value,
            COUNT(*) AS count_records,
            
            -- First and last values (using subqueries for accuracy)
            (SELECT metric_value FROM kpi_metrics k1 
             WHERE k1.system_name = v_system 
             AND k1.node_source = v_node
             AND k1.metric_name = kpi_metrics.metric_name
             AND FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(k1.metric_timestamp) / 300) * 300) = FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 300) * 300)
             ORDER BY k1.metric_timestamp ASC LIMIT 1) AS first_value,
             
            (SELECT metric_value FROM kpi_metrics k2
             WHERE k2.system_name = v_system 
             AND k2.node_source = v_node
             AND k2.metric_name = kpi_metrics.metric_name
             AND FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(k2.metric_timestamp) / 300) * 300) = FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 300) * 300)
             ORDER BY k2.metric_timestamp DESC LIMIT 1) AS last_value,
             
            STDDEV(metric_value) AS stddev_value
            
        FROM kpi_metrics
        WHERE system_name = v_system
          AND node_source = v_node
          AND metric_timestamp BETWEEN start_date AND end_date
        GROUP BY 
            FROM_UNIXTIME(FLOOR(UNIX_TIMESTAMP(metric_timestamp) / 300) * 300),
            system_name,
            node_source,
            metric_name
        ON DUPLICATE KEY UPDATE
            avg_value = VALUES(avg_value),
            min_value = VALUES(min_value),
            max_value = VALUES(max_value),
            sum_value = VALUES(sum_value),
            count_records = VALUES(count_records),
            first_value = VALUES(first_value),
            last_value = VALUES(last_value),
            stddev_value = VALUES(stddev_value),
            updated_at = CURRENT_TIMESTAMP;
        
    END LOOP;
    
    CLOSE systems_cursor;
    
    -- Commit transaction
    COMMIT;
    
    -- Return summary
    SELECT 
        COUNT(*) as records_created,
        MIN(timestamp_bucket) as earliest_bucket,
        MAX(timestamp_bucket) as latest_bucket,
        COUNT(DISTINCT system_name) as systems_processed,
        COUNT(DISTINCT CONCAT(system_name, '-', node_source)) as system_nodes_processed
    FROM kpi_metrics_aggregated_5min
    WHERE timestamp_bucket BETWEEN start_date AND end_date;
    
END //

DELIMITER ;

-- =====================================================
-- Performance Monitoring Views
-- =====================================================

-- View for monitoring aggregation coverage
CREATE OR REPLACE VIEW kpi_aggregation_coverage AS
SELECT 
    system_name,
    node_source,
    DATE(timestamp_bucket) as date_coverage,
    MIN(timestamp_bucket) as first_bucket,
    MAX(timestamp_bucket) as last_bucket,
    COUNT(*) as bucket_count,
    COUNT(DISTINCT metric_name) as unique_metrics,
    SUM(count_records) as total_raw_records
FROM kpi_metrics_aggregated_5min
GROUP BY system_name, node_source, DATE(timestamp_bucket)
ORDER BY system_name, node_source, date_coverage DESC;

-- View for system health monitoring
CREATE OR REPLACE VIEW kpi_system_health AS
SELECT 
    system_name,
    node_source,
    MAX(timestamp_bucket) as last_update,
    TIMESTAMPDIFF(MINUTE, MAX(timestamp_bucket), NOW()) as minutes_since_update,
    COUNT(DISTINCT DATE(timestamp_bucket)) as days_with_data,
    AVG(count_records) as avg_records_per_bucket,
    
    CASE 
        WHEN TIMESTAMPDIFF(MINUTE, MAX(timestamp_bucket), NOW()) <= 10 THEN 'HEALTHY'
        WHEN TIMESTAMPDIFF(MINUTE, MAX(timestamp_bucket), NOW()) <= 60 THEN 'WARNING' 
        ELSE 'CRITICAL'
    END as health_status
    
FROM kpi_metrics_aggregated_5min
GROUP BY system_name, node_source
ORDER BY system_name, node_source;

-- =====================================================
-- Indexes for Performance Optimization
-- =====================================================

-- Additional composite indexes based on expected query patterns
CREATE INDEX idx_recent_data ON kpi_metrics_aggregated_5min (timestamp_bucket DESC, system_name, avg_value);
CREATE INDEX idx_metric_analysis ON kpi_metrics_aggregated_5min (metric_name, system_name, timestamp_bucket, avg_value, count_records);

-- =====================================================
-- Comments and Documentation
-- =====================================================

ALTER TABLE kpi_metrics_aggregated_5min COMMENT = 'Aggregated KPI metrics table for dashboard v3.0 - 5-minute buckets with comprehensive statistics and optimized indexes for sub-second dashboard queries';

-- Show table information
SELECT 
    'Table created successfully' as status,
    'kpi_metrics_aggregated_5min' as table_name,
    '5-minute aggregation buckets' as aggregation_type,
    'Partitioned by month, compressed, optimized indexes' as features;