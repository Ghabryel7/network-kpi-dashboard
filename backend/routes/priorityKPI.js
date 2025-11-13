const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const { kpiPriorityManager } = require('../middleware/kpiPriority');

// GET /api/priority-kpi/dashboard - Main dashboard with prioritized KPIs
router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const { priority_level = 'critical_realtime' } = req.query;
    
    console.log(`[PRIORITY KPI] Loading dashboard for priority level: ${priority_level}`);
    
    const priorityConfig = kpiPriorityManager.getPriorityKPIs(priority_level);
    const dashboardLayout = kpiPriorityManager.getDashboardLayout(priority_level);
    
    const priorityMetrics = [];
    const businessImpacts = [];
    const alertsTriggered = [];
    
    // Process each priority metric
    for (const config of priorityConfig) {
      try {
        // Get raw metrics for this system
        const rawMetrics = await query(`
          SELECT 
            metric_name,
            metric_value,
                        metric_timestamp,
            node_name,
            object_id_name
          FROM kpi_metrics 
          WHERE system_name = ? 
            AND metric_timestamp >= DATE_SUB(
              (SELECT MAX(metric_timestamp) FROM kpi_metrics WHERE system_name = ?), 
              INTERVAL 1 HOUR
            )
            AND metric_value > 0
          ORDER BY metric_timestamp DESC
          LIMIT 100
        `, [config.system, config.system]);
        
        // Calculate priority metrics (including derived ones)
        const calculatedMetrics = kpiPriorityManager.calculatePriorityMetrics(rawMetrics, config.system);
        
        for (const metric of calculatedMetrics) {
          // Add priority context
          metric.priority_level = priority_level;
          metric.business_impact = config.business_impact;
          metric.redundancy_nodes = config.redundancy || [];
          metric.single_node_risk = config.single_node_risk || false;
          
          priorityMetrics.push(metric);
          
          // Check for alerts
          if (metric.alert_status && metric.alert_status !== 'normal') {
            alertsTriggered.push({
              metric_name: metric.display_name || metric.metric_name,
              system: config.system,
              value: metric.metric_value,
              unit: 'ops/s',
              alert_level: metric.alert_status,
              threshold_breached: config.thresholds,
              timestamp: metric.metric_timestamp
            });
          }
          
          // Calculate business impact if critical
          if (config.business_impact && metric.alert_status === 'critical') {
            const impact = kpiPriorityManager.getBusinessImpact(
              config.business_impact, 
              metric.metric_value
            );
            if (impact) {
              businessImpacts.push({
                metric_name: metric.display_name || metric.metric_name,
                system: config.system,
                ...impact
              });
            }
          }
        }
        
      } catch (systemError) {
        console.error(`[PRIORITY KPI] Error processing ${config.system}:`, systemError.message);
      }
    }
    
    // Check correlation rules
    const correlationAlerts = kpiPriorityManager.checkCorrelationRules(priorityMetrics);
    
    // Group metrics by business impact for dashboard organization
    const groupedMetrics = {
      revenue_critical: priorityMetrics.filter(m => m.business_impact === 'REVENUE_CRITICAL'),
      service_quality: priorityMetrics.filter(m => 
        ['QOE_CRITICAL', 'BASIC_SERVICES', 'UX_CRITICAL'].includes(m.business_impact)
      ),
      operational_health: priorityMetrics.filter(m => 
        ['CAPACITY_MANAGEMENT', 'PREVENTIVE', 'INTERCONNECTION'].includes(m.business_impact)
      )
    };
    
    const response = {
      priority_level,
      dashboard_config: dashboardLayout,
      timestamp: new Date().toISOString(),
      
      // Main dashboard data
      metrics: {
        total_count: priorityMetrics.length,
        by_group: groupedMetrics,
        alerts_active: alertsTriggered.length,
        correlation_rules_triggered: correlationAlerts.length
      },
      
      // Alert summary
      alerts: {
        critical: alertsTriggered.filter(a => a.alert_level === 'critical'),
        warning: alertsTriggered.filter(a => a.alert_level === 'warning'),
        correlation: correlationAlerts
      },
      
      // Business impact assessment
      business_impact: {
        total_impacts: businessImpacts.length,
        high_impact_count: businessImpacts.filter(b => b.impact_level === 'high').length,
        estimated_losses: businessImpacts
      },
      
      // System health overview
      system_health: {
        jscp: {
          redundancy: 'ACTIVE', // Both nodes active per health check
          priority_metrics_count: priorityMetrics.filter(m => m.system === 'jscp').length
        },
        jmg: {
          redundancy: 'ACTIVE', // Both nodes active  
          priority_metrics_count: priorityMetrics.filter(m => m.system === 'jmg').length
        },
        ussd: {
          redundancy: 'SINGLE_NODE', // Only Node-A active
          priority_metrics_count: priorityMetrics.filter(m => m.system === 'ussd').length,
          risk_level: 'HIGH'
        },
        mpu: {
          redundancy: 'SINGLE_NODE', // Only Node-C active
          priority_metrics_count: priorityMetrics.filter(m => m.system === 'mpu').length,
          risk_level: 'HIGH'
        }
      }
    };
    
    console.log(`[PRIORITY KPI] Dashboard loaded: ${priorityMetrics.length} metrics, ${alertsTriggered.length} alerts`);
    
    res.json(response);
    
  } catch (error) {
    console.error('[PRIORITY KPI] Dashboard error:', error);
    res.status(500).json({ 
      error: 'Failed to load priority KPI dashboard',
      details: error.message 
    });
  }
});

// GET /api/priority-kpi/metric/:system/:metricName - Detailed metric analysis
router.get('/metric/:system/:metricName', authMiddleware, async (req, res) => {
  try {
    const { system, metricName } = req.params;
    const { hours = '24' } = req.query;
    
    // Get priority configuration for this metric
    const priorityConfig = kpiPriorityManager.getMetricPriority(system, metricName);
    
    if (!priorityConfig) {
      return res.status(404).json({ 
        error: 'Metric not found in priority configuration',
        system,
        metric: metricName
      });
    }
    
    // Get detailed historical data
    const historicalData = await query(`
      SELECT 
        metric_name,
        metric_value,
                metric_timestamp,
        node_name,
        object_id_name
      FROM kpi_metrics 
      WHERE system_name = ? 
        AND metric_name LIKE ?
        AND metric_timestamp >= DATE_SUB(
          (SELECT MAX(metric_timestamp) FROM kpi_metrics WHERE system_name = ?), 
          INTERVAL ? HOUR
        )
        AND metric_value > 0
      ORDER BY metric_timestamp DESC
      LIMIT 1000
    `, [system, `%${metricName}%`, system, parseInt(hours)]);
    
    // Calculate trend analysis
    const trendAnalysis = calculateTrendAnalysis(historicalData);
    
    // Check current alert status
    const latestMetric = historicalData[0];
    const currentAlertStatus = latestMetric ? 
      kpiPriorityManager.getAlertStatus(latestMetric.metric_value, priorityConfig.thresholds) : 
      'unknown';
    
    // Business impact assessment
    const businessImpact = priorityConfig.business_impact ? 
      kpiPriorityManager.getBusinessImpact(priorityConfig.business_impact, latestMetric?.metric_value || 0) : 
      null;
    
    const response = {
      metric_info: {
        system,
        metric_name: metricName,
        display_name: priorityConfig.display_name,
        priority_level: priorityConfig.priority_level,
        business_impact: priorityConfig.business_impact,
        redundancy: priorityConfig.redundancy,
        single_node_risk: priorityConfig.single_node_risk || false
      },
      
      current_status: {
        latest_value: latestMetric?.metric_value,
        unit: priorityConfig.unit || 'ops/s',
        timestamp: latestMetric?.metric_timestamp,
        alert_status: currentAlertStatus,
        node_name: latestMetric?.node_name
      },
      
      thresholds: priorityConfig.thresholds,
      
      historical_data: {
        data_points: historicalData.length,
        period_hours: hours,
        metrics: historicalData.slice(0, 200) // Limit for performance
      },
      
      trend_analysis: trendAnalysis,
      business_impact: businessImpact,
      
      recommendations: generateMetricRecommendations(priorityConfig, currentAlertStatus, trendAnalysis)
    };
    
    res.json(response);
    
  } catch (error) {
    console.error('[PRIORITY KPI] Metric detail error:', error);
    res.status(500).json({ 
      error: 'Failed to get metric details',
      details: error.message 
    });
  }
});

// POST /api/priority-kpi/alerts/acknowledge - Acknowledge alerts
router.post('/alerts/acknowledge', authMiddleware, async (req, res) => {
  try {
    const { alert_ids, acknowledged_by, notes } = req.body;
    
    // In production, this would update an alerts table
    // For now, we'll log the acknowledgment
    console.log(`[PRIORITY KPI] Alerts acknowledged by ${acknowledged_by}:`, alert_ids);
    
    res.json({
      message: `${alert_ids.length} alerts acknowledged`,
      acknowledged_by,
      timestamp: new Date().toISOString(),
      notes
    });
    
  } catch (error) {
    console.error('[PRIORITY KPI] Alert acknowledgment error:', error);
    res.status(500).json({ 
      error: 'Failed to acknowledge alerts',
      details: error.message 
    });
  }
});

// GET /api/priority-kpi/config - Get priority configuration (admin only)
router.get('/config', authMiddleware, async (req, res) => {
  try {
    // In production, check for admin role
    const config = kpiPriorityManager.config;
    
    res.json({
      priority_levels: Object.keys(config.kpi_priorities),
      total_priority_metrics: Object.values(config.kpi_priorities)
        .reduce((sum, level) => sum + level.metrics.length, 0),
      dashboard_layouts: config.dashboard_layout,
      correlation_rules: config.correlation_rules,
      business_rules: config.business_rules
    });
    
  } catch (error) {
    console.error('[PRIORITY KPI] Config error:', error);
    res.status(500).json({ 
      error: 'Failed to get priority configuration',
      details: error.message 
    });
  }
});

// Helper functions

function calculateTrendAnalysis(historicalData) {
  if (historicalData.length < 2) {
    return { trend: 'insufficient_data', confidence: 0 };
  }
  
  // Simple trend calculation - in production, use proper statistical methods
  const recent = historicalData.slice(0, Math.floor(historicalData.length / 3));
  const older = historicalData.slice(-Math.floor(historicalData.length / 3));
  
  const recentAvg = recent.reduce((sum, d) => sum + d.metric_value, 0) / recent.length;
  const olderAvg = older.reduce((sum, d) => sum + d.metric_value, 0) / older.length;
  
  const percentChange = ((recentAvg - olderAvg) / olderAvg) * 100;
  
  let trend = 'stable';
  if (Math.abs(percentChange) > 10) {
    trend = percentChange > 0 ? 'increasing' : 'decreasing';
  }
  
  return {
    trend,
    percent_change: percentChange,
    recent_average: recentAvg,
    historical_average: olderAvg,
    confidence: Math.min(historicalData.length / 100, 1) // Confidence based on data points
  };
}

function generateMetricRecommendations(priorityConfig, alertStatus, trendAnalysis) {
  const recommendations = [];
  
  if (alertStatus === 'critical') {
    recommendations.push({
      priority: 'immediate',
      action: `${priorityConfig.display_name} is in critical state`,
      description: 'Immediate intervention required - check system components and network capacity'
    });
  }
  
  if (alertStatus === 'warning') {
    recommendations.push({
      priority: 'high',
      action: `${priorityConfig.display_name} approaching critical threshold`,
      description: 'Monitor closely and prepare for potential escalation'
    });
  }
  
  if (trendAnalysis.trend === 'decreasing' && priorityConfig.thresholds?.operator === 'less_than') {
    recommendations.push({
      priority: 'medium',
      action: 'Declining trend detected',
      description: `${priorityConfig.display_name} showing downward trend over time`
    });
  }
  
  if (priorityConfig.single_node_risk) {
    recommendations.push({
      priority: 'medium',
      action: 'Single-node risk mitigation',
      description: `${priorityConfig.system.toUpperCase()} operates on single node - consider redundancy implementation`
    });
  }
  
  return recommendations;
}

module.exports = router;