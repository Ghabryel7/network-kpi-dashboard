#!/bin/bash

# Script para publicar o Network KPI Dashboard no GitHub via SSH
# Autor: Ghabryel Carvalho

set -e  # Exit on error

echo "================================================"
echo "  Publicando no GitHub - Network KPI Dashboard"
echo "================================================"
echo ""

# Cores para output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# 1. Verificar se está no diretório correto
if [ ! -f "README.md" ] || [ ! -d "backend" ] || [ ! -d "frontend" ]; then
    echo -e "${RED}❌ Erro: Execute este script do diretório raiz do projeto${NC}"
    exit 1
fi

echo -e "${GREEN}✓${NC} Diretório do projeto verificado"

# 2. Verificar se Git está instalado
if ! command -v git &> /dev/null; then
    echo -e "${RED}❌ Git não está instalado${NC}"
    echo "   Instale o Git: https://git-scm.com/"
    exit 1
fi

echo -e "${GREEN}✓${NC} Git $(git --version) detectado"
echo ""

# 3. Verificar conexão SSH com GitHub
echo "🔑 Verificando conexão SSH com GitHub..."
if ssh -T git@github.com 2>&1 | grep -q "successfully authenticated"; then
    echo -e "${GREEN}✓${NC} Conexão SSH com GitHub OK"
else
    echo -e "${YELLOW}⚠${NC}  Conexão SSH não configurada"
    echo ""
    echo "Configure sua chave SSH:"
    echo "1. Gere uma chave: ssh-keygen -t ed25519 -C \"seu-email@example.com\""
    echo "2. Copie a chave: cat ~/.ssh/id_ed25519.pub"
    echo "3. Adicione no GitHub: Settings → SSH and GPG keys"
    echo ""
    read -p "Deseja continuar mesmo assim? (s/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Ss]$ ]]; then
        exit 1
    fi
fi

echo ""

# 4. Verificar se já é um repositório Git
if [ -d ".git" ]; then
    echo -e "${YELLOW}⚠${NC}  Repositório Git já inicializado"
    read -p "Deseja reinicializar? (s/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Ss]$ ]]; then
        rm -rf .git
        echo -e "${GREEN}✓${NC} Repositório Git limpo"
    fi
fi

# 5. Inicializar repositório Git
if [ ! -d ".git" ]; then
    echo "📦 Inicializando repositório Git..."
    git init
    echo -e "${GREEN}✓${NC} Git inicializado"
fi

# 6. Configurar usuário Git (se necessário)
if [ -z "$(git config user.name)" ]; then
    echo ""
    echo "🔧 Configure seu usuário Git:"
    read -p "Nome completo: " git_name
    read -p "Email: " git_email

    git config --global user.name "$git_name"
    git config --global user.email "$git_email"
    echo -e "${GREEN}✓${NC} Usuário Git configurado"
fi

echo ""
echo "👤 Usuário: $(git config user.name) <$(git config user.email)>"
echo ""

# 7. Adicionar arquivos
echo "📝 Adicionando arquivos ao Git..."
git add .
echo -e "${GREEN}✓${NC} Arquivos adicionados"

# 8. Verificar se há mudanças para commit
if git diff --staged --quiet; then
    echo -e "${YELLOW}⚠${NC}  Nenhuma mudança para commit"
else
    # 9. Fazer commit
    echo ""
    echo "💬 Fazendo commit inicial..."

    git commit -m "feat: initial commit - Network KPI Dashboard

Complete telecom KPI monitoring system with:
- Real-time metrics visualization
- Multi-system support (JSCP, USSD, MPU, JMG, PGW)
- RBAC authentication system
- SQLite database with mock data
- React 19 + Vite frontend
- Node.js + Express backend"

    echo -e "${GREEN}✓${NC} Commit realizado"
fi

# 10. Adicionar remote
echo ""
echo "🔗 Configurando remote do GitHub..."

# Verificar se remote já existe
if git remote | grep -q "origin"; then
    echo -e "${YELLOW}⚠${NC}  Remote 'origin' já existe"
    echo "   URL atual: $(git remote get-url origin)"
    read -p "Deseja atualizar para SSH? (s/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Ss]$ ]]; then
        git remote set-url origin git@github.com:Ghabryel7/network-kpi-dashboard.git
        echo -e "${GREEN}✓${NC} Remote atualizado para SSH"
    fi
else
    git remote add origin git@github.com:Ghabryel7/network-kpi-dashboard.git
    echo -e "${GREEN}✓${NC} Remote adicionado"
fi

# 11. Renomear branch para main
echo ""
echo "🌿 Configurando branch principal..."
current_branch=$(git branch --show-current)
if [ "$current_branch" != "main" ]; then
    git branch -M main
    echo -e "${GREEN}✓${NC} Branch renomeada para 'main'"
else
    echo -e "${GREEN}✓${NC} Branch já é 'main'"
fi

# 12. Push para GitHub
echo ""
echo "🚀 Fazendo push para o GitHub..."
echo -e "${YELLOW}⚠${NC}  Certifique-se de que o repositório existe no GitHub:"
echo "   https://github.com/Ghabryel7/network-kpi-dashboard"
echo ""
read -p "Repositório criado no GitHub? (s/N) " -n 1 -r
echo

if [[ ! $REPLY =~ ^[Ss]$ ]]; then
    echo ""
    echo -e "${YELLOW}📋 Crie o repositório primeiro:${NC}"
    echo "   1. Acesse: https://github.com/new"
    echo "   2. Nome: network-kpi-dashboard"
    echo "   3. Público"
    echo "   4. NÃO inicialize com README"
    echo "   5. Depois execute este script novamente"
    exit 0
fi

echo ""
echo "Fazendo push..."

if git push -u origin main; then
    echo ""
    echo "================================================"
    echo -e "${GREEN}  ✅ SUCESSO! Projeto publicado no GitHub${NC}"
    echo "================================================"
    echo ""
    echo "🎉 Seu repositório:"
    echo "   https://github.com/Ghabryel7/network-kpi-dashboard"
    echo ""
    echo "📋 Próximos passos:"
    echo "   1. Configure o About (descrição e topics)"
    echo "   2. Adicione screenshots (opcional)"
    echo "   3. Compartilhe no LinkedIn/Twitter"
    echo ""
    echo "📚 Documentação completa: DEPLOYMENT_GUIDE.md"
    echo ""
else
    echo ""
    echo -e "${RED}❌ Erro ao fazer push${NC}"
    echo ""
    echo "Possíveis causas:"
    echo "1. Repositório não existe no GitHub"
    echo "2. Sem permissão de escrita"
    echo "3. Chave SSH não configurada corretamente"
    echo ""
    echo "Teste a conexão SSH:"
    echo "   ssh -T git@github.com"
    echo ""
    echo "Veja o guia completo: DEPLOYMENT_GUIDE.md"
    exit 1
fi
