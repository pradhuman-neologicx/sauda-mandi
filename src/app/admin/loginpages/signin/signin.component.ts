import {
  trigger,
  state,
  style,
  transition,
  animate,
} from '@angular/animations';
import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { JwtService } from 'src/app/core/services/jwt.service';
import { LoginApiResponse, LoginService } from 'src/app/core/services/login.service';
import { ApiService } from 'src/app/core/services/api.service';
import { DataService } from 'src/app/core/services/data.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';
import { NgClass } from '@angular/common';

@Component({
    selector: 'app-signin',
    standalone: true,
    templateUrl: './signin.component.html',
    styleUrls: ['./signin.component.scss'],
    animations: [
        trigger('succesfullyMesaage', [
            state('void', style({
                transform: 'translateX(-30%)',
                opacity: 0,
            })),
            transition(':enter, :leave', [
                animate('0.8s cubic-bezier(0.68, -0.55, 0.27, 1.55)'),
            ]),
        ]),
        trigger('slideIn', [
            state('void', style({
                transform: 'translateX(100%)',
                opacity: 0,
            })),
            transition(':enter', [
                animate('0.5s ease-out', style({
                    transform: 'translateX(0)',
                    opacity: 1,
                })),
            ]),
        ]),
        trigger('fadeSlide', [
            transition(':enter', [
                style({ opacity: 0, transform: 'translateY(12px)' }),
                animate('0.4s ease-out', style({ opacity: 1, transform: 'translateY(0)' })),
            ]),
        ]),
    ],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [FormsModule, ReactiveFormsModule, NgClass, RouterLink]
})
export class SigninComponent implements OnInit {
  private formBuilder = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private apiservice = inject(ApiService);
  private dataService = inject(DataService);
  private jwtService = inject(JwtService);
  private notificationService = inject(NotificationService);
  private loginService = inject(LoginService);
  private cdr = inject(ChangeDetectorRef);

  title = 'Login';

  // ── Forms ──
  signIn!: FormGroup;

  // ── UI state ──
  openSecondsuccess: boolean = false;
  successName: string = '';
  errorMessage: string = '';
  showErrorMessage: boolean = false;
  submitted!: boolean;
  isLoading: boolean = false;
  showPassword: boolean = false;

  ngOnInit(): void {
    this.signIn = this.formBuilder.group({
      email: ['', [Validators.required, Validators.email, Validators.maxLength(191)]],
      password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(128)]],
    });
  }

  // ══════════════════════════════════════════
  // Login
  // ══════════════════════════════════════════
  onLogin() {
    this.errorMessage = '';
    if (this.signIn.valid) {
      this.isLoading = true;
      const { email, password } = this.signIn.value;

      this.loginService
        .AdminLoginapi({ email: email.trim(), password })
        .pipe(
          finalize(() => {
            this.isLoading = false;
            this.cdr.detectChanges();
          }),
        )
        .subscribe({
          next: (res: LoginApiResponse) => {
            this.isLoading = false;
            if (res.status === 200) {
              this.handleLoginSuccess(res);
            } else {
              this.notificationService.show(
                res.message || 'Login failed',
                'error',
              );
              this.errorMessage = res.message || 'Login failed';
            }
            this.cdr.detectChanges();
          },
          error: (err: { message?: string }) => {
            this.isLoading = false;
            this.errorMessage = err?.message || 'Server error occurred';
            this.cdr.detectChanges();
          },
        });
    } else {
      this.notificationService.show('Please fix the errors in the form', 'error');
      this.errorMessage = 'Please fix the errors in the form';
      this.markAllAsTouched();
    }
  }

  handleLoginSuccess(response: LoginApiResponse) {
    this.submitted = true;
    this.successName = 'Login';
    const loginData = response.data;
    if (loginData) {
      this.jwtService.saveLoginSession(loginData);
    }

    if (loginData?.must_change_password === true) {
      this.notificationService.show(
        'Please change your temporary password to continue.',
        'info',
        5000,
      );
    }

    setTimeout(() => {
      this.openSecondsuccess = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.openSecondsuccess = false;
        this.cdr.detectChanges();
        this.router.navigate(['/admin/dashboard']);
      }, 1200);
    }, 100);
  }

  // ── Utility ──
  closeModal() {
    this.openSecondsuccess = false;
  }

  markAllAsTouched() {
    for (const control in this.signIn.controls) {
      if (this.signIn.controls.hasOwnProperty(control)) {
        this.signIn.controls[control].markAsTouched();
      }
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
    return invalid;
  }
}
