import { CardCompetence, type SaveCardCompetenceBody } from '@financeiro/shared';
import { IsEnum } from 'class-validator';

export class SaveCardCompetenceBodyDTO implements SaveCardCompetenceBody {
  @IsEnum(CardCompetence, { message: 'mode: escolha o mês do vencimento ou o anterior' })
  public mode!: CardCompetence;
}
