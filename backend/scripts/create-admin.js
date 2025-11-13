const { initDatabase } = require('../config/database');
const RBACService = require('../services/rbac-service');

/**
 * Script para criar usuário administrador inicial
 * Usar: node scripts/create-admin.js
 */

async function createAdminUser() {
  try {
    console.log('🔧 Inicializando sistema RBAC...');
    
    // Inicializar conexão com banco
    await initDatabase();
    
    // Dados do admin padrão
    const adminData = {
      username: process.argv[2] || 'admin',
      password: process.argv[3] || 'admin123',
      full_name: process.argv[4] || 'Administrador do Sistema',
      email: process.argv[5] || 'admin@surf.com.br'
    };

    console.log('👤 Criando usuário administrador...');
    console.log(`   Username: ${adminData.username}`);
    console.log(`   Nome: ${adminData.full_name}`);
    console.log(`   Email: ${adminData.email}`);
    
    const result = await RBACService.initializeAdminUser(adminData);
    
    if (result.success) {
      console.log('✅', result.message);
      
      // Mostrar permissões do admin
      const { query } = require('../config/database');
      const adminUser = await query(
        'SELECT id, username, role FROM users WHERE username = ?', 
        [adminData.username]
      );
      
      if (adminUser.length > 0) {
        const RBACModels = require('../models/rbac');
        const permissions = await RBACModels.getUserAllPermissions(adminUser[0].id);
        
        console.log(`\\n🔑 Usuário admin criado com ${permissions.length} permissões:`, {
          id: adminUser[0].id,
          username: adminUser[0].username,
          role: adminUser[0].role,
          total_permissions: permissions.length
        });
        
        // Agrupar por recurso
        const byResource = {};
        permissions.forEach(p => {
          if (!byResource[p.resource]) byResource[p.resource] = 0;
          byResource[p.resource]++;
        });
        
        console.log('\\n📋 Permissões por recurso:');
        Object.entries(byResource).forEach(([resource, count]) => {
          console.log(`   ${resource}: ${count} permissões`);
        });
      }
      
    } else {
      console.error('❌', result.error);
    }
    
  } catch (error) {
    console.error('❌ Erro:', error.message);
  }
  
  process.exit(0);
}

// Verificar argumentos
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
🎭 Script para criar usuário administrador RBAC

Uso:
  node scripts/create-admin.js [username] [password] [nome] [email]

Argumentos opcionais:
  username  - Nome de usuário (padrão: admin)
  password  - Senha (padrão: admin123)
  nome      - Nome completo (padrão: Administrador do Sistema)
  email     - Email (padrão: admin@surf.com.br)

Exemplos:
  node scripts/create-admin.js
  node scripts/create-admin.js superadmin senha123
  node scripts/create-admin.js admin senha123 "Admin Principal" admin@empresa.com

⚠️  IMPORTANTE: Use senha forte em produção!
  `);
  process.exit(0);
}

console.log('🎭 RBAC - Criação de Usuário Administrador');
console.log('==========================================\\n');

createAdminUser();