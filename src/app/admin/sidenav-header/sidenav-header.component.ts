import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnInit,
  ChangeDetectionStrategy,
  input,
  output,
  OnDestroy,
  inject,
} from '@angular/core';
import { finalize } from 'rxjs/operators';
import { Router, RouterLink } from '@angular/router';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { JwtService } from 'src/app/core/services/jwt.service';
import { ApiService } from 'src/app/core/services/api.service';
import { LoginService } from 'src/app/core/services/login.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import {
  UpperCasePipe,
  SlicePipe,
  DatePipe,
  NgOptimizedImage,
} from '@angular/common';

interface Notification {
  id: string;
  data: {
    booking_id: string;
    member_name: string;
    asset_name: string;
    message: string;
    type: string;
  };
  read_at: string | null;
  created_at: string;
}

@Component({
  selector: 'app-sidenav-header',
  standalone: true,
  templateUrl: './sidenav-header.component.html',
  styleUrl: './sidenav-header.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    MatIconButton,
    MatIcon,
    RouterLink,
    FormsModule,
    ReactiveFormsModule,
    UpperCasePipe,
    SlicePipe,
    DatePipe,
    NgOptimizedImage,
  ],
  host: {
    '(document:click)': 'onClick($event)',
  },
})
export class SidenavHeaderComponent implements OnInit, OnDestroy {
  private elementRef = inject(ElementRef);
  private router = inject(Router);
  private formBuilder = inject(FormBuilder);
  private jwtService = inject(JwtService);
  private apiService = inject(ApiService);
  private loginService = inject(LoginService);
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);

  readonly isMobile = input<boolean>(false);
  readonly toggleCollapsed = output<void>();
  searchQuery: string = '';

  notifications: Notification[] = [];
  private pollInterval: ReturnType<typeof setInterval> | undefined;

  fetchNotifications() {
    // this.apiService.get('admin/notifications').subscribe({
    //   next: (res: any) => {
    //     if (res.status === 200) {
    //       this.notifications = res.data;
    //     }
    //   },
    //   error: (err: any) => console.error('Failed to fetch notifications'),
    // });

    // Mock Notifications Data (JP-BROCKERS ERP)
    this.notifications = [
      {
        id: 'uuid-1',
        data: {
          booking_id: 'SD-2026-004',
          member_name: 'Shree Ganesh Agro Mills',
          asset_name: '50 QTL Wheat (Lokwan)',
          message: 'New Sauda contract created',
          type: 'sauda',
        },
        read_at: null,
        created_at: new Date(
          new Date().getTime() - 1000 * 60 * 12,
        ).toISOString(),
      },
      {
        id: 'uuid-2',
        data: {
          booking_id: 'TRK-2026-103',
          member_name: 'RJ-14-GH-4821',
          asset_name: '25 QTL Mustard Seed',
          message: 'Truck dispatched against SD-2026-002',
          type: 'truck',
        },
        read_at: null,
        created_at: new Date(
          new Date().getTime() - 1000 * 60 * 60 * 2,
        ).toISOString(),
      },
    ];
  }

  markAsRead(uuid: string, event: Event) {
    event.stopPropagation();
    // this.apiService.post(`admin/notifications/${uuid}/read`, {}).subscribe({
    //   next: (res: any) => {
    //     if (res.status === 200) {
    //       this.notifications = this.notifications.filter((n) => n.id !== uuid);
    //       this.isMenuOpen = false;
    //     }
    //   },
    //   error: (err: any) => console.error('Failed to mark notification as read'),
    // });

    // Mock Action
    this.notifications = this.notifications.filter((n) => n.id !== uuid);
    if (this.notifications.length === 0) this.isMenuOpen = false;
    this.notificationService.show(
      'Notification marked as read (Mock)',
      'success',
      2000,
    );
  }

  clearNotifications() {
    // this.apiService.post('admin/notifications/read-all', {}).subscribe({
    //   next: (res: any) => {
    //     if (res.status === 200) {
    //       this.notifications = [];
    //       this.isMenuOpen = false;
    //     }
    //   },
    //   error: (err: any) => console.error('Failed to clear notifications'),
    // });

    // Mock Action
    this.notifications = [];
    this.isMenuOpen = false;
    this.notificationService.show(
      'All notifications cleared (Mock)',
      'success',
      2000,
    );
  }

  clearSearch(): void {
    this.searchQuery = '';
  }

  onInputChange(): void {
    // Add any additional logic if needed
  }

  isMenuOpen: boolean = false;
  isProfileOpen: boolean = false;

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
    if (this.isMenuOpen) {
      this.isProfileOpen = false; // Close profile if menu is opened
    }
  }

  profile() {
    this.isProfileOpen = !this.isProfileOpen;
    if (this.isProfileOpen) {
      this.isMenuOpen = false; // Close menu if profile is opened
    }
  }

  closeMenu() {
    this.isMenuOpen = false;
    this.isProfileOpen = false;
  }

  onClick(event: Event) {
    if (!this.elementRef.nativeElement.contains(event.target)) {
      this.closeMenu();
    }
  }
  userId: number = 0;
  adminName: string = '';
  isLoggedIn: boolean = false;

  isChangePasswordOpen: boolean = false;
  isChangingPassword: boolean = false;
  showCurrentPassword: boolean = false;
  showNewPassword: boolean = false;
  showConfirmPassword: boolean = false;
  changePasswordError: string = '';
  changePasswordForm!: FormGroup;

  ngOnInit() {
    this.userId = this.jwtService.getpanelUserId();
    this.adminName = this.jwtService.getadminame() as string;
    this.isLoggedIn = this.jwtService.getisLoggedIn();

    this.changePasswordForm = this.formBuilder.group(
      {
        current_password: ['', [Validators.required, Validators.maxLength(128)]],
        password: [
          '',
          [
            Validators.required,
            Validators.minLength(8),
            Validators.maxLength(64),
            Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/),
          ],
        ],
        password_confirmation: ['', [Validators.required]],
      },
      { validators: this.passwordMatchValidator },
    );

    this.fetchNotifications();

    // this.pollInterval = setInterval(() => {
    //   this.fetchNotifications();
    // }, 300000);
  }

  passwordMatchValidator(control: AbstractControl) {
    const current = control.get('current_password')?.value;
    const password = control.get('password')?.value;
    const confirmPassword = control.get('password_confirmation')?.value;
    const errors: Record<string, boolean> = {};
    if (current && password && current === password) {
      errors['sameAsCurrent'] = true;
    }
    if (password !== confirmPassword) {
      errors['mismatch'] = true;
    }
    return Object.keys(errors).length ? errors : null;
  }

  openChangePasswordModal() {
    this.isProfileOpen = false;
    this.changePasswordError = '';
    this.changePasswordForm.reset();
    this.showCurrentPassword = false;
    this.showNewPassword = false;
    this.showConfirmPassword = false;
    this.isChangePasswordOpen = true;
  }

  closeChangePasswordModal() {
    this.isChangePasswordOpen = false;
    this.changePasswordError = '';
  }

  submitChangePassword() {
    this.changePasswordError = '';
    if (this.changePasswordForm.invalid) {
      this.changePasswordForm.markAllAsTouched();
      this.changePasswordError = this.changePasswordForm.errors?.['sameAsCurrent']
        ? 'New password must be different from current password'
        : this.changePasswordForm.errors?.['mismatch']
          ? 'Passwords do not match'
          : 'Please fill all fields correctly';
      return;
    }

    this.isChangingPassword = true;
    this.loginService
      .changePassword(this.changePasswordForm.value)
      .pipe(
        finalize(() => {
          this.isChangingPassword = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res) => {
          if (res?.status === 200) {
            this.closeChangePasswordModal();
            this.jwtService.clearStorage();
            this.isLoggedIn = false;
            this.notificationService.show(
              res.message ||
                'Password changed successfully. Please sign in again.',
              'success',
              3000,
            );
            this.router.navigate(['/sign_in'], { replaceUrl: true });
          } else {
            this.changePasswordError =
              res?.message || 'Failed to change password';
          }
        },
        error: (err: { error?: { message?: string }; message?: string }) => {
          this.changePasswordError =
            err?.error?.message || err?.message || 'Failed to change password';
        },
      });
  }

  ngOnDestroy() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  // logout() {
  //   this.jwtService.clearStorage();
  //   this.router.navigate(["/sign_in"]);
  // }
  errorMessage: string = '';
  showErrorMessage: boolean = false;
  submitted!: boolean;
  openSecondsuccess: boolean = false;
  successName: string = '';

  logout() {
    this.loginService.Adminlogout().subscribe({
      next: (response) => {
        if (response?.status === 200 || response?.status === 204) {
          this.jwtService.clearStorage();
          this.isLoggedIn = false;
          this.router.navigate(['/sign_in'], { replaceUrl: true });
          this.notificationService.show(
            response.message || 'Logged out successfully',
            'success',
            3000,
          );
        } else {
          this.errorMessage = response?.message || 'Logout failed';
        }
      },
      error: (err: { message?: string }) => {
        // Even on error, it's safer to clear storage and logout
        this.jwtService.clearStorage();
        this.isLoggedIn = false;
        this.router.navigate(['/sign_in'], { replaceUrl: true });
        this.notificationService.show(err?.message || 'Logout failed', 'error', 2000);
      },
    });
  }
}
