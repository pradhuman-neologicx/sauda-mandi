import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, retry } from 'rxjs/operators';
import { JwtService } from './jwt.service';
import { environment } from 'src/environments/environment';
import { Router } from '@angular/router';
import { NotificationService } from './notificationnew.service';

export interface ApiHttpOptions {
  headers?: HttpHeaders | Record<string, string | string[]>;
  params?: HttpParams | Record<string, string | number | boolean | ReadonlyArray<string | number | boolean>>;
  body?: unknown;
  responseType?: 'json' | 'blob' | 'text' | 'arraybuffer';
  observe?: 'body' | 'response';
}

export interface ApiEnvelope<T = unknown> {
  status?: number;
  success?: boolean;
  message?: string;
  data?: T;
  [key: string]: unknown;
}

interface WrappedHttpError extends Error {
  status?: number;
  error?: unknown;
  validationErrors?: Record<string, string[]> | null;
}

@Injectable()
export class ApiService {
  private http = inject(HttpClient);
  private jwtService = inject(JwtService);
  private router = inject(Router);
  private notificationService = inject(NotificationService);


  private formatErrors = (error: unknown) => {
    return throwError(() => error);
  }

  // private formatErrors(error: any) {
  //   const errorMessage = this.handleResponseError(error);
  //   console.log(errorMessage);
  //   return throwError(() => errorMessage);
  // }

  // private handleResponseError(error: any): string {
  //   let errorMessage = '';

  //   if (error.error instanceof ErrorEvent) {
  //     // Client-side error
  //     errorMessage = `Error: ${error.error.message}`;
  //   } else {
  //     // Server-side error
  //     errorMessage = `Error Code: ${error.status}\nMessage: ${error.message}`;

  //     if (
  //       error.status === 422 &&
  //       error.error.message &&
  //       (error.error.message.includes('The selected user id is invalid') ||
  //         error.error.message.includes('Your account has been deactivated') ||
  //         error.error.message.includes('Your token has been expired') ||
  //         error.error.message.includes(
  //           'Your token has been expired. Please login again.'
  //         ))
  //     ) {
  //       // Log user out and redirect to home route if token is expired
  //       this.jwtService.clearStorage(); // Clear token (implement this method in your JwtService)
  //       this.router.navigate(['/sign_in']); // Navigate to home route
  //       alert(error.error.message); // Show alert with error message

  //     } else if (error.error && error.error.message) {
  //       alert(error.error.message); // Show alert with error message
  //     } else {
  //       alert('Something went wrong');
  //     }
  //   }

  //   return errorMessage;
  // }
  // search(term: string) {
  //   if (term === "") {
  //     return of([]);
  //   }
  //   return this.http
  //     .get<[any, any[]]>(
  //       `${environment.api_url}routes?odata?$filter=contains(routeSourceName,` +
  //       `${term}` +
  //       `)`
  //     )
  //     .pipe(map((response: any) => response["routesModel"]));

  // }
  get<T = ApiEnvelope>(path: string, options: ApiHttpOptions = {}): Observable<T> {
    return (this.http
      .get<T>(`${environment.api_url}${path}`, options as { headers?: HttpHeaders; params?: HttpParams }) as Observable<T>)
      .pipe(
        catchError(this.formatErrors),
        catchError(this.handleError)
      );
  }

  put<T = ApiEnvelope>(path: string, body: unknown, options: ApiHttpOptions = {}): Observable<T> {
    return this.http
      .put<T>(`${environment.api_url}${path}`, body, options as { headers?: HttpHeaders; params?: HttpParams })
      .pipe(
        catchError(this.formatErrors),
        retry(1),
        catchError(this.handleError)
      );
  }

  post<T = ApiEnvelope>(path: string, body: unknown, options: ApiHttpOptions = {}): Observable<T> {
    return this.http
      .post<T>(`${environment.api_url}${path}`, body, options as { headers?: HttpHeaders; params?: HttpParams })
      .pipe(
        catchError(this.formatErrors),
        retry(1),
        catchError(this.handleError)
      );
  }

  delete<T = ApiEnvelope>(path: string, options: ApiHttpOptions = {}): Observable<T> {
    return this.http
      .delete<T>(`${environment.api_url}${path}`, options as { headers?: HttpHeaders; params?: HttpParams; body?: unknown })
      .pipe(
        catchError(this.formatErrors),
        retry(1),
        catchError(this.handleError)
      );
  }

  patch<T = ApiEnvelope>(path: string, body: unknown, options: ApiHttpOptions = {}): Observable<T> {
    return this.http
      .patch<T>(`${environment.api_url}${path}`, body, options as { headers?: HttpHeaders; params?: HttpParams })
      .pipe(
        catchError(this.formatErrors),
        retry(1),
        catchError(this.handleError)
      );
  }

  putWithoutHeader<T = ApiEnvelope>(path: string, body: unknown): Observable<T> {
    return this.http
      .put<T>(`${environment.api_url}${path}`, body)
      .pipe(
        catchError(this.formatErrors),
        retry(1),
        catchError(this.handleError)
      );
  }

  postwithoutbody<T = ApiEnvelope>(path: string, headers: HttpHeaders): Observable<T> {
    return this.http
      .post<T>(`${environment.api_url}${path}`, {}, { headers })
      .pipe(
        catchError(this.formatErrors),
        retry(1),
        catchError(this.handleError)
      );
  }

  postWithoutHeader<T = ApiEnvelope>(path: string, body: unknown): Observable<T> {
    return this.http
      .post<T>(`${environment.api_url}${path}`, body)
      .pipe(
        catchError(this.formatErrors),
        retry(1),
        catchError(this.handleError)
      );
  }

  deleteFun<T = ApiEnvelope>(
    path: string,
    options: { headers?: HttpHeaders } = {}
  ): Observable<T> {
    return this.http.delete<T>(`${environment.api_url}${path}`, options).pipe(
      retry(1),
      catchError((error: unknown) => {
        return this.handleError(error);
      })
    );
  }

  handleError = (error: unknown) => {
    let errorMessage = 'An unexpected error occurred';
    const httpError = error as Partial<HttpErrorResponse> & {
      error?: { message?: string; errors?: Record<string, string[]> } | string;
      message?: string;
    };

    // Check if error is an HttpErrorResponse
    if (httpError?.error) {
      if (typeof httpError.error === 'string') {
        errorMessage = httpError.error;
      } else if (httpError.error.message) {
        errorMessage = httpError.error.message;
      }
    } else if (httpError?.message) {
      errorMessage = httpError.message;
    }

    if (httpError?.status === 401) {
      this.jwtService.clearStorage();
      this.router.navigate(['/sign_in']);
    }

    const rawErrors =
      typeof httpError?.error === 'object' && httpError.error !== null
        ? httpError.error.errors
        : undefined;

    if (httpError?.status === 422 && rawErrors) {
      const firstFieldError = Object.values(rawErrors)
        .flat()
        .find((m): m is string => typeof m === 'string' && m.trim().length > 0);
      errorMessage =
        rawErrors['name']?.[0] ||
        rawErrors['email']?.[0] ||
        rawErrors['mobile']?.[0] ||
        rawErrors['input_fields']?.[0] ||
        rawErrors['material_id']?.[0] ||
        firstFieldError ||
        errorMessage;
    }

    this.notificationService.show(errorMessage, 'error');

    const wrappedError: WrappedHttpError = new Error(errorMessage);
    wrappedError.status = httpError?.status;
    wrappedError.error = httpError?.error;
    wrappedError.validationErrors = rawErrors || null;
    return throwError(() => wrappedError);
  }
}
