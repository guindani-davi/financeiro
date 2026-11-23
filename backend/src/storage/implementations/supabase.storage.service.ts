import { Injectable } from '@nestjs/common';
import { IDatabaseClient } from '../../database/clients/i.database.client.js';
import { IStorageService } from '../i.storage.service.js';

const BUCKET = 'attachments';

/** Supabase Storage com a chave secreta (o bucket é privado e não tem políticas). */
@Injectable()
export class SupabaseStorageService extends IStorageService {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async upload(path: string, content: Buffer, contentType: string): Promise<void> {
    const { error } = await this.bucket().upload(path, content, { contentType, upsert: false });
    if (error) {
      throw new Error(`Falha ao enviar o arquivo ao Storage: ${error.message}`);
    }
  }

  public async remove(path: string): Promise<void> {
    const { error } = await this.bucket().remove([path]);
    if (error) {
      throw new Error(`Falha ao apagar o arquivo do Storage: ${error.message}`);
    }
  }

  public async createSignedUrl(
    path: string,
    expiresInSeconds: number,
    downloadName: string,
  ): Promise<string> {
    const { data, error } = await this.bucket().createSignedUrl(path, expiresInSeconds, {
      download: downloadName,
    });
    if (error) {
      throw new Error(`Falha ao gerar o link de download: ${error.message}`);
    }
    return data.signedUrl;
  }

  private bucket() {
    return this.database.client.storage.from(BUCKET);
  }
}
