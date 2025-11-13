/**
 * SURF TELECOM - TEMA MATERIAL-UI
 * 
 * Tema centralizado para manter consistência visual em todo o projeto.
 * Define paleta de cores, tipografia, espaçamentos e componentes customizados.
 * 
 * @author Engenheiro de Software Sênior
 * @version 1.0
 */

import { createTheme } from '@mui/material/styles';

// Paleta de cores da Surf Telecom
const surfColors = {
  // Cores primárias da marca
  surfBlue: '#1976d2',      // Azul principal Surf
  surfOrange: '#ff9800',    // Laranja secundário
  surfDarkBlue: '#0d47a1',  // Azul escuro
  surfLightBlue: '#42a5f5', // Azul claro
  
  // Cores dos nós (mantendo compatibilidade)
  nodeA: '#ef4444',         // Node-A (vermelho)
  nodeC: '#f97316',         // Node-C (laranja)
  
  // Cores de sistema
  success: '#4caf50',
  warning: '#ff9800',
  error: '#f44336',
  info: '#2196f3',
  
  // Tons de cinza
  grey: {
    50: '#fafafa',
    100: '#f5f5f5',
    200: '#eeeeee',
    300: '#e0e0e0',
    400: '#bdbdbd',
    500: '#9e9e9e',
    600: '#757575',
    700: '#616161',
    800: '#424242',
    900: '#212121',
  },
  
  // Background e superfícies
  background: {
    default: '#f8fafc',
    paper: '#ffffff',
    dark: '#1a1a1a',
  }
};

// Configuração de tipografia
const typography = {
  fontFamily: [
    '-apple-system',
    'BlinkMacSystemFont',
    '"Segoe UI"',
    'Roboto',
    '"Helvetica Neue"',
    'Arial',
    'sans-serif',
    '"Apple Color Emoji"',
    '"Segoe UI Emoji"',
    '"Segoe UI Symbol"',
  ].join(','),
  
  // Tamanhos de fonte otimizados
  h1: {
    fontSize: '2.5rem',
    fontWeight: 600,
    lineHeight: 1.2,
  },
  h2: {
    fontSize: '2rem',
    fontWeight: 600,
    lineHeight: 1.3,
  },
  h3: {
    fontSize: '1.75rem',
    fontWeight: 600,
    lineHeight: 1.3,
  },
  h4: {
    fontSize: '1.5rem',
    fontWeight: 600,
    lineHeight: 1.4,
  },
  h5: {
    fontSize: '1.25rem',
    fontWeight: 600,
    lineHeight: 1.4,
  },
  h6: {
    fontSize: '1.125rem',
    fontWeight: 600,
    lineHeight: 1.4,
  },
  body1: {
    fontSize: '1rem',
    lineHeight: 1.5,
  },
  body2: {
    fontSize: '0.875rem',
    lineHeight: 1.43,
  },
  caption: {
    fontSize: '0.75rem',
    lineHeight: 1.66,
  },
};

// Espaçamentos padronizados
const spacing = (factor) => `${0.25 * factor}rem`;

// Tema principal
const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: surfColors.surfBlue,
      light: surfColors.surfLightBlue,
      dark: surfColors.surfDarkBlue,
      contrastText: '#ffffff',
    },
    secondary: {
      main: surfColors.surfOrange,
      light: '#ffb74d',
      dark: '#f57c00',
      contrastText: '#ffffff',
    },
    error: {
      main: surfColors.error,
      light: '#e57373',
      dark: '#d32f2f',
    },
    warning: {
      main: surfColors.warning,
      light: '#ffb74d',
      dark: '#f57c00',
    },
    info: {
      main: surfColors.info,
      light: '#64b5f6',
      dark: '#1976d2',
    },
    success: {
      main: surfColors.success,
      light: '#81c784',
      dark: '#388e3c',
    },
    grey: surfColors.grey,
    background: surfColors.background,
    
    // Cores customizadas para nós
    nodeA: {
      main: surfColors.nodeA,
      light: '#f87171',
      dark: '#dc2626',
    },
    nodeC: {
      main: surfColors.nodeC,
      light: '#fb923c',
      dark: '#ea580c',
    },
  },
  
  typography,
  spacing,
  
  // Configurações de componentes
  components: {
    // Botões customizados
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none', // Remove maiúsculas automáticas
          borderRadius: 8,
          fontWeight: 600,
          padding: '10px 20px',
          boxShadow: 'none',
          '&:hover': {
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          },
        },
        contained: {
          boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
          '&:hover': {
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          },
        },
      },
    },
    
    // Campos de texto customizados
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 8,
            '& fieldset': {
              borderColor: surfColors.grey[300],
            },
            '&:hover fieldset': {
              borderColor: surfColors.grey[400],
            },
            '&.Mui-focused fieldset': {
              borderColor: surfColors.surfBlue,
              borderWidth: 2,
            },
          },
        },
      },
    },
    
    // Cards customizados
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          boxShadow: '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.24)',
          '&:hover': {
            boxShadow: '0 4px 12px rgba(0,0,0,0.15), 0 2px 4px rgba(0,0,0,0.12)',
          },
        },
      },
    },
    
    // Paper customizado
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 12,
        },
        elevation1: {
          boxShadow: '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.24)',
        },
      },
    },
    
    // Drawer (Sidebar) customizado
    MuiDrawer: {
      styleOverrides: {
        paper: {
          borderRight: `1px solid ${surfColors.grey[200]}`,
          '&.MuiDrawer-paperAnchorLeft': {
            borderTopRightRadius: 0,
            borderBottomRightRadius: 0,
          },
        },
      },
    },
    
    // List Items customizados
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          margin: '4px 8px',
          '&:hover': {
            backgroundColor: `${surfColors.surfBlue}10`,
          },
          '&.Mui-selected': {
            backgroundColor: `${surfColors.surfBlue}15`,
            '&:hover': {
              backgroundColor: `${surfColors.surfBlue}20`,
            },
          },
        },
      },
    },
    
    // AppBar customizado
    MuiAppBar: {
      styleOverrides: {
        root: {
          boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
          backgroundColor: surfColors.background.paper,
          color: surfColors.grey[800],
        },
      },
    },
    
    // Toolbar customizado
    MuiToolbar: {
      styleOverrides: {
        root: {
          minHeight: '64px !important',
          padding: '0 24px',
        },
      },
    },
  },
  
  // Breakpoints responsivos
  breakpoints: {
    values: {
      xs: 0,
      sm: 600,
      md: 960,
      lg: 1280,
      xl: 1920,
    },
  },
  
  // Bordas padronizadas
  shape: {
    borderRadius: 8,
  },
  
  // Sombras customizadas
  shadows: [
    'none',
    '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.24)',
    '0 3px 6px rgba(0,0,0,0.16), 0 3px 6px rgba(0,0,0,0.23)',
    '0 10px 20px rgba(0,0,0,0.19), 0 6px 6px rgba(0,0,0,0.23)',
    '0 14px 28px rgba(0,0,0,0.25), 0 10px 10px rgba(0,0,0,0.22)',
    '0 19px 38px rgba(0,0,0,0.30), 0 15px 12px rgba(0,0,0,0.22)',
    // ... resto das sombras MUI padrão
    ...Array(19).fill('0 1px 3px rgba(0,0,0,0.12)'),
  ],
});

// Tema escuro (para futuras implementações)
export const darkTheme = createTheme({
  ...theme,
  palette: {
    ...theme.palette,
    mode: 'dark',
    background: {
      default: '#121212',
      paper: '#1e1e1e',
    },
    text: {
      primary: '#ffffff',
      secondary: 'rgba(255, 255, 255, 0.7)',
    },
  },
});

// Utilitários de tema
export const themeUtils = {
  // Função para criar gradientes
  createGradient: (color1, color2, direction = '45deg') => 
    `linear-gradient(${direction}, ${color1}, ${color2})`,
  
  // Função para criar sombras customizadas
  createShadow: (color, intensity = 0.15) => 
    `0 4px 12px rgba(${color}, ${intensity})`,
  
  // Função para cores com transparência
  alpha: (color, alpha) => `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`,
  
  // Breakpoints helpers
  isMobile: (theme) => theme.breakpoints.down('sm'),
  isTablet: (theme) => theme.breakpoints.between('sm', 'lg'),
  isDesktop: (theme) => theme.breakpoints.up('lg'),
};

export default theme;