import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  MastersService,
  WarehouseApiItem,
  WarehouseListParams,
  WarehousePayload,
} from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

type WarehouseSortField = 'name' | 'city' | 'status' | 'createdAt';

interface PartyLookupItem {
  id: number;
  name: string;
}

interface WarehouseViewModel {
  id: number;
  partyId: number;
  partyName: string;
  name: string;
  address: string;
  city: string;
  remarks: string;
  isActive: boolean;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

@Component({
  selector: 'app-warehouse',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    NgxPaginationModule,
    NgSelectModule,
  ],
  templateUrl: './warehouse.component.html',
  styleUrl: './warehouse.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class WarehouseComponent implements OnInit {
  private fb = inject(FormBuilder);
  private mastersService = inject(MastersService);
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  warehouses: WarehouseViewModel[] = [];
  parties: PartyLookupItem[] = [];
  partyFilterOptions: Array<{ label: string; value: number | 'all' }> = [
    { label: 'All Parties', value: 'all' },
  ];

  // Search & Filter controls
  searchTerm = '';
  appliedSearchTerm = '';
  statusFilter: 'all' | 'active' | 'inactive' = 'all';
  appliedStatusFilter: 'all' | 'active' | 'inactive' = 'all';
  partyFilter: number | 'all' = 'all';
  appliedPartyFilter: number | 'all' = 'all';
  showReset = false;

  // Sorting
  sortField: WarehouseSortField | null = null;
  sortAsc = true;

  // Pagination
  page = 1;
  tableSize = 10;
  tableSizes: number[] = [10, 15, 25, 50];
  totalWarehouses = 0;
  showingStart = 0;
  showingEnd = 0;

  // Loading states
  isLoading = false;
  isSubmitting = false;
  isCheckingDeactivation = false;
  isStatusSubmitting = false;

  // Modal 1: Add / Edit Warehouse Modal
  isModalOpen = false;
  isEdit = false;
  selectedWarehouse: WarehouseViewModel | null = null;
  warehouseForm!: FormGroup;
  formError = '';

  // Modal 2: View Warehouse Details Read-Only Modal
  isViewModalOpen = false;
  viewingWarehouse: WarehouseViewModel | null = null;

  // Modal 3: Activate / Deactivate Confirmation Modal
  isStatusModalOpen = false;
  statusTargetWarehouse: WarehouseViewModel | null = null;
  deactivationCheck: {
    canDeactivate: boolean;
    reasons: string[];
  } | null = null;
  statusModalError = '';

  ngOnInit(): void {
    this.initForm();
    this.loadPartyLookups();
    this.loadWarehouses();
  }

  private initForm(): void {
    this.warehouseForm = this.fb.group({
      party_id: [null, [Validators.required]],
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(150),
          Validators.pattern(/^[^<>]*$/),
        ],
      ],
      address: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(500),
        ],
      ],
      city: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(100),
          Validators.pattern(/^[^<>]*$/),
        ],
      ],
      remarks: ['', [Validators.maxLength(500)]],
    });
  }

  private loadPartyLookups(): void {
    this.mastersService
      .getLookups('parties')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const data = res?.data ?? res ?? {};
          const list = Array.isArray(data?.parties) ? data.parties : [];
          this.parties = list.map((p) => ({
            id: Number(p.id),
            name: p.name ?? '',
          }));
          this.partyFilterOptions = [
            { label: 'All Parties', value: 'all' },
            ...this.parties.map((p) => ({ label: p.name, value: p.id })),
          ];
          this.cdr.detectChanges();
        },
        error: () => {
          this.parties = [];
          this.partyFilterOptions = [{ label: 'All Parties', value: 'all' }];
          this.cdr.detectChanges();
        },
      });
  }

  loadWarehouses(): void {
    this.isLoading = true;
    const params: WarehouseListParams = {
      page: this.page,
      per_page: this.tableSize,
    };

    if (this.appliedSearchTerm) {
      params.search = this.appliedSearchTerm;
    }
    if (this.appliedStatusFilter !== 'all') {
      params.status = this.appliedStatusFilter;
    }
    if (this.appliedPartyFilter !== 'all') {
      params.party_id = this.appliedPartyFilter;
    }

    this.mastersService
      .getWarehouses(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const rawList: WarehouseApiItem[] = Array.isArray(res?.data?.items)
            ? res.data.items
            : Array.isArray(res?.data)
              ? res.data
              : Array.isArray(res?.data?.data)
                ? res.data.data
                : [];

          this.warehouses = rawList.map((item) => this.mapWarehouse(item));
          this.applySorting();

          const pagination = res?.data?.pagination ?? res?.meta ?? res?.data?.meta ?? null;
          this.totalWarehouses = Number(
            pagination?.total ?? res?.total ?? this.warehouses.length,
          );
          this.updatePaginationInfo();
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (err: { error?: { message?: string } }) => {
          this.isLoading = false;
          this.warehouses = [];
          this.totalWarehouses = 0;
          this.updatePaginationInfo();
          const msg = err?.error?.message || 'Failed to load warehouses.';
          this.notificationService.show(msg, 'error', 3000);
          this.cdr.detectChanges();
        },
      });
  }

  private mapWarehouse(item: WarehouseApiItem): WarehouseViewModel {
    const partyId = Number(item.party_id ?? item.party?.id ?? 0);
    const partyName =
      item.party?.name ||
      this.parties.find((p) => p.id === partyId)?.name ||
      '—';

    const createdBy =
      typeof item.created_by === 'object' && item.created_by !== null
        ? item.created_by.name
        : item.created_by_name ||
          (item.created_by ? String(item.created_by) : 'System');
    const updatedBy =
      typeof item.updated_by === 'object' && item.updated_by !== null
        ? item.updated_by.name
        : item.updated_by_name ||
          (item.updated_by ? String(item.updated_by) : 'System');

    return {
      id: Number(item.id),
      partyId,
      partyName,
      name: item.name ?? '',
      address: item.address ?? '',
      city: item.city ?? '',
      remarks: item.remarks ?? item.description ?? '',
      isActive: Boolean(item.is_active),
      createdBy,
      updatedBy,
      createdAt: this.formatDate(item.created_at),
      updatedAt: this.formatDate(item.updated_at),
    };
  }

  private formatDate(value?: string): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  // ── Search & Filter Logic ──
  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedStatusFilter = this.statusFilter;
    this.appliedPartyFilter = this.partyFilter;
    this.showReset =
      !!this.appliedSearchTerm ||
      this.appliedStatusFilter !== 'all' ||
      this.appliedPartyFilter !== 'all';
    this.page = 1;
    this.loadWarehouses();
  }

  onStatusFilterChange(): void {
    this.onSearch();
  }

  onPartyFilterChange(value?: number | 'all' | null): void {
    if (value !== undefined) {
      this.partyFilter = value ?? 'all';
    }
    this.onSearch();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.statusFilter = 'all';
    this.appliedStatusFilter = 'all';
    this.partyFilter = 'all';
    this.appliedPartyFilter = 'all';
    this.showReset = false;
    this.page = 1;
    this.loadWarehouses();
  }

  setSort(field: WarehouseSortField): void {
    if (this.sortField === field) {
      this.sortAsc = !this.sortAsc;
    } else {
      this.sortField = field;
      this.sortAsc = true;
    }
    this.applySorting();
  }

  private applySorting(): void {
    if (!this.sortField) return;
    this.warehouses = [...this.warehouses].sort((a, b) => {
      let valA = '';
      let valB = '';

      switch (this.sortField) {
        case 'name':
          valA = a.name.toLowerCase();
          valB = b.name.toLowerCase();
          break;
        case 'city':
          valA = a.city.toLowerCase();
          valB = b.city.toLowerCase();
          break;
        case 'status':
          valA = a.isActive ? 'active' : 'inactive';
          valB = b.isActive ? 'active' : 'inactive';
          break;
        case 'createdAt':
          valA = a.createdAt;
          valB = b.createdAt;
          break;
      }

      if (valA < valB) return this.sortAsc ? -1 : 1;
      if (valA > valB) return this.sortAsc ? 1 : -1;
      return 0;
    });
  }

  private updatePaginationInfo(): void {
    if (this.totalWarehouses === 0 || this.warehouses.length === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
      return;
    }
    this.showingStart = (this.page - 1) * this.tableSize + 1;
    this.showingEnd = Math.min(
      this.showingStart + this.warehouses.length - 1,
      this.totalWarehouses,
    );
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadWarehouses();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.loadWarehouses();
  }

  // ── Create & Edit Warehouse ──
  openAddModal(): void {
    this.isEdit = false;
    this.selectedWarehouse = null;
    this.formError = '';
    this.warehouseForm.reset({
      party_id: null,
      name: '',
      address: '',
      city: '',
      remarks: '',
    });
    this.isModalOpen = true;
  }

  openEditModal(w: WarehouseViewModel): void {
    this.isEdit = true;
    this.selectedWarehouse = w;
    this.formError = '';
    this.warehouseForm.reset({
      party_id: w.partyId || null,
      name: w.name,
      address: w.address,
      city: w.city,
      remarks: w.remarks || '',
    });
    this.isModalOpen = true;

    this.mastersService
      .getWarehouseById(w.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const item = res?.data;
          if (item && this.isModalOpen && this.isEdit && this.selectedWarehouse?.id === w.id) {
            const mapped = this.mapWarehouse(item);
            this.selectedWarehouse = mapped;
            this.warehouseForm.patchValue({
              party_id: mapped.partyId || null,
              name: mapped.name,
              address: mapped.address,
              city: mapped.city,
              remarks: mapped.remarks || '',
            });
            this.cdr.detectChanges();
          }
        },
      });
  }

  closeModal(): void {
    this.isModalOpen = false;
    this.formError = '';
    this.isSubmitting = false;
  }

  submitWarehouse(): void {
    this.formError = '';

    const raw = this.warehouseForm.value;
    this.warehouseForm.patchValue({
      name: typeof raw.name === 'string' ? raw.name.trim() : raw.name,
      address: typeof raw.address === 'string' ? raw.address.trim() : raw.address,
      city: typeof raw.city === 'string' ? raw.city.trim() : raw.city,
      remarks: typeof raw.remarks === 'string' ? raw.remarks.trim() : raw.remarks,
    });

    if (this.warehouseForm.invalid) {
      this.warehouseForm.markAllAsTouched();
      this.formError = 'Please select a Party and fill all mandatory fields correctly.';
      return;
    }

    const val = this.warehouseForm.value;
    const remarksTrimmed = typeof val.remarks === 'string' ? val.remarks.trim() : '';
    const payload: WarehousePayload = {
      party_id: Number(val.party_id),
      name: val.name,
      address: val.address,
      city: val.city,
      remarks: remarksTrimmed ? remarksTrimmed : null,
    };

    this.isSubmitting = true;
    const request$ =
      this.isEdit && this.selectedWarehouse
        ? this.mastersService.updateWarehouse(this.selectedWarehouse.id, payload)
        : this.mastersService.createWarehouse(payload);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        const msg =
          res?.message ||
          (this.isEdit ? 'Warehouse updated successfully.' : 'Warehouse created successfully.');
        this.notificationService.show(msg, 'success', 2500);
        this.closeModal();
        this.loadWarehouses();
        this.cdr.detectChanges();
      },
      error: (err: { error?: { errors?: Record<string, string[]>; message?: string } }) => {
        this.isSubmitting = false;
        this.formError = this.extractApiError(err, 'Failed to save warehouse.');
        this.cdr.detectChanges();
      },
    });
  }

  // ── View Warehouse Details ──
  openViewDetails(w: WarehouseViewModel): void {
    this.viewingWarehouse = w;
    this.isViewModalOpen = true;

    this.mastersService
      .getWarehouseById(w.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const item = res?.data;
          if (item && this.isViewModalOpen && this.viewingWarehouse?.id === w.id) {
            this.viewingWarehouse = this.mapWarehouse(item);
            this.cdr.detectChanges();
          }
        },
      });
  }

  closeViewDetails(): void {
    this.isViewModalOpen = false;
    this.viewingWarehouse = null;
  }

  // ── Status Change Confirmation with Safeguards ──
  promptStatusToggle(w: WarehouseViewModel): void {
    this.statusTargetWarehouse = w;
    this.statusModalError = '';
    this.deactivationCheck = null;
    this.isStatusModalOpen = true;

    if (w.isActive) {
      this.isCheckingDeactivation = true;
      this.mastersService
        .canDeactivateWarehouse(w.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            const data = res?.data ?? res ?? {};
            this.deactivationCheck = {
              canDeactivate: Boolean(data?.allowed ?? true),
              reasons: Array.isArray(data?.reasons) ? data.reasons : [],
            };
            this.isCheckingDeactivation = false;
            this.cdr.detectChanges();
          },
          error: () => {
            this.deactivationCheck = { canDeactivate: true, reasons: [] };
            this.isCheckingDeactivation = false;
            this.cdr.detectChanges();
          },
        });
    }
  }

  closeStatusModal(): void {
    this.isStatusModalOpen = false;
    this.statusTargetWarehouse = null;
    this.deactivationCheck = null;
    this.statusModalError = '';
    this.isCheckingDeactivation = false;
    this.isStatusSubmitting = false;
  }

  confirmStatusToggle(): void {
    if (!this.statusTargetWarehouse) return;

    if (
      this.statusTargetWarehouse.isActive &&
      this.deactivationCheck &&
      !this.deactivationCheck.canDeactivate
    ) {
      this.statusModalError =
        'Deactivation blocked: Clear physical inventory and pending truck fulfilments before deactivating.';
      return;
    }

    const nextState = !this.statusTargetWarehouse.isActive;
    this.isStatusSubmitting = true;
    this.statusModalError = '';

    this.mastersService
      .updateWarehouseStatus(this.statusTargetWarehouse.id, nextState)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.isStatusSubmitting = false;
          const msg =
            res?.message ||
            (nextState ? 'Warehouse activated successfully.' : 'Warehouse deactivated successfully.');
          this.notificationService.show(msg, 'success', 2500);
          this.closeStatusModal();
          this.loadWarehouses();
          this.cdr.detectChanges();
        },
        error: (err: { error?: { errors?: Record<string, string[]>; message?: string } }) => {
          this.isStatusSubmitting = false;
          this.statusModalError = this.extractApiError(err, 'Failed to update warehouse status.');
          this.cdr.detectChanges();
        },
      });
  }

  private extractApiError(err: { error?: { errors?: Record<string, string[]>; message?: string } }, fallback: string): string {
    const errors = err?.error?.errors;
    if (errors && typeof errors === 'object') {
      const firstKey = Object.keys(errors)[0];
      if (firstKey && Array.isArray(errors[firstKey]) && errors[firstKey].length > 0) {
        return errors[firstKey][0];
      }
    }
    return err?.error?.message || fallback;
  }
}
