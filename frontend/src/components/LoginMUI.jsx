/**
 * SURF TELECOM - LOGIN COMPONENT (Material-UI)
 * 
 * Componente de login modernizado usando Material-UI.
 * Mantém toda a funcionalidade original com design system atualizado.
 * 
 * @author Engenheiro de Software Sênior
 * @version 2.0
 */

import { useState } from 'react';
import {
  Box,
  Paper,
  TextField,
  Button,
  Typography,
  IconButton,
  InputAdornment,
  FormHelperText,
  Divider,
  Fade,
  CircularProgress,
  Container,
  Card,
  CardContent,
  Alert,
  Chip,
  Stack,
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  Person,
  Lock,
  Email,
  Business,
  LoginRounded,
  PersonAdd,
  CheckCircle,
} from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import axios from 'axios';
import toast from 'react-hot-toast';
import { API_ENDPOINTS } from '../config/api.js';

function LoginMUI({ onLoginSuccess }) {
  const theme = useTheme();
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [credentials, setCredentials] = useState({
    username: '',
    password: '',
    email: '',
    fullName: '',
    confirmPassword: ''
  });
  const [isLoading, setIsLoading] = useState(false);

  // Validação de username (mantida igual)
  const validateUsername = (username) => {
    const invalidChars = /[@\.#\$%&\*\+\-=\[\]{}|\\:";'<>\?,\/]/;
    if (invalidChars.test(username)) {
      return 'Use apenas letras, números e underscore (_). Sem @ ou outros símbolos.';
    }
    if (username.length > 0 && username.length < 3) {
      return 'Usuário deve ter pelo menos 3 caracteres.';
    }
    return '';
  };

  // Validação de email (mantida igual)
  const validateEmail = (email) => {
    return email.endsWith('@surf.com.br');
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    
    setCredentials({
      ...credentials,
      [name]: value
    });

    // Validação em tempo real para username
    if (name === 'username') {
      const error = validateUsername(value);
      setUsernameError(error);
    }
  };

  // Função de submit mantida igual (apenas o UI mudou)
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (isRegisterMode) {
      // Validação para solicitação de acesso
      if (!credentials.username || !credentials.password || !credentials.email || !credentials.fullName || !credentials.confirmPassword) {
        toast.error('Por favor, preencha todos os campos');
        return;
      }

      if (usernameError) {
        toast.error('Corrija o formato do usuário antes de continuar');
        return;
      }

      if (!validateEmail(credentials.email)) {
        toast.error('O email deve ser do domínio @surf.com.br');
        return;
      }

      if (credentials.password !== credentials.confirmPassword) {
        toast.error('As senhas não coincidem');
        return;
      }

      if (credentials.password.length < 6) {
        toast.error('A senha deve ter pelo menos 6 caracteres');
        return;
      }

      // Enviar solicitação de acesso para o backend
      setIsLoading(true);
      try {
        const requestData = {
          username: credentials.username,
          password: credentials.password,
          email: credentials.email,
          fullName: credentials.fullName
        };

        const response = await axios.post(`${API_ENDPOINTS.AUTH}/request-access`, requestData, {
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (response.data.success) {
          toast.success(response.data.message, {
            duration: 6000
          });
          
          setIsRegisterMode(false);
          setCredentials({
            username: '',
            password: '',
            email: '',
            fullName: '',
            confirmPassword: ''
          });
          setUsernameError('');
        }
      } catch (error) {
        let errorMessage = 'Erro ao enviar solicitação. Tente novamente.';
        
        if (error.response?.data?.error) {
          errorMessage = error.response.data.error;
        }
        
        toast.error(errorMessage);
        console.error('Erro na solicitação:', error);
      } finally {
        setIsLoading(false);
      }
    } else {
      // Login existente
      if (!credentials.username || !credentials.password) {
        toast.error('Por favor, preencha todos os campos');
        return;
      }

      setIsLoading(true);

      try {
        // Login via JSON API (não FormData)
        const loginData = {
          username: credentials.username,
          password: credentials.password
        };

        const response = await axios.post(API_ENDPOINTS.LOGIN, loginData, {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: 15000, // 15 segundos timeout
        });

        if (response.data.success && response.data.token) {
          toast.success('Login realizado com sucesso!');
          onLoginSuccess(response.data.token, response.data.user);
        }
      } catch (error) {
        let errorMessage = 'Erro ao fazer login';
        
        if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
          errorMessage = 'Login demorou muito para responder. Tente novamente.';
        } else if (error.response?.data?.error) {
          errorMessage = error.response.data.error;
        } else if (error.response?.status === 401) {
          errorMessage = 'Credenciais inválidas';
        } else if (error.response?.status === 500) {
          errorMessage = 'Erro interno do servidor. Tente novamente.';
        } else if (!error.response) {
          errorMessage = 'Erro de conectividade. Verifique sua conexão.';
        }
        
        toast.error(errorMessage, {
          duration: 5000,
          position: 'top-center'
        });
        console.error('Erro de login:', error);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const toggleMode = () => {
    setIsRegisterMode(!isRegisterMode);
    setCredentials({
      username: '',
      password: '',
      email: '',
      fullName: '',
      confirmPassword: ''
    });
    setShowPassword(false);
    setUsernameError('');
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: theme.palette.mode === 'light' 
          ? `linear-gradient(135deg, ${theme.palette.primary.main}15 0%, ${theme.palette.secondary.main}10 100%)`
          : theme.palette.background.default,
        padding: theme.spacing(2),
      }}
    >
      <Container maxWidth="sm">
        <Fade in timeout={600}>
          <Card
            elevation={8}
            sx={{
              borderRadius: 3,
              overflow: 'visible',
              position: 'relative',
              '&::before': {
                content: '""',
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: `linear-gradient(90deg, ${theme.palette.primary.main}, ${theme.palette.secondary.main})`,
                borderRadius: '12px 12px 0 0',
              }
            }}
          >
            <CardContent sx={{ padding: theme.spacing(4) }}>
              {/* Header com Logo */}
              <Box sx={{ textAlign: 'center', mb: 4 }}>
                <Box
                  component="img"
                  src="/logo_surf_colorido.png"
                  alt="Surf Telecom"
                  sx={{
                    width: 80,
                    height: 80,
                    mb: 2,
                    filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.15))',
                  }}
                />
                <Typography
                  variant="h4"
                  component="h1"
                  fontWeight="bold"
                  color="primary"
                  gutterBottom
                >
                  Surf Telecom
                </Typography>
                <Typography
                  variant="body1"
                  color="text.secondary"
                  sx={{ maxWidth: 400, mx: 'auto' }}
                >
                  {isRegisterMode 
                    ? 'Solicitação de Acesso ao Sistema' 
                    : 'Acesso ao sistema de monitoramento'
                  }
                </Typography>
                
                {/* Chip de modo */}
                <Chip
                  icon={isRegisterMode ? <PersonAdd /> : <LoginRounded />}
                  label={isRegisterMode ? 'Novo Usuário' : 'Login'}
                  color={isRegisterMode ? 'secondary' : 'primary'}
                  variant="outlined"
                  sx={{ mt: 2 }}
                />
              </Box>

              {/* Formulário */}
              <Box component="form" onSubmit={handleSubmit} noValidate>
                <Stack spacing={3}>
                  {/* Campos adicionais para registro */}
                  {isRegisterMode && (
                    <>
                      <TextField
                        fullWidth
                        label="Nome Completo"
                        name="fullName"
                        value={credentials.fullName}
                        onChange={handleChange}
                        disabled={isLoading}
                        autoComplete="name"
                        InputProps={{
                          startAdornment: (
                            <InputAdornment position="start">
                              <Business color="action" />
                            </InputAdornment>
                          ),
                        }}
                        helperText="Digite seu nome completo conforme registro"
                      />

                      <TextField
                        fullWidth
                        type="email"
                        label="Email Corporativo"
                        name="email"
                        value={credentials.email}
                        onChange={handleChange}
                        disabled={isLoading}
                        autoComplete="email"
                        InputProps={{
                          startAdornment: (
                            <InputAdornment position="start">
                              <Email color="action" />
                            </InputAdornment>
                          ),
                        }}
                        helperText="Use seu email corporativo @surf.com.br"
                        error={credentials.email && !validateEmail(credentials.email)}
                      />
                    </>
                  )}

                  {/* Campo de usuário */}
                  <TextField
                    fullWidth
                    label={isRegisterMode ? 'Usuário (nome de login)' : 'Usuário'}
                    name="username"
                    value={credentials.username}
                    onChange={handleChange}
                    disabled={isLoading}
                    autoComplete="username"
                    error={!!usernameError}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <Person color="action" />
                        </InputAdornment>
                      ),
                      endAdornment: credentials.username && !usernameError && isRegisterMode && (
                        <InputAdornment position="end">
                          <CheckCircle color="success" fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                    helperText={
                      usernameError || 
                      (isRegisterMode ? 'Ex: ghabryel.carvalho' : 'Usuário (sem @surf.com.br)')
                    }
                    placeholder={isRegisterMode ? "Ex: ghabryel.carvalho" : "Usuário (sem @surf.com.br)"}
                  />

                  {/* Campo de senha */}
                  <TextField
                    fullWidth
                    type={showPassword ? 'text' : 'password'}
                    label="Senha"
                    name="password"
                    value={credentials.password}
                    onChange={handleChange}
                    disabled={isLoading}
                    autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <Lock color="action" />
                        </InputAdornment>
                      ),
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            aria-label="toggle password visibility"
                            onClick={() => setShowPassword(!showPassword)}
                            disabled={isLoading}
                            edge="end"
                          >
                            {showPassword ? <VisibilityOff /> : <Visibility />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    }}
                    helperText={isRegisterMode ? 'Mínimo de 6 caracteres' : ''}
                  />

                  {/* Confirmação de senha (apenas no registro) */}
                  {isRegisterMode && (
                    <TextField
                      fullWidth
                      type={showPassword ? 'text' : 'password'}
                      label="Confirmar Senha"
                      name="confirmPassword"
                      value={credentials.confirmPassword}
                      onChange={handleChange}
                      disabled={isLoading}
                      autoComplete="new-password"
                      error={credentials.confirmPassword && credentials.password !== credentials.confirmPassword}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Lock color="action" />
                          </InputAdornment>
                        ),
                      }}
                      helperText={
                        credentials.confirmPassword && credentials.password !== credentials.confirmPassword
                          ? 'As senhas não coincidem'
                          : 'Confirme sua senha'
                      }
                    />
                  )}

                  {/* Botão de submit */}
                  <Button
                    type="submit"
                    fullWidth
                    variant="contained"
                    size="large"
                    disabled={isLoading}
                    startIcon={
                      isLoading ? (
                        <CircularProgress size={20} color="inherit" />
                      ) : isRegisterMode ? (
                        <PersonAdd />
                      ) : (
                        <LoginRounded />
                      )
                    }
                    sx={{
                      py: 1.5,
                      mt: 2,
                      background: `linear-gradient(45deg, ${theme.palette.primary.main}, ${theme.palette.primary.dark})`,
                      '&:hover': {
                        background: `linear-gradient(45deg, ${theme.palette.primary.dark}, ${theme.palette.primary.main})`,
                      },
                    }}
                  >
                    {isLoading
                      ? (isRegisterMode ? 'Enviando solicitação...' : 'Entrando...')
                      : (isRegisterMode ? 'Solicitar Acesso' : 'Entrar')
                    }
                  </Button>
                </Stack>
              </Box>

              {/* Footer */}
              <Box sx={{ mt: 4 }}>
                <Divider sx={{ my: 3 }}>
                  <Typography variant="body2" color="text.secondary">
                    ou
                  </Typography>
                </Divider>

                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="body2" component="span" color="text.secondary">
                    {isRegisterMode ? 'Já tem uma conta?' : 'Não tem acesso?'}
                  </Typography>
                  {' '}
                  <Button
                    variant="text"
                    onClick={toggleMode}
                    disabled={isLoading}
                    sx={{ textTransform: 'none', fontWeight: 600 }}
                  >
                    {isRegisterMode ? 'Fazer Login' : 'Solicitar Acesso'}
                  </Button>
                </Box>

                <Alert 
                  severity="info" 
                  sx={{ 
                    mt: 3, 
                    borderRadius: 2,
                    '& .MuiAlert-message': { fontSize: '0.875rem' }
                  }}
                >
                  Problemas com o acesso? Entre em contato com o suporte técnico.
                </Alert>
              </Box>
            </CardContent>
          </Card>
        </Fade>
      </Container>
    </Box>
  );
}

export default LoginMUI;