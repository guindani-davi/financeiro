import { DAISY_THEME_NAMES, type SaveAppearanceBody, ThemeMode } from '@financeiro/shared';
import { IsEnum, IsIn } from 'class-validator';

export class SaveAppearanceBodyDTO implements SaveAppearanceBody {
  @IsEnum(ThemeMode)
  public mode!: ThemeMode;

  @IsIn(DAISY_THEME_NAMES)
  public lightTheme!: string;

  @IsIn(DAISY_THEME_NAMES)
  public darkTheme!: string;

  @IsIn(DAISY_THEME_NAMES)
  public fixedTheme!: string;
}
