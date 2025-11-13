/**
 * Utility functions for data formatting
 */

/**
 * Formats metric values with appropriate precision and units
 * @param {number} value - The numeric value to format
 * @param {number} precision - Decimal precision (default: 1)
 * @returns {string} Formatted value
 */
export function formatMetricValue(value, precision = 1) {
  if (value === null || value === undefined || isNaN(value)) return '0';
  
  const numValue = Number(value);
  if (numValue >= 1000000) {
    return (numValue / 1000000).toFixed(precision) + 'M';
  }
  if (numValue >= 1000) {
    return (numValue / 1000).toFixed(precision) + 'K';
  }
  return numValue.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: precision
  });
}