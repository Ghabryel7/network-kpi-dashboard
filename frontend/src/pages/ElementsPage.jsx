import { useState } from 'react';
import { HiChartPie, HiCalendar, HiFilter, HiRefresh } from 'react-icons/hi';
import UnifiedPowerBIEditor from '../components/UnifiedPowerBIEditor';
import PowerBIErrorBoundary from '../components/PowerBIErrorBoundary';
import './ElementsPage.css';

const ElementsPage = () => {
  // Fixed: Use Brazil timezone for date filters
  const getBrazilianDate = (daysOffset = 0) => {
    const now = new Date();
    const brazilTime = new Date(now.getTime() + (now.getTimezoneOffset() * 60000) - (3 * 3600000)); // GMT-3
    const targetDate = new Date(brazilTime.getTime() + (daysOffset * 24 * 60 * 60 * 1000));
    
    // Format as YYYY-MM-DD for input[type="date"]
    return targetDate.getFullYear() + '-' + 
           String(targetDate.getMonth() + 1).padStart(2, '0') + '-' + 
           String(targetDate.getDate()).padStart(2, '0');
  };

  const [dateFilters, setDateFilters] = useState({
    startDate: getBrazilianDate(-1), // 1 dia atrás (24 horas) no horário do Brasil
    endDate: getBrazilianDate(0) // hoje no horário do Brasil
  });

  const handleDateChange = (field, value) => {
    setDateFilters(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const resetFilters = () => {
    setDateFilters({
      startDate: getBrazilianDate(-1), // Reset para 24 horas
      endDate: getBrazilianDate(0)
    });
  };

  return (
    <div className="elements-page">
      {/* Page Header */}
      <div className="page-header">
        <div className="header-content">
          <div className="header-info">
            <div className="header-icon">
              <HiChartPie />
            </div>
            <div>
              <h1>Análise Histórica</h1>
              <p>Editor unificado para análise comparativa</p>
            </div>
          </div>
        </div>
      </div>


      {/* Unified PowerBI Editor */}
      <div className="editor-section">
        <PowerBIErrorBoundary>
          <UnifiedPowerBIEditor dateFilters={dateFilters} />
        </PowerBIErrorBoundary>
      </div>
    </div>
  );
};

export default ElementsPage;