import { runRulesSync } from './sync-rules';
import { runUnitsSync } from './sync-units';

async function main() {
  console.log('=== ClixHub ES: Iniciando sincronización completa ===');
  await runRulesSync();
  await runUnitsSync();
  console.log('=== Sincronización finalizada ===');
}

main().catch((err) => {
  console.error('Error fatal en sync-all:', err);
  process.exit(1);
});
