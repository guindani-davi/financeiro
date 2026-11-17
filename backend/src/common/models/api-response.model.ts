import type { ApiErrorResponse, ApiResponse, DomainExceptionCode } from '@financeiro/shared';

export class ApiResponseModel<T> implements ApiResponse<T> {
  private constructor(
    public readonly data: T,
    public readonly timestamp: string,
  ) {}

  public static success<T>(data: T, timestamp: string): ApiResponseModel<T> {
    return new ApiResponseModel(data, timestamp);
  }
}

export class ApiErrorResponseModel implements ApiErrorResponse {
  public readonly details?: string[];

  private constructor(
    public readonly error: DomainExceptionCode,
    public readonly message: string,
    details: readonly string[],
    public readonly timestamp: string,
  ) {
    if (details.length > 0) {
      this.details = [...details];
    }
  }

  public static create(
    error: DomainExceptionCode,
    message: string,
    details: readonly string[],
    timestamp: string,
  ): ApiErrorResponseModel {
    return new ApiErrorResponseModel(error, message, details, timestamp);
  }
}
