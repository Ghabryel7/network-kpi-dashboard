/**
 * Utilitários para manipulação de dados do usuário
 * @author Surf Telecom
 */

/**
 * Extrai as iniciais do nome completo do usuário
 * Pega a primeira letra do primeiro nome + primeira letra do último sobrenome
 *
 * @param {string} fullName - Nome completo do usuário
 * @param {string} username - Username como fallback
 * @returns {string} - Iniciais (ex: "GC" para "Ghabryel Carvalho")
 */
export const getUserInitials = (fullName, username) => {
  try {
    // Se não tem nome completo, usar primeira letra do username
    if (!fullName || fullName.trim() === '') {
      return username?.charAt(0).toUpperCase() || 'U';
    }

    // Dividir nome completo em palavras e remover palavras vazias
    const nameParts = fullName.trim().split(' ').filter(part => part.length > 0);

    if (nameParts.length === 0) {
      return username?.charAt(0).toUpperCase() || 'U';
    }

    if (nameParts.length === 1) {
      // Se só tem um nome, usar as duas primeiras letras
      return nameParts[0].substring(0, 2).toUpperCase();
    }

    // Primeira letra do primeiro nome + primeira letra do último sobrenome
    const firstInitial = nameParts[0].charAt(0).toUpperCase();
    const lastInitial = nameParts[nameParts.length - 1].charAt(0).toUpperCase();

    return firstInitial + lastInitial;
  } catch (error) {
    console.warn('Erro ao extrair iniciais do usuário:', error);
    return username?.charAt(0).toUpperCase() || 'U';
  }
};

/**
 * Formata o nome completo do usuário para exibição
 *
 * @param {string} fullName - Nome completo do usuário
 * @param {string} username - Username como fallback
 * @returns {string} - Nome formatado para exibição
 */
export const getDisplayName = (fullName, username) => {
  if (fullName && fullName.trim() !== '' && fullName !== username) {
    return fullName.trim();
  }

  return username || 'Usuário';
};

/**
 * Formata o nome para exibição resumida (primeiro nome + último sobrenome)
 *
 * @param {string} fullName - Nome completo do usuário
 * @param {string} username - Username como fallback
 * @returns {string} - Nome resumido (ex: "Ghabryel Carvalho")
 */
export const getShortDisplayName = (fullName, username) => {
  try {
    if (!fullName || fullName.trim() === '' || fullName === username) {
      return username || 'Usuário';
    }

    const nameParts = fullName.trim().split(' ').filter(part => part.length > 0);

    if (nameParts.length <= 2) {
      return fullName.trim();
    }

    // Primeiro nome + último sobrenome
    return `${nameParts[0]} ${nameParts[nameParts.length - 1]}`;
  } catch (error) {
    console.warn('Erro ao formatar nome resumido:', error);
    return username || 'Usuário';
  }
};

/**
 * Converte role/cargo para nível hierárquico
 *
 * @param {string} role - Role do usuário (admin, gestao, analista, user)
 * @param {number} hierarchyLevel - Nível hierárquico (se disponível)
 * @returns {string} - Nível formatado (ex: "Nível 4 - Administrador")
 */
export const getRoleDisplayName = (role, hierarchyLevel) => {
  try {
    // Mapeamento de roles para níveis e nomes
    const roleMapping = {
      'admin': { level: 4, name: 'Administrador' },
      'gestao': { level: 3, name: 'Gestão' },
      'analista': { level: 2, name: 'Analista' },
      'user': { level: 1, name: 'Assistente' }
    };

    // Usar hierarchyLevel se disponível, caso contrário usar mapeamento do role
    const level = hierarchyLevel || roleMapping[role?.toLowerCase()]?.level || 1;
    const levelName = roleMapping[role?.toLowerCase()]?.name || 'Assistente';

    return `Nível ${level} - ${levelName}`;
  } catch (error) {
    console.warn('Erro ao formatar role:', error);
    return 'Nível 1 - Assistente';
  }
};