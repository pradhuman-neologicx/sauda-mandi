import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NgxPaginationModule } from 'ngx-pagination';
import { NgSelectModule } from '@ng-select/ng-select';
import { finalize } from 'rxjs/operators';
import { JwtService } from 'src/app/core/services/jwt.service';
import { MastersService } from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';
import {
  UserApiItem,
  UserPayload,
  UsersService,
} from 'src/app/core/services/users.service';

export interface LookupFirm {
  id: number;
  name: string;
}

export interface UserViewRecord {
  id: number;
  name: string;
  email: string;
  mobile: string;
  role: 'Admin' | 'Operations Executive';
  firms: Array<{ id: number; name: string }>;
  accountStatus: 'Active' | 'Inactive';
  passwordSetupStatus: 'Pending' | 'Completed';
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

@Component({
  selector: 'app-user-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    NgxPaginationModule,
    NgSelectModule,
  ],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class UserManagementComponent implements OnInit {
  private fb = inject(FormBuilder);
  private usersService = inject(UsersService);
  private mastersService = inject(MastersService);
  private jwtService = inject(JwtService);
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);

  // Master lists
  filteredUsers: UserViewRecord[] = [];
  firmsList: LookupFirm[] = [];

  // Currently logged-in user ID & role
  currentLoggedInUserId = 0;
  isOperationsExecutive = false;

  // KPI Metrics
  totalUsers = 0;
  totalAdmins = 0;
  totalOps = 0;
  totalPendingSetup = 0;

  // Search & Filters
  searchTerm = '';
  appliedSearchTerm = '';
  selectedRole: 'All' | 'Admin' | 'Operations Executive' = 'All';
  selectedFirm: 'All' | number = 'All';
  showReset = false;

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  itemsPerPageCount: number = 10;
  showingStart: number = 0;
  showingEnd: number = 0;

  // Add / Edit Form Modal
  isFormModalOpen = false;
  isEditMode = false;
  isSubmitting = false;
  selectedUserId: number | null = null;
  userForm!: FormGroup;
  formError = '';

  // View User Details Modal
  isViewModalOpen = false;
  viewingUser: UserViewRecord | null = null;

  // Status Change Confirmation Modal
  isStatusModalOpen = false;
  isTogglingStatus = false;
  statusTargetUser: UserViewRecord | null = null;
  statusModalError = '';

  ngOnInit(): void {
    this.currentLoggedInUserId = this.jwtService.getpanelUserId();
    const role =
      this.jwtService.getadmiRole() || this.jwtService.getUser()?.role || '';
    this.isOperationsExecutive =
      String(role).trim().toLowerCase() === 'operations executive';
    this.initForm();
    this.loadFirmsLookup();
    this.loadUsers();
  }

  private initForm(): void {
    this.userForm = this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(100),
          Validators.pattern(/^(?=.*[A-Za-z])[A-Za-z\s.'-]+$/),
        ],
      ],
      email: [
        '',
        [Validators.required, Validators.email, Validators.maxLength(191)],
      ],
      mobile: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
      role: [
        {
          value: 'Operations Executive',
          disabled: this.isOperationsExecutive,
        },
        [Validators.required],
      ],
      firmIds: [[], [Validators.required, Validators.minLength(1)]],
    });
  }

  private mapUser(item: UserApiItem): UserViewRecord {
    return {
      id: item.id,
      name: item.name,
      email: item.email,
      mobile: item.mobile,
      role: item.role,
      firms: Array.isArray(item.firms) ? item.firms : [],
      accountStatus: item.status,
      passwordSetupStatus: item.password_setup_status,
      createdAt: item.created_at
        ? new Date(item.created_at).toLocaleString()
        : '—',
      createdBy: item.created_by?.name || 'System',
      updatedAt: item.updated_at
        ? new Date(item.updated_at).toLocaleString()
        : '—',
      updatedBy: item.updated_by?.name || 'System',
    };
  }

  loadFirmsLookup(): void {
    this.mastersService
      .getLookups('firms')
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            this.firmsList = res.data.firms || [];
          }
        },
      });
  }

  loadUsers(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    this.usersService
      .getUsers({
        search: this.appliedSearchTerm,
        role: this.selectedRole === 'All' ? '' : this.selectedRole,
        firm_id: this.selectedFirm === 'All' ? '' : this.selectedFirm,
        page: this.page,
        per_page: perPage,
      })
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const items: UserApiItem[] = res.data.items || [];
            this.filteredUsers = items.map((u) => this.mapUser(u));

            const pagination = res.data.pagination;
            this.totalUsers = pagination?.total ?? this.filteredUsers.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;

            const counters = res.data.counters;
            if (counters) {
              this.totalAdmins = counters.admins ?? 0;
              this.totalOps = counters.ops_executives ?? 0;
              this.totalPendingSetup = counters.pending_setup ?? 0;
            }

            this.updatePaginationCounters();
          }
        },
        error: () => {
          this.filteredUsers = [];
          this.totalUsers = 0;
          this.updatePaginationCounters();
        },
      });
  }

  updatePaginationCounters(): void {
    this.showReset =
      !!this.appliedSearchTerm ||
      this.selectedRole !== 'All' ||
      this.selectedFirm !== 'All';

    if (this.totalUsers === 0 || this.filteredUsers.length === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.showingStart + this.filteredUsers.length - 1,
        this.totalUsers,
      );
    }
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.page = 1;
    this.loadUsers();
  }

  onFilterChange(): void {
    this.page = 1;
    this.loadUsers();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.selectedRole = 'All';
    this.selectedFirm = 'All';
    this.page = 1;
    this.loadUsers();
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadUsers();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.loadUsers();
  }

  // -------------------------------------------------------------
  // Create & Edit User
  // -------------------------------------------------------------
  openAddUserModal(): void {
    this.isEditMode = false;
    this.selectedUserId = null;
    this.formError = '';
    this.loadFirmsLookup();

    this.userForm.reset({
      name: '',
      email: '',
      mobile: '',
      role: 'Operations Executive',
      firmIds: [],
    });
    if (this.isOperationsExecutive) {
      this.userForm.get('role')?.disable({ emitEvent: false });
    } else {
      this.userForm.get('role')?.enable({ emitEvent: false });
    }

    this.isFormModalOpen = true;
  }

  openEditUserModal(user: UserViewRecord): void {
    if (user.id === this.currentLoggedInUserId) {
      this.notificationService.show(
        'You cannot modify your own administrator account through User Management.',
        'error',
        3500,
      );
      return;
    }

    this.isEditMode = true;
    this.selectedUserId = user.id;
    this.formError = '';
    this.loadFirmsLookup();

    this.userForm.reset({
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      firmIds: user.firms.map((f) => f.id),
    });
    if (this.isOperationsExecutive) {
      this.userForm.get('role')?.disable({ emitEvent: false });
    } else {
      this.userForm.get('role')?.enable({ emitEvent: false });
    }
    this.isFormModalOpen = true;

    // Fetch latest user details by ID to prefill edit form
    this.usersService
      .getUserById(user.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const latest = this.mapUser(res.data);
            this.userForm.patchValue({
              name: latest.name,
              email: latest.email,
              mobile: latest.mobile,
              role: latest.role,
              firmIds: latest.firms.map((f) => f.id),
            });
          }
        },
      });
  }

  closeFormModal(): void {
    this.isFormModalOpen = false;
    this.formError = '';
  }

  selectAllFirms(): void {
    const allIds = this.firmsList.map((f) => f.id);
    this.userForm.patchValue({ firmIds: allIds });
  }

  clearAllFirms(): void {
    this.userForm.patchValue({ firmIds: [] });
  }

  submitUserForm(): void {
    this.formError = '';
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      this.formError = 'Please fix the highlighted validation errors.';
      return;
    }

    const formVal = this.userForm.getRawValue();
    const firmIds: number[] = Array.isArray(formVal.firmIds)
      ? formVal.firmIds.map((id: any) => Number(id)).filter((id: number) => id > 0)
      : [];

    if (firmIds.length === 0) {
      this.userForm.get('firmIds')?.markAsTouched();
      this.formError = 'Please select at least one firm.';
      return;
    }

    const effectiveRole: 'Admin' | 'Operations Executive' =
      this.isOperationsExecutive && !this.isEditMode
        ? 'Operations Executive'
        : formVal.role;

    const payload: UserPayload = {
      name: (formVal.name || '').trim(),
      email: (formVal.email || '').trim().toLowerCase(),
      mobile: (formVal.mobile || '').trim(),
      role: effectiveRole,
      firm_ids: firmIds,
    };

    this.isSubmitting = true;
    const request$ =
      this.isEditMode && this.selectedUserId
        ? this.usersService.updateUser(this.selectedUserId, payload)
        : this.usersService.createUser(payload);

    request$
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.isSubmitting = false;
          if (res?.status === 200 || res?.status === 201) {
            this.notificationService.show(
              res.message ||
                (this.isEditMode
                  ? 'User updated successfully'
                  : 'User created successfully'),
              'success',
              3500,
            );
            this.closeFormModal();
            this.cdr.detectChanges();
            this.loadUsers();
          } else {
            this.formError = res?.message || 'Operation failed';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.formError = err?.message || 'Failed to save user';
          this.cdr.detectChanges();
        },
      });
  }

  // -------------------------------------------------------------
  // View User Details (Read-only)
  // -------------------------------------------------------------
  openViewDetails(user: UserViewRecord): void {
    this.viewingUser = user;
    this.isViewModalOpen = true;

    this.usersService
      .getUserById(user.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            this.viewingUser = this.mapUser(res.data);
          }
        },
      });
  }

  closeViewDetails(): void {
    this.viewingUser = null;
    this.isViewModalOpen = false;
  }

  // -------------------------------------------------------------
  // Manage Account Status (Activate/Deactivate)
  // -------------------------------------------------------------
  promptStatusToggle(user: UserViewRecord): void {
    if (user.id === this.currentLoggedInUserId) {
      this.notificationService.show(
        'You cannot deactivate your own logged-in administrator account.',
        'error',
        3500,
      );
      return;
    }

    this.statusTargetUser = user;
    this.statusModalError = '';
    this.isStatusModalOpen = true;
  }

  closeStatusModal(): void {
    this.statusTargetUser = null;
    this.statusModalError = '';
    this.isStatusModalOpen = false;
  }

  confirmToggleStatus(): void {
    if (!this.statusTargetUser) return;

    const target = this.statusTargetUser;
    const nextStatus: 'Active' | 'Inactive' =
      target.accountStatus === 'Active' ? 'Inactive' : 'Active';

    this.isTogglingStatus = true;
    this.usersService
      .updateUserStatus(target.id, nextStatus)
      .pipe(
        finalize(() => {
          this.isTogglingStatus = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.isTogglingStatus = false;
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'User status updated successfully',
              'success',
              3000,
            );
            this.closeStatusModal();
            this.cdr.detectChanges();
            this.loadUsers();
          } else {
            this.statusModalError = res?.message || 'Failed to update status';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isTogglingStatus = false;
          this.statusModalError = err?.message || 'Failed to update status';
          this.cdr.detectChanges();
        },
      });
  }

  // -------------------------------------------------------------
  // Resend Password Setup Invitation
  // -------------------------------------------------------------
  resendInvitation(user: UserViewRecord): void {
    this.usersService
      .resendInvite(user.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'Invitation email sent.',
              'success',
              3500,
            );
          }
        },
      });
  }
}
