# 🚀 Guia de Deploy no GitHub via SSH

Este guia mostra como publicar o Network KPI Dashboard no GitHub usando SSH.

## 📋 Pré-requisitos

- Conta no GitHub
- Git instalado localmente
- Chave SSH configurada no GitHub

## 🔑 Configurar SSH (Se ainda não tiver)

### 1. Verificar se já tem chave SSH

```bash
ls -la ~/.ssh
# Procure por arquivos: id_rsa.pub, id_ed25519.pub
```

### 2. Criar nova chave SSH (se necessário)

```bash
# Gerar chave SSH (use seu email do GitHub)
ssh-keygen -t ed25519 -C "seu-email@example.com"

# Pressione Enter para aceitar o local padrão (~/.ssh/id_ed25519)
# Digite uma senha (opcional mas recomendado)

# Iniciar ssh-agent
eval "$(ssh-agent -s)"

# Adicionar chave ao ssh-agent
ssh-add ~/.ssh/id_ed25519
```

### 3. Adicionar chave SSH no GitHub

```bash
# Copiar chave pública para clipboard
cat ~/.ssh/id_ed25519.pub
# Copie o output completo
```

**No GitHub:**
1. Vá em **Settings** → **SSH and GPG keys**
2. Clique em **New SSH key**
3. Título: "Meu Computador" (ou qualquer nome)
4. Cole a chave pública
5. Clique em **Add SSH key**

### 4. Testar conexão SSH

```bash
ssh -T git@github.com
# Deve retornar: "Hi Ghabryel7! You've successfully authenticated..."
```

## 🚀 Deploy do Projeto

### 1. Criar Repositório no GitHub

1. Acesse https://github.com/new
2. Nome do repositório: `network-kpi-dashboard`
3. Descrição: "Sistema de monitoramento em tempo real de KPIs para redes de telecomunicações"
4. Deixe **público** (para portfólio)
5. **NÃO** inicialize com README, .gitignore ou license
6. Clique em **Create repository**

### 2. Inicializar Git e Fazer Push

```bash
# Navegue até o diretório do projeto
cd /tmp/network-kpi-dashboard

# Inicialize o repositório Git
git init

# Configure seu usuário (se ainda não configurou)
git config --global user.name "Ghabryel Carvalho"
git config --global user.email "seu-email@example.com"

# Adicione todos os arquivos
git add .

# Faça o commit inicial
git commit -m "feat: initial commit - Network KPI Dashboard

Complete telecom KPI monitoring system with:
- Real-time metrics visualization
- Multi-system support (JSCP, USSD, MPU, JMG, PGW)
- RBAC authentication system
- SQLite database with mock data
- React 19 + Vite frontend
- Node.js + Express backend"

# Adicione o remote via SSH
git remote add origin git@github.com:Ghabryel7/network-kpi-dashboard.git

# Renomeie branch para main (se necessário)
git branch -M main

# Push para o GitHub
git push -u origin main
```

### 3. Verificar no GitHub

Acesse: https://github.com/Ghabryel7/network-kpi-dashboard

Você deve ver todos os arquivos publicados!

## 🎨 Configurar Repositório no GitHub

### About Section (lado direito)

1. Clique no ⚙️ ao lado de "About"
2. **Description**: "Sistema de monitoramento em tempo real de KPIs para redes de telecomunicações 📊"
3. **Topics**: Adicione as tags:
   - `dashboard`
   - `kpi`
   - `monitoring`
   - `real-time`
   - `telecom`
   - `react`
   - `nodejs`
   - `sqlite`
   - `chartjs`
   - `portfolio`
   - `fullstack`

## 📸 Adicionar Screenshots (Opcional)

```bash
# Criar diretório para screenshots
mkdir -p docs/screenshots

# Tire prints do dashboard e adicione aqui
# Depois, atualize o README.md:
```

Adicione no README.md:

```markdown
## 📸 Screenshots

### Dashboard Principal
![Dashboard](docs/screenshots/dashboard.png)

### Sistema JSCP
![JSCP](docs/screenshots/jscp-system.png)

### Comparação de Nós
![Comparison](docs/screenshots/node-comparison.png)
```

Depois faça commit:

```bash
git add docs/screenshots/*.png README.md
git commit -m "docs: adiciona screenshots do dashboard"
git push origin main
```

## 🔄 Workflow de Desenvolvimento

### Criar Feature Branch

```bash
# Criar e mudar para nova branch
git checkout -b feature/nova-funcionalidade

# Fazer alterações...
# ...

# Commit
git add .
git commit -m "feat: adiciona nova funcionalidade"

# Push da branch
git push -u origin feature/nova-funcionalidade
```

### Criar Pull Request

1. Vá no GitHub
2. Clique em "Compare & pull request"
3. Preencha descrição
4. Clique em "Create pull request"
5. Depois do review, faça merge

### Atualizar Branch Main

```bash
git checkout main
git pull origin main
```

## 🛠️ Comandos Git Úteis via SSH

### Verificar status

```bash
git status
git log --oneline
```

### Ver diferenças

```bash
git diff
git diff --staged
```

### Desfazer mudanças

```bash
# Desfazer mudanças não commitadas
git checkout -- arquivo.js

# Desfazer último commit (mantém alterações)
git reset --soft HEAD~1

# Desfazer último commit (descarta alterações) ⚠️
git reset --hard HEAD~1
```

### Atualizar do remoto

```bash
git fetch origin
git pull origin main
```

### Resolver conflitos

```bash
# Se houver conflitos após pull:
# 1. Edite os arquivos conflitantes
# 2. Remove os marcadores <<<<, ====, >>>>
# 3. Adicione os arquivos resolvidos
git add arquivo-resolvido.js
git commit -m "fix: resolve merge conflicts"
git push origin main
```

## 📊 Melhorias Opcionais

### 1. GitHub Actions (CI/CD)

Crie `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'

      - name: Install Backend Dependencies
        run: cd backend && npm install

      - name: Test Backend
        run: cd backend && npm test

      - name: Install Frontend Dependencies
        run: cd frontend && npm install

      - name: Build Frontend
        run: cd frontend && npm run build
```

Commit e push:

```bash
git add .github/workflows/ci.yml
git commit -m "ci: adiciona GitHub Actions workflow"
git push origin main
```

### 2. Badges no README

Adicione no topo do README.md:

```markdown
![Build Status](https://img.shields.io/github/actions/workflow/status/Ghabryel7/network-kpi-dashboard/ci.yml?branch=main)
![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Stars](https://img.shields.io/github/stars/Ghabryel7/network-kpi-dashboard)
![Forks](https://img.shields.io/github/forks/Ghabryel7/network-kpi-dashboard)
```

### 3. GitHub Pages para Documentação

```bash
# Criar branch gh-pages
git checkout --orphan gh-pages
git reset --hard
git commit --allow-empty -m "docs: initialize gh-pages"
git push origin gh-pages
git checkout main
```

No GitHub: **Settings** → **Pages** → Source: `gh-pages`

## 🎯 Divulgar o Projeto

### LinkedIn

```
🚀 Acabei de publicar o Network KPI Dashboard no GitHub!

Um sistema completo de monitoramento de KPIs para redes de telecomunicações:

✅ Visualizações em tempo real estilo Grafana
✅ Suporte multi-sistema (JSCP, USSD, MPU, JMG, PGW)
✅ Sistema RBAC completo com 4 níveis de acesso
✅ Stack moderna: React 19 + Node.js + SQLite + Chart.js

Confira o código e documentação completa:
👉 https://github.com/Ghabryel7/network-kpi-dashboard

#React #NodeJS #Dashboard #OpenSource #FullStack #Telecom
```

### Twitter/X

```
🚀 Network KPI Dashboard - Sistema de monitoramento em tempo real para telecomunicações

⚡ React 19 + Node.js + SQLite
📊 Dashboards estilo Grafana
🔐 RBAC completo

https://github.com/Ghabryel7/network-kpi-dashboard

#ReactJS #NodeJS #OpenSource
```

## 🐛 Troubleshooting SSH

### Erro: "Permission denied (publickey)"

```bash
# Verificar se chave está no ssh-agent
ssh-add -l

# Se não estiver, adicione
ssh-add ~/.ssh/id_ed25519

# Testar conexão
ssh -T git@github.com
```

### Erro: "Could not resolve hostname"

Verifique sua conexão com internet e tente:

```bash
ping github.com
```

### Mudar de HTTPS para SSH

Se já tem o repositório com HTTPS:

```bash
# Ver remote atual
git remote -v

# Mudar para SSH
git remote set-url origin git@github.com:Ghabryel7/network-kpi-dashboard.git

# Verificar
git remote -v
```

## ✅ Checklist Final

Antes de publicar:

- [ ] Chave SSH configurada no GitHub
- [ ] Teste `ssh -T git@github.com` funcionando
- [ ] Todos os arquivos commitados
- [ ] README.md revisado
- [ ] Screenshots adicionados (opcional)
- [ ] Topics/tags configurados no repositório
- [ ] About section preenchida

## 🎉 Pronto!

Seu projeto está publicado no GitHub via SSH!

**Repositório:** https://github.com/Ghabryel7/network-kpi-dashboard

Agora você pode:
- ✅ Compartilhar o link no LinkedIn/Twitter
- ✅ Adicionar ao seu portfólio
- ✅ Aceitar contribuições da comunidade
- ✅ Adicionar novas features

**Parabéns! 🚀**
