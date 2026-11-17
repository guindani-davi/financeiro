// Cifra ou decifra um arquivo com age.
//   node scripts/backup/age-file.mjs encrypt <entrada> <saída>   (usa BACKUP_AGE_RECIPIENT)
//   node scripts/backup/age-file.mjs decrypt <entrada> <saída>   (usa BACKUP_AGE_IDENTITY)
// Os backups são pequenos (MB), então tudo é feito em memória.
import { readFileSync, writeFileSync } from 'node:fs';
import { Decrypter, Encrypter } from 'age-encryption';

const [mode, input, output] = process.argv.slice(2);
if (!['encrypt', 'decrypt'].includes(mode) || !input || !output) {
  console.error('Uso: age-file.mjs <encrypt|decrypt> <entrada> <saída>');
  process.exit(1);
}

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Variável ${name} ausente.`);
    process.exit(1);
  }
  return value;
}

if (mode === 'encrypt') {
  const encrypter = new Encrypter();
  encrypter.addRecipient(requiredEnv('BACKUP_AGE_RECIPIENT'));
  writeFileSync(output, await encrypter.encrypt(readFileSync(input)));
} else {
  const decrypter = new Decrypter();
  // Aceita o conteúdo do arquivo de chave inteiro (com o comentário) ou só a linha da chave.
  const identity = requiredEnv('BACKUP_AGE_IDENTITY')
    .split(/\r?\n/)
    .find((line) => line.startsWith('AGE-SECRET-KEY-'));
  if (!identity) {
    console.error('BACKUP_AGE_IDENTITY não contém uma chave AGE-SECRET-KEY-.');
    process.exit(1);
  }
  decrypter.addIdentity(identity);
  writeFileSync(output, await decrypter.decrypt(readFileSync(input)));
}
console.log(`${mode === 'encrypt' ? 'Cifrado' : 'Decifrado'}: ${output}`);
