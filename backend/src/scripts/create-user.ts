/**
 * Cadastra um usuário (não existe cadastro público).
 * Uso: npm run user:create -w backend
 * A senha é digitada sem eco e nunca aparece em argumentos, arquivos ou logs.
 * Também aceita as respostas pela entrada padrão (uma por linha), para automação.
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

const interactive = Boolean(process.stdin.isTTY);
const output = new MutableOutput();
const reader = createInterface({ input: process.stdin, output, terminal: interactive });
const lines = reader[Symbol.asyncIterator]();

async function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  output.muted = hidden && interactive;
  const { value, done } = await lines.next();
  output.muted = false;
  if (hidden || !interactive) process.stdout.write('\n');
  if (done) throw new Error('Entrada encerrada antes de todas as respostas.');
  return String(value).trim();
}

async function main(): Promise<void> {
  const name = await ask('Nome: ');
  const email = await ask('E-mail: ');
  const password = await ask('Senha (mín. 12 caracteres): ', true);
  const confirmation = await ask('Confirme a senha: ', true);
  reader.close();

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
  reader.close();
  if (error instanceof DomainException) {
    console.error(`Erro: ${error.code}`, error.details.join('; '));
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
