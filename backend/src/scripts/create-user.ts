/**
 * Cadastra um usuário (não existe cadastro público).
 * Uso: npm run user:create -w backend
 * A senha é digitada sem eco e nunca aparece em argumentos, arquivos ou logs.
 */
import 'reflect-metadata';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { DomainException } from '../common/exceptions/domain/domain.exception.js';
import { IUsersService } from '../users/services/i.users.service.js';

class MutableOutput extends Writable {
  public muted = false;

  public override _write(chunk: Buffer, _encoding: string, callback: () => void): void {
    if (!this.muted) process.stdout.write(chunk);
    callback();
  }
}

const output = new MutableOutput();
const terminal = createInterface({ input: process.stdin, output, terminal: true });

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    output.muted = false;
    process.stdout.write(question);
    output.muted = hidden;
    terminal.question('', (answer) => {
      output.muted = false;
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

async function main(): Promise<void> {
  const name = await ask('Nome: ');
  const email = await ask('E-mail: ');
  const password = await ask('Senha (mín. 12 caracteres): ', true);
  const confirmation = await ask('Confirme a senha: ', true);
  terminal.close();

  if (password !== confirmation) {
    throw new Error('As senhas não conferem.');
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const user = await app.get(IUsersService).create({ name, email, password }, null);
    console.log(`Usuário criado: ${user.name} <${user.email}> (${user.id})`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  terminal.close();
  if (error instanceof DomainException) {
    console.error(`Erro: ${error.code}`, error.details.join('; '));
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
