import {
  type CompletePasswordResetBody,
  type LoginBody,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type StartPasswordResetBody,
} from '@financeiro/shared';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

export class LoginBodyDTO implements LoginBody {
  @IsEmail()
  @MaxLength(254)
  public email!: LoginBody['email'];

  @IsString()
  @Length(1, PASSWORD_MAX_LENGTH)
  public password!: LoginBody['password'];
}

export class StartPasswordResetBodyDTO implements StartPasswordResetBody {
  @IsEmail()
  @MaxLength(254)
  public email!: StartPasswordResetBody['email'];
}

export class CompletePasswordResetBodyDTO implements CompletePasswordResetBody {
  /** 32 bytes em base64url = 43 caracteres. */
  @IsString()
  @Length(43, 43)
  public token!: CompletePasswordResetBody['token'];

  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  public newPassword!: CompletePasswordResetBody['newPassword'];
}
