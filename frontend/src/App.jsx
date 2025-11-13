import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useEffect } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { CssBaseline } from '@mui/material';
import { AuthProvider } from './contexts/AuthContext';
import { PermissionsProvider } from './contexts/PermissionsContext';
import AppRoutes from './components/AppRoutes';
import GlobalErrorBoundary from './components/GlobalErrorBoundary';
import theme from './theme/theme';

// Configure Chart.js for Brazilian locale
import 'chartjs-adapter-date-fns';
import { ptBR } from 'date-fns/locale';
import { _adapters } from 'chart.js';
import { setupChartJSDefaults } from './config/chartConfig';

// Setup fetch interceptor for automatic logout on 401
import { setupFetchInterceptor } from './utils/fetchInterceptor';

// Styles
import './styles/themes.css';
import './App.css';

function App() {
  // Inicializar configurações de tema na primeira carga
  useEffect(() => {
    // Setup fetch interceptor for automatic logout on 401
    setupFetchInterceptor();

    // Configure Chart.js with performance optimizations
    setupChartJSDefaults();

    // Configure Chart.js date adapter for Brazilian locale
    if (_adapters && _adapters._date && _adapters._date.override) {
      _adapters._date.override({
        locale: ptBR
      });
    }
    
    const settings = localStorage.getItem('surf-dashboard-settings');
    if (settings) {
      const parsed = JSON.parse(settings);
      document.documentElement.setAttribute('data-theme', parsed.theme || 'light');
      document.documentElement.setAttribute('data-font-size', parsed.fontSize || 'medium');
      document.documentElement.setAttribute('data-colorblind', parsed.colorblindMode || false);
    } else {
      // Configurações padrão
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.setAttribute('data-font-size', 'medium');
      document.documentElement.setAttribute('data-colorblind', 'false');
    }
  }, []);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GlobalErrorBoundary>
        <AuthProvider>
          <PermissionsProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
            <Toaster 
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#363636',
                  color: '#fff',
                },
              }}
            />
          </PermissionsProvider>
        </AuthProvider>
      </GlobalErrorBoundary>
    </ThemeProvider>
  );
}

export default App;