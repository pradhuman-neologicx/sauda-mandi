import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiEnvelope, ApiHttpOptions, ApiService } from './api.service';
import { JwtService, SaudaLoginData } from './jwt.service';
import { BehaviorSubject, Observable } from 'rxjs';

export interface LoginApiResponse extends ApiEnvelope<SaudaLoginData> {}

export interface VerifyOtpResponse extends ApiEnvelope<{ reset_token?: string }> {}

interface LegacyErrorPayload {
  status?: number;
  message?: string | Record<string, unknown>;
  errors?: string | Record<string, unknown>;
}

@Injectable({
  providedIn: 'root',
})
export class LoginService {
  private http = inject(HttpClient);
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private approvalStageMessage = new BehaviorSubject('');
  currentApprovalStageMessage = this.approvalStageMessage.asObservable();

  AdminLoginapi(body: { email: string; password: string }): Observable<LoginApiResponse> {
    return this.apiservice.postWithoutHeader<LoginApiResponse>(`auth/login`, body);
  }

  AdminForgetPasswordApi(body: { email: string }): Observable<ApiEnvelope> {
    return this.apiservice.postWithoutHeader(`auth/forgot-password`, body);
  }

  VerifyOTP(body: { email: string; otp: string | number }, headers?: ApiHttpOptions): Observable<VerifyOtpResponse> {
    if (headers) {
      return this.apiservice.post<VerifyOtpResponse>(`auth/verify-otp`, body, headers);
    }
    return this.apiservice.postWithoutHeader<VerifyOtpResponse>(`auth/verify-otp`, body);
  }

  AdminResetPassword(body: unknown): Observable<ApiEnvelope> {
    return this.apiservice.postWithoutHeader(`auth/reset-password`, body);
  }

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  Adminlogout(): Observable<ApiEnvelope> {
    return this.apiservice.post(`auth/logout`, {}, { headers: this.authHeaders() });
  }

  getMe(): Observable<ApiEnvelope> {
    return this.apiservice.get(`auth/me`, { headers: this.authHeaders() });
  }

  changePassword(body: unknown): Observable<ApiEnvelope> {
    return this.apiservice.post(`auth/change-password`, body, { headers: this.authHeaders() });
  }

  showInvite(userId: number | string, token: string): Observable<ApiEnvelope> {
    return this.apiservice.get(`auth/invite/${userId}/${token}`);
  }

  acceptInvite(body: unknown): Observable<ApiEnvelope> {
    return this.apiservice.postWithoutHeader(`auth/invite/accept`, body);
  }

  Emailverify(formData: unknown, headers: ApiHttpOptions): Observable<ApiEnvelope> {
    return this.apiservice.post('auth/login', formData, headers);
  }

  erromessagefunction(error: LegacyErrorPayload): void {
    console.log('Response received:', error);
    const response = error;
    let errorMessage = '';
    if (
      typeof response.message === 'object' &&
      response.message !== null &&
      !Array.isArray(response.message)
    ) {
      errorMessage = JSON.stringify(response.message);
    } else {
      errorMessage = String(response.message ?? '');
    }
    console.log(response);
    if (
      error.status === 422 &&
      error.message &&
      (errorMessage.includes('The selected user id is invalid') ||
        errorMessage.includes('Your account has been deactivated') ||
        errorMessage.includes('Your token has been expired') ||
        errorMessage.includes(
          'Your token has been expired. Please login again.',
        ))
    ) {
      // Log the user out and navigate to sign-in page
      this.jwtService.clearStorage(); // Clear token (implement this method in your JwtService)
      // this.router.navigate(['/sign_in']); // Navigate to home route
      alert(errorMessage); // Show alert with error message
    } else if (error.status === 422 && error.errors) {
      if (
        typeof response.errors === 'object' &&
        response.errors !== null &&
        !Array.isArray(response.errors)
      ) {
        errorMessage = JSON.stringify(response.errors);
      } else {
        errorMessage = String(response.errors ?? '');
      }
      alert(errorMessage); // Show alert with error message
    } else if (error && error.message) {
      // Display error message
      if (!errorMessage.includes('success')) alert(errorMessage);
    }
  }
}
