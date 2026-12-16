import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NgxPaginationModule } from 'ngx-pagination';
import { finalize } from 'rxjs/operators';
import {
  FirmApiItem,
  FirmPayload,
  MastersService,
} from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

interface FirmViewRecord {
  id: number;
  name: string;
  email: string;
  whatsappNumber: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgxPaginationModule],
  selector: 'app-firm-management',
  styleUrl: './firm-management.component.scss',
  templateUrl: './firm-management.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FirmManagementComponent implements OnInit {
  private fb = inject(FormBuilder);
  private mastersService = inject(MastersService);
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);

  filteredFirms: FirmViewRecord[] = [];
  totalFirms = 0;

  searchTerm = '';
  statusFilter: 'All' | 'Active' | 'Inactive' = 'All';
  appliedSearchTerm = '';
  appliedStatusFilter: 'All' | 'Active' | 'Inactive' = 'All';
  showReset = false;

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  itemsPerPageCount: number = 10;
  showingStart: number = 0;
  showingEnd: number = 0;

  isFormOpen = false;
  isEditMode = false;
  isSubmitting = false;
  selectedFirm: FirmViewRecord | null = null;
  firmForm!: FormGroup;
  formError = '';

  isViewOpen = false;
  viewingFirm: FirmViewRecord | null = null;

  ngOnInit(): void {
    this.firmForm = this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(150),
          Validators.pattern(/^(?=.*[A-Za-z])[A-Za-z0-9\s.'&-]+$/),
        ],
      ],
      email: [
        '',
        [
          Validators.email,
          Validators.pattern(
            /^$|^(?!.*\.\.)[a-zA-Z0-9](?:[a-zA-Z0-9._%+-]*[a-zA-Z0-9])?@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/,
          ),
          Validators.maxLength(191),
        ],
      ],
      whatsappNumber: ['', [Validators.pattern(/^([6-9]\d{9})?$/)]],
    });

    this.loadFirms();
  }

  private mapFirm(item: FirmApiItem): FirmViewRecord {
    return {
      id: item.id,
      name: item.name,
      email: item.email || '',
      whatsappNumber: item.whatsapp_number || '',
      isActive: Boolean(item.is_active),
      createdAt: item.created_at
        ? new Date(item.created_at).toLocaleString()
        : '—',
      updatedAt: item.updated_at
        ? new Date(item.updated_at).toLocaleString()
        : '—',
    };
  }

  loadFirms(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    const statusParam =
      this.appliedStatusFilter === 'Active'
        ? 'active'
        : this.appliedStatusFilter === 'Inactive'
          ? 'inactive'
          : '';

    this.mastersService
      .getFirms({
        search: this.appliedSearchTerm,
        status: statusParam,
        page: this.page,
        per_page: perPage,
      })
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res) => {
          if (res?.status === 200 && res?.data) {
            const items: FirmApiItem[] = res.data.items || [];
            this.filteredFirms = items.map((item) => this.mapFirm(item));
            const pagination = res.data.pagination;
            this.totalFirms = pagination?.total ?? this.filteredFirms.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;
            this.updatePaginationCounters();
          }
        },
        error: () => {
          this.filteredFirms = [];
          this.totalFirms = 0;
          this.updatePaginationCounters();
        },
      });
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedStatusFilter = this.statusFilter;
    this.showReset =
      this.appliedSearchTerm.length > 0 || this.appliedStatusFilter !== 'All';
    this.page = 1;
    this.loadFirms();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.statusFilter = 'All';
    this.appliedSearchTerm = '';
    this.appliedStatusFilter = 'All';
    this.showReset = false;
    this.page = 1;
    this.loadFirms();
  }

  updatePaginationCounters(): void {
    if (this.totalFirms === 0 || this.filteredFirms.length === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.showingStart + this.filteredFirms.length - 1,
        this.totalFirms,
      );
    }
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadFirms();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.loadFirms();
  }

  openAddModal(): void {
    this.isEditMode = false;
    this.selectedFirm = null;
    this.formError = '';
    this.firmForm.reset({ name: '', email: '', whatsappNumber: '' });
    this.isFormOpen = true;
  }

  openEditModal(firm: FirmViewRecord): void {
    this.isEditMode = true;
    this.selectedFirm = firm;
    this.formError = '';
    this.firmForm.reset({
      name: firm.name,
      email: firm.email || '',
      whatsappNumber: firm.whatsappNumber || '',
    });
    this.isFormOpen = true;

    this.mastersService
      .getFirmById(firm.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res) => {
          if (res?.status === 200 && res?.data) {
            const latest = this.mapFirm(res.data);
            this.selectedFirm = latest;
            this.firmForm.patchValue({
              name: latest.name,
              email: latest.email || '',
              whatsappNumber: latest.whatsappNumber || '',
            });
          }
        },
      });
  }

  openViewModal(firm: FirmViewRecord): void {
    this.viewingFirm = firm;
    this.isViewOpen = true;

    this.mastersService
      .getFirmById(firm.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res) => {
          if (res?.status === 200 && res?.data) {
            this.viewingFirm = this.mapFirm(res.data);
          }
        },
      });
  }

  closeViewModal(): void {
    this.isViewOpen = false;
    this.viewingFirm = null;
  }

  editFromView(): void {
    if (this.viewingFirm) {
      const firm = this.viewingFirm;
      this.closeViewModal();
      this.openEditModal(firm);
    }
  }

  closeModal(): void {
    this.isFormOpen = false;
    this.selectedFirm = null;
    this.formError = '';
  }

  submitFirmForm(): void {
    this.formError = '';
    if (this.firmForm.invalid) {
      this.firmForm.markAllAsTouched();
      this.formError = 'Please check required fields and valid formats.';
      return;
    }

    const { name, email, whatsappNumber } = this.firmForm.value;
    const trimmedEmail = (email || '').trim();
    const trimmedWhatsapp = (whatsappNumber || '').trim();
    const payload: FirmPayload = {
      name: (name || '').trim(),
      email: trimmedEmail || null,
      whatsapp_number: trimmedWhatsapp || null,
    };

    this.isSubmitting = true;
    const request$ =
      this.isEditMode && this.selectedFirm
        ? this.mastersService.updateFirm(this.selectedFirm.id, payload)
        : this.mastersService.createFirm(payload);

    request$
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res) => {
          this.isSubmitting = false;
          if (res?.status === 200 || res?.status === 201) {
            this.notificationService.show(
              res.message ||
                (this.isEditMode
                  ? 'Firm updated successfully'
                  : 'Firm created successfully'),
              'success',
              3000,
            );
            this.closeModal();
            this.cdr.detectChanges();
            this.loadFirms();
          } else {
            this.formError = res?.message || 'Operation failed';
            this.cdr.detectChanges();
          }
        },
        error: (err: { message?: string }) => {
          this.isSubmitting = false;
          this.formError = err?.message || 'Failed to save firm';
          this.cdr.detectChanges();
        },
      });
  }

  toggleStatus(firm: FirmViewRecord): void {
    const nextStatus = !firm.isActive;
    this.mastersService
      .updateFirmStatus(firm.id, nextStatus)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'Firm status updated',
              'success',
              2500,
            );
            this.loadFirms();
          }
        },
      });
  }
}
