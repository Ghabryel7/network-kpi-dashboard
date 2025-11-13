/**
 * SURF TELECOM - DEMO MATERIAL-UI
 * 
 * Componente de demonstração para testar os novos componentes Material-UI.
 * Execute: npm run dev e acesse /demo para visualizar.
 * 
 * @author Engenheiro de Software Sênior
 * @version 2.0
 */

import { useState } from 'react';
import {
  ThemeProvider,
  CssBaseline,
  Box,
  Container,
  Typography,
  Button,
  Card,
  CardContent,
  Grid,
  Chip,
  Alert,
  Stack,
  Paper,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  Dashboard,
  Analytics,
  People,
  Settings,
  CheckCircle,
  Warning,
  Error,
} from '@mui/icons-material';

// Componentes customizados
import theme, { darkTheme } from './theme/theme.js';
import LoginMUI from './components/LoginMUI.jsx';

function DemoMUI() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  
  const currentTheme = isDarkMode ? darkTheme : theme;

  const mockUser = {
    username: 'admin',
    role: 'Administrador'
  };

  const mockOnLoginSuccess = (token, user) => {
    console.log('Login demo:', { token, user });
    setShowLogin(false);
  };

  if (showLogin) {
    return (
      <ThemeProvider theme={currentTheme}>
        <CssBaseline />
        <LoginMUI onLoginSuccess={mockOnLoginSuccess} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={currentTheme}>
      <CssBaseline />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Paper elevation={3} sx={{ p: 4, mb: 4 }}>
          <Box sx={{ textAlign: 'center', mb: 4 }}>
            <Box
              component="img"
              src="/logo_surf_colorido.png"
              alt="Surf Telecom"
              sx={{ width: 80, height: 80, mb: 2 }}
            />
            <Typography variant="h3" component="h1" color="primary" gutterBottom>
              Surf Telecom Dashboard
            </Typography>
            <Typography variant="h6" color="text.secondary" gutterBottom>
              Material-UI Integration Demo
            </Typography>
            
            <Stack direction="row" spacing={2} sx={{ mt: 3, justifyContent: 'center' }}>
              <FormControlLabel
                control={
                  <Switch 
                    checked={isDarkMode} 
                    onChange={(e) => setIsDarkMode(e.target.checked)}
                  />
                }
                label="Modo Escuro"
              />
              <Button 
                variant="contained" 
                onClick={() => setShowLogin(true)}
                startIcon={<Settings />}
              >
                Testar Login
              </Button>
            </Stack>
          </Box>

          <Grid container spacing={3}>
            {/* Paleta de Cores */}
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Paleta de Cores
                  </Typography>
                  <Stack spacing={2}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Box 
                        sx={{ 
                          width: 40, 
                          height: 40, 
                          backgroundColor: 'primary.main',
                          borderRadius: 1 
                        }} 
                      />
                      <Typography>Primary (Surf Blue)</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Box 
                        sx={{ 
                          width: 40, 
                          height: 40, 
                          backgroundColor: 'secondary.main',
                          borderRadius: 1 
                        }} 
                      />
                      <Typography>Secondary (Surf Orange)</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Box 
                        sx={{ 
                          width: 40, 
                          height: 40, 
                          backgroundColor: '#ef4444',
                          borderRadius: 1 
                        }} 
                      />
                      <Typography>Node-A (Red)</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Box 
                        sx={{ 
                          width: 40, 
                          height: 40, 
                          backgroundColor: '#f97316',
                          borderRadius: 1 
                        }} 
                      />
                      <Typography>Node-C (Orange)</Typography>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>

            {/* Componentes */}
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Componentes
                  </Typography>
                  <Stack spacing={2}>
                    <Button variant="contained" fullWidth>
                      Botão Primary
                    </Button>
                    <Button variant="outlined" fullWidth>
                      Botão Outlined
                    </Button>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Chip label="Redundante" color="success" icon={<CheckCircle />} />
                      <Chip label="Single" color="warning" icon={<Warning />} />
                      <Chip label="Inativo" color="error" icon={<Error />} />
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>

            {/* Navegação */}
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Navegação
                  </Typography>
                  <List>
                    <ListItem>
                      <ListItemIcon><Dashboard color="primary" /></ListItemIcon>
                      <ListItemText primary="Dashboard" secondary="Visão geral dos sistemas" />
                    </ListItem>
                    <ListItem>
                      <ListItemIcon><Analytics color="primary" /></ListItemIcon>
                      <ListItemText primary="Análise" secondary="PowerBI e relatórios" />
                    </ListItem>
                    <ListItem>
                      <ListItemIcon><People color="primary" /></ListItemIcon>
                      <ListItemText primary="Usuários" secondary="Gerenciamento de acesso" />
                    </ListItem>
                  </List>
                </CardContent>
              </Card>
            </Grid>

            {/* Alertas */}
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Alertas
                  </Typography>
                  <Stack spacing={2}>
                    <Alert severity="success">Sistema operando normalmente</Alert>
                    <Alert severity="warning">Atenção: Single node ativo</Alert>
                    <Alert severity="error">Falha de conectividade</Alert>
                    <Alert severity="info">Informação do sistema</Alert>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>

            {/* Tipografia */}
            <Grid item xs={12}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Tipografia
                  </Typography>
                  <Stack spacing={1}>
                    <Typography variant="h1">Heading 1 - Sistema Principal</Typography>
                    <Typography variant="h2">Heading 2 - Subsistema</Typography>
                    <Typography variant="h3">Heading 3 - Seção</Typography>
                    <Typography variant="h4">Heading 4 - Componente</Typography>
                    <Typography variant="body1">
                      Body 1 - Texto principal usado para conteúdo geral e descrições detalhadas.
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Body 2 - Texto secundário usado para informações complementares.
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Caption - Usado para legendas e informações auxiliares.
                    </Typography>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Box sx={{ mt: 4, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              🎨 Material-UI Theme Integration for Surf Telecom Dashboard v3.0
            </Typography>
          </Box>
        </Paper>
      </Container>
    </ThemeProvider>
  );
}

export default DemoMUI;