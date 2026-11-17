import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { type Observable, map } from 'rxjs';
import { IClock } from '../../../clock/i.clock.js';
import { ApiResponseModel } from '../../models/api-response.model.js';

/** Envolve toda resposta de sucesso em `{ data, timestamp }`. Arquivos e 204 passam direto. */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponseModel<T> | T> {
  private readonly clock: IClock;

  public constructor(clock: IClock) {
    this.clock = clock;
  }

  public intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponseModel<T> | T> {
    return next
      .handle()
      .pipe(
        map((data) =>
          data instanceof StreamableFile || data === undefined
            ? data
            : ApiResponseModel.success(data, this.clock.nowIso()),
        ),
      );
  }
}
