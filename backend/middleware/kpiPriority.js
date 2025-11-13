const fs = require('fs').promises;
const path = require('path');

class KPIPriorityManager {
  constructor() {
    this.config = null;
    this.loadConfig();
  }

  async loadConfig() {
    try {
      const configPath = path.join(__dirname, '../../kpi_priority_config.json');
      const configData = await fs.readFile(configPath, 'utf8');
      this.config = JSON.parse(configData);
      console.log('✅ KPI Priority config loaded successfully');
    } catch (error) {
      console.error('❌ Failed to load KPI priority config:', error.message);
      this.config = this.getDefaultConfig();
    }
  }

  getDefaultConfig() {
    return {
      kpi_priorities: {
        critical_realtime: { metrics: [] },
        high_performance: { metrics: [] },
        operational_health: { metrics: [] }
      }
    };
  }

  /**
   * Get prioritized KPIs for dashboard display
   * @param {string} priorityLevel - critical_realtime, high_performance, operational_health
   * @returns {Array} Prioritized KPI configuration
   */
  getPriorityKPIs(priorityLevel = 'critical_realtime') {
    if (!this.config || !this.config.kpi_priorities[priorityLevel]) {
      return [];
    }
    
    return this.config.kpi_priorities[priorityLevel].metrics;
  }

  /**
   * Check if metric matches any priority patterns
   * @param {string} system - System name (jscp, ussd, jmg, mpu)
   * @param {string} metricName - Metric name to check
   * @returns {Object|null} Priority configuration if found
   */
  getMetricPriority(system, metricName) {
    if (!this.config) return null;

    for (const [priorityLevel, config] of Object.entries(this.config.kpi_priorities)) {
      for (const metric of config.metrics) {
        if (metric.system === system) {
          // Check if metric name matches pattern
          const patterns = metric.metric_pattern.split('|');
          for (const pattern of patterns) {
            if (metricName.includes(pattern)) {
              return {
                ...metric,
                priority_level: priorityLevel,
                alert_interval: config.alert_interval_seconds,
                refresh_interval: config.auto_refresh_seconds
              };
            }
          }
        }
      }
    }
    
    return null;
  }

  /**
   * Calculate derived metrics based on configuration
   * @param {Array} rawMetrics - Raw metrics from database
   * @param {string} system - System name
   * @returns {Array} Calculated priority metrics
   */
  calculatePriorityMetrics(rawMetrics, system) {
    const priorityMetrics = [];
    const systemPriorities = this.getPriorityKPIs('critical_realtime')
      .concat(this.getPriorityKPIs('high_performance'))
      .concat(this.getPriorityKPIs('operational_health'))
      .filter(m => m.system === system);

    for (const priorityConfig of systemPriorities) {
      if (priorityConfig.calculation) {
        const calculatedMetric = this.performCalculation(rawMetrics, priorityConfig);
        if (calculatedMetric) {
          priorityMetrics.push(calculatedMetric);
        }
      } else {
        // Direct metric match
        const matchingMetrics = rawMetrics.filter(metric => {
          const patterns = priorityConfig.metric_pattern.split('|');
          return patterns.some(pattern => metric.metric_name.includes(pattern));
        });
        
        priorityMetrics.push(...matchingMetrics.map(metric => ({
          ...metric,
          priority_config: priorityConfig
        })));
      }
    }

    return priorityMetrics;
  }

  /**
   * Perform calculations for derived metrics
   * @param {Array} rawMetrics - Raw metrics data
   * @param {Object} config - Priority configuration
   * @returns {Object|null} Calculated metric
   */
  performCalculation(rawMetrics, config) {
    if (!config.calculation) return null;

    try {
      // Example: "(conn/idp-call-voice)*100" for call success rate
      if (config.calculation.includes('conn/idp-call-voice')) {
        const connMetric = rawMetrics.find(m => m.metric_name.includes('conn'));
        const idpMetric = rawMetrics.find(m => m.metric_name.includes('idp-call-voice'));
        
        if (connMetric && idpMetric && idpMetric.metric_value > 0) {
          const successRate = (connMetric.metric_value / idpMetric.metric_value) * 100;
          
          return {
            metric_name: 'calculated_call_success_rate',
            display_name: config.display_name,
            metric_value: successRate,
            metric_unit: config.unit,
            metric_timestamp: connMetric.metric_timestamp,
            calculation_source: [connMetric.metric_name, idpMetric.metric_name],
            priority_config: config,
            alert_status: this.getAlertStatus(successRate, config.thresholds)
          };
        }
      }
      
      // Example: "(erb-voice-routefail/event-bcsm)*100" for failure rate
      if (config.calculation.includes('erb-voice-routefail/event-bcsm')) {
        const failMetric = rawMetrics.find(m => m.metric_name.includes('erb-voice-routefail'));
        const eventMetric = rawMetrics.find(m => m.metric_name.includes('event-bcsm'));
        
        if (failMetric && eventMetric && eventMetric.metric_value > 0) {
          const failureRate = (failMetric.metric_value / eventMetric.metric_value) * 100;
          
          return {
            metric_name: 'calculated_call_failure_rate',
            display_name: config.display_name,
            metric_value: failureRate,
            metric_unit: config.unit,
            metric_timestamp: failMetric.metric_timestamp,
            calculation_source: [failMetric.metric_name, eventMetric.metric_name],
            priority_config: config,
            alert_status: this.getAlertStatus(failureRate, config.thresholds)
          };
        }
      }
      
    } catch (error) {
      console.error('Error calculating priority metric:', error);
    }
    
    return null;
  }

  /**
   * Determine alert status based on thresholds
   * @param {number} value - Metric value
   * @param {Object} thresholds - Threshold configuration
   * @returns {string} Alert status: normal, warning, critical
   */
  getAlertStatus(value, thresholds) {
    if (!thresholds) return 'normal';
    
    const { critical, warning, operator } = thresholds;
    
    if (operator === 'less_than') {
      if (value < critical) return 'critical';
      if (value < warning) return 'warning';
    } else if (operator === 'greater_than') {
      if (value > critical) return 'critical';  
      if (value > warning) return 'warning';
    }
    
    return 'normal';
  }

  /**
   * Get dashboard layout configuration
   * @param {string} priorityLevel - Priority level
   * @returns {Object} Layout configuration
   */
  getDashboardLayout(priorityLevel) {
    return this.config?.dashboard_layout?.[priorityLevel] || {};
  }

  /**
   * Get correlation rules for multi-metric analysis
   * @returns {Array} Correlation rules
   */
  getCorrelationRules() {
    return this.config?.correlation_rules || [];
  }

  /**
   * Check if any correlation rules are triggered
   * @param {Array} priorityMetrics - Priority metrics with alert status
   * @returns {Array} Triggered correlation rules
   */
  checkCorrelationRules(priorityMetrics) {
    const triggeredRules = [];
    const rules = this.getCorrelationRules();
    
    for (const rule of rules) {
      if (this.evaluateCorrelationRule(rule, priorityMetrics)) {
        triggeredRules.push({
          ...rule,
          triggered_at: new Date(),
          affected_metrics: priorityMetrics.filter(m => 
            rule.condition.includes(m.metric_name) || 
            rule.condition.includes(m.display_name)
          )
        });
      }
    }
    
    return triggeredRules;
  }

  /**
   * Evaluate a correlation rule condition
   * @param {Object} rule - Correlation rule
   * @param {Array} metrics - Current metrics
   * @returns {boolean} True if rule is triggered
   */
  evaluateCorrelationRule(rule, metrics) {
    // Simplified rule evaluation - in production, use proper expression parser
    const condition = rule.condition.toLowerCase();
    
    if (condition.includes('success-rate < 95') && condition.includes('failure-rate > 5')) {
      const successMetric = metrics.find(m => m.display_name === 'Call Success Rate');
      const failureMetric = metrics.find(m => m.display_name === 'Call Failure Rate');
      
      return successMetric?.metric_value < 95 && failureMetric?.metric_value > 5;
    }
    
    return false;
  }

  /**
   * Get business impact assessment
   * @param {string} impactType - Business impact type
   * @param {number} value - Metric value
   * @returns {Object} Business impact calculation
   */
  getBusinessImpact(impactType, value) {
    const rules = this.config?.business_rules;
    if (!rules) return null;

    switch (impactType) {
      case 'REVENUE_CRITICAL':
        if (rules.revenue_impact_calculation?.call_success_rate_1_percent) {
          const lossPercent = Math.max(0, 95 - value); // Assuming 95% baseline
          return {
            estimated_loss_per_hour: rules.revenue_impact_calculation.call_success_rate_1_percent * lossPercent,
            impact_level: lossPercent > 5 ? 'high' : lossPercent > 2 ? 'medium' : 'low'
          };
        }
        break;
      
      case 'PREPAID_SERVICES':
        if (rules.revenue_impact_calculation?.ussd_failure_per_transaction) {
          return {
            estimated_failed_transactions_per_hour: (100 - value) * 1000, // Estimate
            revenue_impact: (100 - value) * 1000 * rules.revenue_impact_calculation.ussd_failure_per_transaction
          };
        }
        break;
    }
    
    return null;
  }
}

// Singleton instance
const kpiPriorityManager = new KPIPriorityManager();

module.exports = {
  KPIPriorityManager,
  kpiPriorityManager
};