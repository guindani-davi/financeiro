import type { DomainExceptionCode } from './domain-exception-code.enum.js';

/** Envelope de toda resposta de sucesso da API. */
export interface ApiResponse<T> {
  data: T;
  timestamp: string;
}

/** Corpo de toda resposta de erro da API. */
export interface ApiErrorResponse {
  error: DomainExceptionCode;
  message: string;
  details?: string[];
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
