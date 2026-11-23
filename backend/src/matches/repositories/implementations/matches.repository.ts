import type { AcceptMatchBody, MatchKind, MatchRef } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { AuditStamp } from '../../../common/models/audit-stamp.js';
import { IDatabaseClient } from '../../../database/clients/i.database.client.js';
import {
  type EntityLabels,
  toDomainException,
} from '../../../database/errors/postgres-error.mapper.js';
import { IMatchesRepository } from '../i.matches.repository.js';

const LABELS: EntityLabels = { definite: 'a sugestão', indefinite: 'uma sugestão' };

@Injectable()
export class MatchesRepository extends IMatchesRepository {
  private readonly database: IDatabaseClient;

  public constructor(database: IDatabaseClient) {
    super();
    this.database = database;
  }

  public async suggestions(viewerId: string): Promise<MatchRef[]> {
    const { data, error } = await this.database.client.rpc('find_match_suggestions', {
      p_viewer_id: viewerId,
    });
    if (error) throw toDomainException(error, LABELS);
    return data.map((row) => ({
      kind: row.kind as MatchKind,
      firstId: row.first_id,
      secondId: row.second_id,
    }));
  }

  public async accept(body: AcceptMatchBody, linkId: string, audit: AuditStamp): Promise<boolean> {
    const { data, error } = await this.database.client.rpc('accept_match', {
      p_kind: body.kind,
      p_first_id: body.firstId,
      p_second_id: body.secondId,
      p_first_updated_at: body.firstUpdatedAt,
      p_second_updated_at: body.secondUpdatedAt,
      p_link_id: linkId,
      p_audit: { at: audit.at, by: audit.by },
    });
    if (error) throw toDomainException(error, LABELS);
    return data === true;
  }

  public async dismiss(
    id: string,
    userId: string,
    kind: MatchKind,
    firstId: string,
    secondId: string,
    at: string,
  ): Promise<void> {
    const { error } = await this.database.client.from('match_dismissals').upsert(
      {
        id,
        user_id: userId,
        kind,
        first_id: firstId,
        second_id: secondId,
        created_at: at,
      },
      { onConflict: 'user_id,kind,first_id,second_id', ignoreDuplicates: true },
    );
    if (error) throw toDomainException(error, LABELS);
  }
}
