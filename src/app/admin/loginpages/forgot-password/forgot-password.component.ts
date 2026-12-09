import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiEnvelope } from '../../../core/services/api.service';
import { DataService } from '../../../core/services/data.service';
import { JwtService } from '../../../core/services/jwt.service';
import { LoginService, VerifyOtpResponse } from '../../../core/services/login.service';
import { NotificationService } from '../../../core/services/notificationnew.service';
import { NgClass } from '@angular/common';

@Component({
    selector: 'app-forgot-password',
    standalone: true,
    templateUrl: './forgot-password.component.html',
    styleUrls: ['./forgot-password.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [FormsModule, ReactiveFormsModule, NgClass, RouterLink]
})
export class ForgotPasswordComponent implements OnInit {
  private formBuilder = inject(FormBuilder);
  private router = inject(Router);
  private dataService = inject(DataService);
  private jwtService = inject(JwtService);
  private loginService = inject(LoginService);
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);

  title = 'Forgot Password';
  subtitle = 'Enter your email address to receive a verification OTP';
  Email: string = '';
  activeLink: string = 'Login';
  step: 'email' | 'otp' | 'reset' = 'email';
  isEmailSent: boolean = false;
  resetToken: string = '';
  otp: string = '';
  showPassword = false;
  showConfirmPassword = false;
  isLoading: boolean = false;

  ForgotForm!: FormGroup;
  loginAS!: number;

  ngOnInit() {
    this.ForgotForm = this.formBuilder.group(
      {
        Email: [
          '',
          [Validators.required, Validators.email, Validators.maxLength(191)],
        ],
        OTP: [
          '',
          [
            Validators.required,
            Validators.pattern(/^\d{6}$/),
          ],
        ],
        Password: [
          '',
          [
            Validators.required,
            Validators.minLength(8),
            Validators.maxLength(64),
            Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/),
          ],
        ],
        ConfirmPassword: ['', [Validators.required]],
      },
      { validator: this.passwordMatchValidator },
    );

    // Initially, only Email is required to proceed from step 1
    this.ForgotForm.get('OTP')?.disable();
    this.ForgotForm.get('Password')?.disable();
    this.ForgotForm.get('ConfirmPassword')?.disable();
  }

  passwordMatchValidator(form: FormGroup) {
    const password = form.get('Password')?.value;
    const confirmPassword = form.get('ConfirmPassword')?.value;
    return password === confirmPassword ? null : { mismatch: true };
  }

  openSecondsuccess: boolean = false;
  successName: string = '';
  errorMessage: string = '';
  submitted!: boolean;

  closeModal() {
    this.openSecondsuccess = false;
  }

  onSubmit() {
    if (this.step === 'email') {
      this.ForgetPasswordfun();
    } else if (this.step === 'otp') {
      this.VerifyOtpFun();
    } else {
      this.ResetPasswordfun();
    }
  }

  ForgetPasswordfun() {
    this.errorMessage = '';
    if (this.ForgotForm.get('Email')?.valid) {
      this.isLoading = true;
      const email = this.ForgotForm.get('Email')?.value;

      this.loginService
        .AdminForgetPasswordApi({ email })
        .pipe(
          finalize(() => {
            this.isLoading = false;
            this.cdr.detectChanges();
          }),
        )
        .subscribe(
          (response: ApiEnvelope) => {
            this.errorMessage = '';
            if (response.status === 200) {
              this.notificationService.show(response.message ?? '', 'success', 3000);
              this.isEmailSent = true;
              this.step = 'otp';
              this.title = 'Verify OTP';
              this.subtitle =
                'We have sent a 6-digit verification code to ' + email;

              this.ForgotForm.get('OTP')?.enable();
            } else {
              this.errorMessage = response.message || 'Something went wrong';
              this.notificationService.show(this.errorMessage, 'error', 3000);
              this.submitted = false;
            }
          },
          (error) => {
            this.errorMessage =
              error?.error?.message || error?.message || 'Something went wrong';
          },
        );
    } else {
      this.ForgotForm.get('Email')?.markAsTouched();
      this.errorMessage = 'Please enter a valid email address';
      this.notificationService.show(this.errorMessage, 'error', 3000);
    }
  }

  VerifyOtpFun() {
    this.errorMessage = '';
    const otpControl = this.ForgotForm.get('OTP');
    if (otpControl?.valid) {
      this.isLoading = true;
      const email = this.ForgotForm.get('Email')?.value;
      const otp = otpControl.value;

      this.loginService
        .VerifyOTP({ email, otp })
        .pipe(
          finalize(() => {
            this.isLoading = false;
            this.cdr.detectChanges();
          }),
        )
        .subscribe(
          (verifyRes: VerifyOtpResponse) => {
            const reset_token = verifyRes?.data?.reset_token;
            if (verifyRes.status === 200 && reset_token) {
              this.resetToken = reset_token;
              this.notificationService.show(
                verifyRes.message || 'OTP verified successfully',
                'success',
                3000,
              );
              this.step = 'reset';
              this.title = 'Reset Password';
              this.subtitle = 'Create a strong new password for your account';

              otpControl.disable();
              this.ForgotForm.get('Password')?.enable();
              this.ForgotForm.get('ConfirmPassword')?.enable();
            } else {
              this.errorMessage =
                verifyRes?.message || 'OTP verification failed';
              this.notificationService.show(this.errorMessage, 'error', 3000);
            }
          },
          (error) => {
            this.errorMessage =
              error?.error?.message ||
              error?.message ||
              'OTP verification failed';
          },
        );
    } else {
      otpControl?.markAsTouched();
      this.errorMessage = 'Please enter a valid 6-digit OTP';
      this.notificationService.show(this.errorMessage, 'error', 3000);
    }
  }

  ResetPasswordfun() {
    this.errorMessage = '';
    if (this.ForgotForm.valid && this.resetToken) {
      this.isLoading = true;
      const email = this.ForgotForm.get('Email')?.value;
      const password = this.ForgotForm.get('Password')?.value;
      const password_confirmation =
        this.ForgotForm.get('ConfirmPassword')?.value;

      this.loginService
        .AdminResetPassword({
          email,
          reset_token: this.resetToken,
          password,
          password_confirmation,
        })
        .pipe(
          finalize(() => {
            this.isLoading = false;
            this.cdr.detectChanges();
          }),
        )
        .subscribe(
          (response: ApiEnvelope) => {
            if (response.status === 200) {
              this.notificationService.show(response.message ?? '', 'success', 3000);
              this.router.navigate(['/sign_in']);
            } else {
              this.errorMessage = response.message || 'Reset failed';
              this.notificationService.show(this.errorMessage, 'error', 3000);
              this.submitted = false;
            }
          },
          (error) => {
            this.errorMessage =
              error?.error?.message || error?.message || 'Reset failed';
          },
        );
    } else {
      this.ForgotForm.markAllAsTouched();
      if (this.ForgotForm.errors?.['mismatch']) {
        this.errorMessage = 'Passwords do not match';
      } else {
        this.errorMessage = 'Please fill all fields correctly';
      }
      this.notificationService.show(this.errorMessage, 'error', 3000);
    }
  }

  findInvalidControls(formName: FormGroup) {
    const invalid = [];
    const controls = formName.controls;
    for (const name in controls) {
      if (controls[name].invalid) {
        invalid.push(name);
      }
    }
    console.log(invalid);
    return invalid;
  }
}
