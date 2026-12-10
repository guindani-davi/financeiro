import { type Appearance, CardCompetence, ThemeMode } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { Tables, TablesInsert, TablesUpdate } from '../../database/types.js';
import { User } from '../models/user.model.js';

export interface NewUserData {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly hashedPassword: string;
}

export interface AuditStamp {
  readonly at: string;
  readonly by: string | null;
}

@Injectable()
export class UserMapper {
  public toModel(row: Tables<'users'>): User {
    return new User(
      row.id,
      row.name,
      row.email,
      row.hashed_password,
      row.archived_at === null ? null : new Date(row.archived_at),
      {
        mode: row.theme_mode === 'fixed' ? ThemeMode.FIXED : ThemeMode.AUTO,
        lightTheme: row.theme_light,
        darkTheme: row.theme_dark,
        fixedTheme: row.theme_fixed,
      },
      row.card_competence === 'month_before_due'
        ? CardCompetence.MONTH_BEFORE_DUE
        : CardCompetence.DUE_MONTH,
    );
  }

  public toAppearanceUpdate(appearance: Appearance, audit: AuditStamp): TablesUpdate<'users'> {
    return {
      theme_mode: appearance.mode,
      theme_light: appearance.lightTheme,
      theme_dark: appearance.darkTheme,
      theme_fixed: appearance.fixedTheme,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }

  public toInsert(data: NewUserData, audit: AuditStamp): TablesInsert<'users'> {
    return {
      id: data.id,
      name: data.name,
      email: data.email.toLowerCase(),
      hashed_password: data.hashedPassword,
      created_at: audit.at,
      created_by: audit.by,
      updated_at: audit.at,
      updated_by: audit.by,
    };
  }
}
