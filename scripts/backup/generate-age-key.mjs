// Gera o par de chaves dos backups (age, X25519).
// Uso: node scripts/backup/generate-age-key.mjs <arquivo-da-chave-privada>
//
// - A chave PRIVADA vai só para o arquivo indicado (nunca para a tela). Guarde-a no seu
//   gerenciador de senhas, cadastre no GitHub e apague o arquivo.
// - A chave PÚBLICA (recipient) é mostrada na tela: ela só cifra, não decifra.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { generateIdentity, identityToRecipient } from 'age-encryption';

const argument = process.argv[2];
// "~" só é expandido por alguns terminais; aqui ele vale em qualquer um (inclusive no PowerShell e no cmd).
const target = argument ? resolve(argument.replace(/^~(?=$|[\\/])/, homedir())) : undefined;
if (!target) {
  console.error(
    'Informe o arquivo onde salvar a chave privada. Ex.: node scripts/backup/generate-age-key.mjs %USERPROFILE%\\age-backups.key',
  );
  process.exit(1);
}
if (existsSync(target)) {
  // Nunca sobrescreve: mostra a chave pública da chave que já existe (útil se ela se perdeu).
  const existing = readFileSync(target, 'utf8')
    .split(/\r?\n/)
    .find((line) => line.startsWith('AGE-SECRET-KEY-'));
  if (!existing) {
    console.error(`O arquivo ${target} já existe e não contém uma chave age; não vou mexer nele.`);
    process.exit(1);
  }
  console.log(`A chave já existe em: ${target} (não foi alterada).`);
  console.log('Chave pública (recipient):');
  console.log(await identityToRecipient(existing));
  process.exit(0);
}

const identity = await generateIdentity();
const recipient = await identityToRecipient(identity);

writeFileSync(target, `# Chave privada dos backups do Financeiro. Nunca commitar.\n${identity}\n`, {
  mode: 0o600,
});

console.log(`Chave privada salva em: ${target}`);
console.log('Chave pública (recipient):');
console.log(recipient);
