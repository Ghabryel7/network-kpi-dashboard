-- Simple aggregated table creation
USE surf_telecom;

-- Drop existing tables
DROP TABLE IF EXISTS kpi_metrics_aggregated_5min;
DROP TABLE IF EXISTS kpi_aggregated_5min;

-- Create simplified aggregated table
CREATE TABLE kpi_metrics_aggregated_5min (
    id BIGINT NOT NULL AUTO_INCREMENT,
    timestamp_bucket DATETIME NOT NULL,
    system_name VARCHAR(50) NOT NULL,
    node_source ENUM('node-a', 'node-c') NOT NULL,
    metric_name VARCHAR(255) NOT NULL,
    metric_unit VARCHAR(50) NULL,
    avg_value DECIMAL(20,6) NOT NULL,
    min_value DECIMAL(20,6) NOT NULL,
    max_value DECIMAL(20,6) NOT NULL,
    count_records INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    PRIMARY KEY (id),
    UNIQUE KEY unique_aggregate (timestamp_bucket, system_name, node_source, metric_name),
    INDEX idx_system_time (system_name, timestamp_bucket),
    INDEX idx_dashboard_query (system_name, node_source, timestamp_bucket)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SELECT 'Table created successfully' as status;