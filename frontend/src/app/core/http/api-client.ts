import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { ApiResponse } from '@financeiro/shared';
import { map, type Observable } from 'rxjs';

/**
 * Único ponto que usa o HttpClient: prefixo /api e retirada do envelope `{ data, timestamp }`.
 * Os erros chegam como `ApiError` (errorInterceptor).
 */
@Service()
export class ApiClient {
  private static readonly PREFIX = '/api';
  private readonly http = inject(HttpClient);

  public get<T>(path: string): Observable<T> {
    return this.http.get<ApiResponse<T>>(this.url(path)).pipe(map((response) => response.data));
  }

  public post<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http
      .post<ApiResponse<T>>(this.url(path), body)
      .pipe(map((response) => response.data));
  }

  public patch<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .patch<ApiResponse<T>>(this.url(path), body)
      .pipe(map((response) => response.data));
  }

  public put<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .put<ApiResponse<T>>(this.url(path), body)
      .pipe(map((response) => response.data));
  }

  /** Arquivo (ex.: CSV): o corpo como `Blob`, sem o envelope `{ data }`. */
  public getBlob(path: string): Observable<Blob> {
    return this.http.get(this.url(path), { responseType: 'blob' });
  }

  /** DELETE de rotas que respondem 204 (sem corpo). */
  public delete(path: string): Observable<void> {
    return this.http.delete<void>(this.url(path));
  }

  /** Para rotas que respondem 204 (sem corpo). */
  public postWithoutContent(path: string, body: unknown = {}): Observable<void> {
    return this.http.post<void>(this.url(path), body);
  }

  /** PUT de rotas que respondem 204 (sem corpo). */
  public putWithoutContent(path: string, body: unknown): Observable<void> {
    return this.http.put<void>(this.url(path), body);
  }

  private url(path: string): string {
    return `${ApiClient.PREFIX}${path.startsWith('/') ? path : `/${path}`}`;
  }
}
