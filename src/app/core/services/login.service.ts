import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { JwtService } from './jwt.service';
import { BehaviorSubject, Observable } from 'rxjs';
@Injectable({
  providedIn: 'root',
})
export class LoginService {
  private http = inject(HttpClient);
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private approvalStageMessage = new BehaviorSubject('');
  currentApprovalStageMessage = this.approvalStageMessage.asObservable();

  AdminLoginapi(body: any): Observable<any> {
    return this.apiservice.postWithoutHeader(`auth/login`, body);
  }

  AdminForgetPasswordApi(body: any): Observable<any> {
    return this.apiservice.postWithoutHeader(`auth/forgot-password`, body);
  }

  VerifyOTP(body: any, headers?: any): Observable<any> {
    if (headers) {
      return this.apiservice.post(`auth/verify-otp`, body, headers);
    }
    return this.apiservice.postWithoutHeader(`auth/verify-otp`, body);
  }

  AdminResetPassword(body: any): Observable<any> {
    return this.apiservice.postWithoutHeader(`auth/reset-password`, body);
  }

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  Adminlogout(): Observable<any> {
    return this.apiservice.post(`auth/logout`, {}, { headers: this.authHeaders() });
  }

  getMe(): Observable<any> {
    return this.apiservice.get(`auth/me`, { headers: this.authHeaders() });
  }

  changePassword(body: any): Observable<any> {
    return this.apiservice.post(`auth/change-password`, body, { headers: this.authHeaders() });
  }

  showInvite(userId: number | string, token: string): Observable<any> {
    return this.apiservice.get(`auth/invite/${userId}/${token}`);
  }

  acceptInvite(body: any): Observable<any> {
    return this.apiservice.postWithoutHeader(`auth/invite/accept`, body);
  }

  Emailverify(formData: any, headers: any) {
    return this.apiservice.post('auth/login', formData, headers);
  }

  erromessagefunction(error: any) {
    console.log('Response received:', error);
    var response = error;
    var errorMessage;
    if (
      typeof response.message === 'object' &&
      response.message !== null &&
      !Array.isArray(response.message)
    ) {
      errorMessage = JSON.stringify(response.message);
    } else {
      errorMessage = response.message;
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
        errorMessage = response.errors;
      }
      alert(errorMessage); // Show alert with error message
    } else if (error && error.message) {
      // Display error message
      if (!errorMessage.includes('success')) alert(errorMessage);
    }
  }
}
