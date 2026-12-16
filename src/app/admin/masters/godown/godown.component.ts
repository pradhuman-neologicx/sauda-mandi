import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgxPaginationModule } from 'ngx-pagination';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  GodownApiItem,
  GodownChamberApiItem,
  GodownPayload,
  MastersService,
} from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

type GodownSortField = 'warehouse' | 'name' | 'chambers' | 'stacks' | 'status';

interface WarehouseLookupOption {
  id: number;
  name: string;
  city?: string | null;
  address?: string | null;
  party_id?: number | null;
  party?: { id: number; name: string } | null;
  is_active: boolean;
}

interface GodownChamberView {
  id?: number;
  name: string;
  capacityQtl: number | null;
  stackNumbers: string[];
}

interface GodownViewModel {
  id: number;
  warehouseId: number;
  warehouseName: string;
  warehouseCity: string;
  warehouseAddress: string;
  partyName: string;
  name: string;
  supervisor: string;
  supervisorPhone: string;
  capacityQtl: number | null;
  remarks: string;
  chambers: GodownChamberView[];
  isActive: boolean;
}

interface EditableChamber {
  localKey: string;
  id?: number;
  name: string;
  capacityQtl: number | null;
  stackNumbers: string[];
  newStackInput: string;
}

interface GodownFormErrors {
  warehouse_id?: string;
  name?: string;
  capacity_qtl?: string;
  remarks?: string;
  chambers?: string;
}

interface ChamberFieldError {
  name?: string;
  capacity_qtl?: string;
  stack_numbers?: string;
}

@Component({
  selector: 'app-godown',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxPaginationModule],
  templateUrl: './godown.component.html',
  styleUrl: './godown.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class GodownComponent implements OnInit {
  private mastersService = inject(MastersService);
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  warehouses: WarehouseLookupOption[] = [];
  godowns: GodownViewModel[] = [];
  filteredGodowns: GodownViewModel[] = [];

  // Loading states
  isLoading = false;
  isSaving = false;
  isModalLoading = false;

  // Filter & Search Controls
  searchTerm = '';
  appliedSearchTerm = '';
  warehouseFilter = 'all';
  appliedWarehouseFilter = 'all';
  statusFilter: 'all' | 'Active' | 'Inactive' = 'all';
  appliedStatusFilter = 'all';
  showReset = false;

  // Sorting
  sortField: GodownSortField | null = null;
  sortAsc = true;

  // Pagination
  page = 1;
  totalGodowns = 0;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  // Modal 1: Add / Edit Godown Modal
  isModalOpen = false;
  isEdit = false;
  editingGodownId: number | null = null;
  modalError = '';
  formSubmitted = false;
  formErrors: GodownFormErrors = {};
  chamberErrors: ChamberFieldError[] = [];

  // Form State
  formWarehouseId: number | '' = '';
  formName = '';
  formCapacityQtl: number | null = null;
  formRemarks = '';
  formChambers: EditableChamber[] = [];

  // Modal 2: View Details Modal
  isViewModalOpen = false;
  viewingGodown: GodownViewModel | null = null;

  private chamberSeq = 0;

  ngOnInit(): void {
    this.loadWarehouses();
    this.loadGodowns();
  }

  // ── API Data Loading ──

  loadWarehouses(): void {
    this.mastersService
      .getLookups('warehouses')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const list = res?.data?.warehouses ?? res?.warehouses ?? [];
          this.warehouses = Array.isArray(list)
            ? list.map((w) => ({
                id: Number(w.id),
                name: w.name ?? '',
                city: w.city ?? null,
                address: w.address ?? null,
                party_id: w.party_id ?? null,
                party: w.party ?? null,
                is_active: w.is_active !== false,
              }))
            : [];
          if (this.godowns.length > 0) {
            this.godowns = this.godowns.map((g) => {
              const whLookup = this.warehouses.find((w) => w.id === g.warehouseId);
              if (!whLookup) return g;
              return {
                ...g,
                warehouseName: g.warehouseName !== '—' ? g.warehouseName : whLookup.name || '—',
                warehouseCity: g.warehouseCity || whLookup.city || '',
                warehouseAddress: g.warehouseAddress || whLookup.address || '',
                partyName: g.partyName !== '—' ? g.partyName : whLookup.party?.name || '—',
              };
            });
            this.applySorting();
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.warehouses = [];
          this.cdr.detectChanges();
        },
      });
  }

  loadGodowns(): void {
    this.isLoading = true;
    const statusParam =
      this.appliedStatusFilter === 'Active'
        ? 'active'
        : this.appliedStatusFilter === 'Inactive'
          ? 'inactive'
          : undefined;

    this.mastersService
      .getGodowns({
        search: this.appliedSearchTerm || undefined,
        status: statusParam,
        warehouse_id:
          this.appliedWarehouseFilter !== 'all' ? this.appliedWarehouseFilter : undefined,
        page: this.page,
        per_page: this.tableSize === 'all' ? 1000 : this.tableSize,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const rawItems =
            res?.data?.items ??
            res?.data?.data ??
            (Array.isArray(res?.data) ? (res.data as GodownApiItem[]) : []);
          const items = Array.isArray(rawItems) ? rawItems : [];
          this.godowns = items.map((item) => this.mapApiToView(item));
          this.totalGodowns =
            res?.data?.pagination?.total ??
            res?.meta?.total ??
            res?.total ??
            this.godowns.length;
          this.applySorting();
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.isLoading = false;
          const msg = err?.error?.message || 'Failed to load godowns.';
          this.notificationService.show(msg, 'error', 3500);
          this.cdr.detectChanges();
        },
      });
  }

  private mapApiToView(item: GodownApiItem): GodownViewModel {
    const whLookup = this.warehouses.find((w) => w.id === Number(item.warehouse_id));
    const warehouseName = item.warehouse?.name || whLookup?.name || '—';
    const warehouseCity = item.warehouse?.city || whLookup?.city || '';
    const warehouseAddress = item.warehouse?.address || whLookup?.address || '';
    const partyName =
      item.warehouse?.party?.name || whLookup?.party?.name || '—';

    const chambers: GodownChamberView[] = Array.isArray(item.chambers)
      ? item.chambers.map((c: GodownChamberApiItem) => ({
          id: c.id,
          name: c.name,
          capacityQtl: c.capacity_qtl !== undefined && c.capacity_qtl !== null ? Number(c.capacity_qtl) : null,
          stackNumbers: Array.isArray(c.stacks)
            ? c.stacks.map((s) => s.stack_no).filter((s) => !!s)
            : Array.isArray(c.stack_numbers)
              ? c.stack_numbers.filter((s) => !!s)
              : [],
        }))
      : [];

    return {
      id: Number(item.id),
      warehouseId: Number(item.warehouse_id),
      warehouseName,
      warehouseCity,
      warehouseAddress,
      partyName,
      name: item.name || '',
      supervisor: item.supervisor || '',
      supervisorPhone: item.supervisor_phone || '',
      capacityQtl:
        item.capacity_qtl !== undefined && item.capacity_qtl !== null
          ? Number(item.capacity_qtl)
          : null,
      remarks: item.remarks || '',
      chambers,
      isActive: Boolean(item.is_active),
    };
  }

  // ── Filters, Search & Sorting ──

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedWarehouseFilter = this.warehouseFilter;
    this.appliedStatusFilter = this.statusFilter;
    this.showReset =
      !!this.appliedSearchTerm ||
      this.appliedWarehouseFilter !== 'all' ||
      this.appliedStatusFilter !== 'all';
    this.page = 1;
    this.loadGodowns();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.warehouseFilter = 'all';
    this.appliedWarehouseFilter = 'all';
    this.statusFilter = 'all';
    this.appliedStatusFilter = 'all';
    this.showReset = false;
    this.page = 1;
    this.loadGodowns();
  }

  onPageChange(newPage: number): void {
    this.page = newPage;
    this.loadGodowns();
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadGodowns();
  }

  setSort(field: GodownSortField): void {
    if (this.sortField === field) {
      this.sortAsc = !this.sortAsc;
    } else {
      this.sortField = field;
      this.sortAsc = true;
    }
    this.applySorting();
  }

  private applySorting(): void {
    if (!this.sortField) {
      this.filteredGodowns = [...this.godowns];
      return;
    }
    const res = [...this.godowns];
    res.sort((a, b) => {
      let valA: string | number = '';
      let valB: string | number = '';

      switch (this.sortField) {
        case 'warehouse':
          valA = a.warehouseName.toLowerCase();
          valB = b.warehouseName.toLowerCase();
          break;
        case 'name':
          valA = a.name.toLowerCase();
          valB = b.name.toLowerCase();
          break;
        case 'chambers':
          valA = a.chambers.length;
          valB = b.chambers.length;
          break;
        case 'stacks':
          valA = this.getStackCount(a);
          valB = this.getStackCount(b);
          break;
        case 'status':
          valA = a.isActive ? 1 : 0;
          valB = b.isActive ? 1 : 0;
          break;
      }

      if (valA < valB) return this.sortAsc ? -1 : 1;
      if (valA > valB) return this.sortAsc ? 1 : -1;
      return 0;
    });

    this.filteredGodowns = res;
  }

  getStackCount(godown: GodownViewModel): number {
    return godown.chambers.reduce((s, c) => s + c.stackNumbers.length, 0);
  }

  getSelectedWarehouseRecord(): WarehouseLookupOption | undefined {
    if (!this.formWarehouseId) return undefined;
    return this.warehouses.find((w) => w.id === Number(this.formWarehouseId));
  }

  // ── Modal 1: Add / Edit Godown ──

  openAddModal(): void {
    this.isEdit = false;
    this.editingGodownId = null;
    this.modalError = '';
    this.formSubmitted = false;
    this.formErrors = {};
    this.chamberErrors = [];

    const firstActiveWh = this.warehouses.find((w) => w.is_active);
    this.formWarehouseId = firstActiveWh ? firstActiveWh.id : '';
    this.formName = '';
    this.formCapacityQtl = null;
    this.formRemarks = '';

    this.formChambers = [
      {
        localKey: this.nextChamberKey(),
        name: 'Chamber 1',
        capacityQtl: null,
        stackNumbers: ['S1', 'S2'],
        newStackInput: '',
      },
    ];

    this.isModalOpen = true;
  }

  openEditModal(godown: GodownViewModel): void {
    this.isEdit = true;
    this.editingGodownId = godown.id;
    this.modalError = '';
    this.formSubmitted = false;
    this.formErrors = {};
    this.chamberErrors = [];
    this.populateFormFromModel(godown);
    this.isModalOpen = true;
    this.isModalLoading = true;

    this.mastersService
      .getGodownById(godown.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const item = res?.data;
          if (item && item.id) {
            this.populateFormFromModel(this.mapApiToView(item));
          }
          this.isModalLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isModalLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  private populateFormFromModel(godown: GodownViewModel): void {
    this.formWarehouseId = godown.warehouseId || '';
    this.formName = godown.name;
    this.formCapacityQtl = godown.capacityQtl ?? null;
    this.formRemarks = godown.remarks || '';

    this.formChambers = godown.chambers.map((c) => ({
      localKey: this.nextChamberKey(),
      id: c.id,
      name: c.name,
      capacityQtl: c.capacityQtl ?? null,
      stackNumbers: [...c.stackNumbers],
      newStackInput: '',
    }));

    if (this.formChambers.length === 0) {
      this.addChamber();
    }
  }

  closeModal(): void {
    this.isModalOpen = false;
    this.editingGodownId = null;
    this.modalError = '';
    this.formSubmitted = false;
    this.formErrors = {};
    this.chamberErrors = [];
  }

  private nextChamberKey(): string {
    this.chamberSeq += 1;
    return `ch-${this.chamberSeq}`;
  }

  // ── Chamber & Stack Management in Form ──

  addChamber(): void {
    if (this.formChambers.length >= 200) {
      this.notificationService.show('Maximum 200 chambers allowed per godown.', 'error', 3000);
      return;
    }
    const nextIdx = this.formChambers.length + 1;
    this.formChambers.push({
      localKey: this.nextChamberKey(),
      name: `Chamber ${nextIdx}`,
      capacityQtl: null,
      stackNumbers: [`S${nextIdx}01`, `S${nextIdx}02`],
      newStackInput: '',
    });
  }

  removeChamber(idx: number): void {
    if (this.formChambers.length <= 1) {
      this.notificationService.show('Godown must have at least one Chamber.', 'error', 3000);
      return;
    }
    this.formChambers.splice(idx, 1);
    this.chamberErrors.splice(idx, 1);
  }

  addStackToChamber(chamber: EditableChamber, chIdx: number): void {
    const raw = (chamber.newStackInput || '').trim();
    if (!raw) return;

    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => !!s);

    for (const part of parts) {
      if (part.length > 50) {
        this.chamberErrors[chIdx] = {
          ...(this.chamberErrors[chIdx] || {}),
          stack_numbers: 'Each stack number must not exceed 50 characters.',
        };
        continue;
      }
      if (chamber.stackNumbers.length >= 500) {
        this.chamberErrors[chIdx] = {
          ...(this.chamberErrors[chIdx] || {}),
          stack_numbers: 'Maximum 500 stack numbers allowed per chamber.',
        };
        break;
      }
      const duplicate = chamber.stackNumbers.some(
        (existing) => existing.toLowerCase() === part.toLowerCase()
      );
      if (!duplicate) {
        chamber.stackNumbers.push(part);
      } else {
        this.chamberErrors[chIdx] = {
          ...(this.chamberErrors[chIdx] || {}),
          stack_numbers: `Stack "${part}" already exists in this chamber.`,
        };
      }
    }
    chamber.newStackInput = '';
  }

  removeStackFromChamber(chamber: EditableChamber, stackIdx: number): void {
    chamber.stackNumbers.splice(stackIdx, 1);
  }

  populateSampleChambers(): void {
    this.formChambers = [
      {
        localKey: this.nextChamberKey(),
        name: 'Chamber 1',
        capacityQtl: 2500,
        stackNumbers: ['S1', 'S2', 'S3', 'S4'],
        newStackInput: '',
      },
      {
        localKey: this.nextChamberKey(),
        name: 'Chamber 2',
        capacityQtl: 2500,
        stackNumbers: ['S5', 'S6', 'S7'],
        newStackInput: '',
      },
    ];
    this.chamberErrors = [];
  }

  // ── Validation matching GodownRequest.php ──

  validateForm(): boolean {
    const errors: GodownFormErrors = {};
    const chErrors: ChamberFieldError[] = this.formChambers.map(() => ({}));

    if (!this.formWarehouseId) {
      errors.warehouse_id = 'Please select a warehouse.';
    }

    const trimmedName = this.formName.trim();
    if (!trimmedName) {
      errors.name = 'Godown name is required.';
    } else if (trimmedName.length < 2) {
      errors.name = 'Godown name must be at least 2 characters.';
    } else if (trimmedName.length > 150) {
      errors.name = 'Godown name must not exceed 150 characters.';
    }

    if (this.formCapacityQtl !== null && this.formCapacityQtl !== undefined && String(this.formCapacityQtl) !== '') {
      const cap = Number(this.formCapacityQtl);
      if (Number.isNaN(cap) || cap <= 0) {
        errors.capacity_qtl = 'Capacity must be greater than 0.';
      } else if (cap > 999999999) {
        errors.capacity_qtl = 'Capacity must not exceed 999,999,999.';
      }
    }

    if (this.formRemarks.trim().length > 1000) {
      errors.remarks = 'Remarks must not exceed 1000 characters.';
    }

    if (this.formChambers.length === 0) {
      errors.chambers = 'Please add at least one chamber.';
    } else if (this.formChambers.length > 200) {
      errors.chambers = 'Maximum 200 chambers allowed.';
    } else {
      const seenNames = new Map<string, number>();
      this.formChambers.forEach((c, idx) => {
        const cName = c.name.trim();
        if (!cName) {
          chErrors[idx].name = 'Chamber name is required.';
        } else if (cName.length > 100) {
          chErrors[idx].name = 'Chamber name must not exceed 100 characters.';
        } else {
          const lower = cName.toLowerCase();
          if (seenNames.has(lower)) {
            chErrors[idx].name = 'Chamber names must be unique within a godown.';
          } else {
            seenNames.set(lower, idx);
          }
        }

        if (c.capacityQtl !== null && c.capacityQtl !== undefined && String(c.capacityQtl) !== '') {
          const chCap = Number(c.capacityQtl);
          if (Number.isNaN(chCap) || chCap <= 0) {
            chErrors[idx].capacity_qtl = 'Chamber capacity must be greater than 0.';
          } else if (chCap > 999999999) {
            chErrors[idx].capacity_qtl = 'Chamber capacity must not exceed 999,999,999.';
          }
        }

        if (c.stackNumbers.length > 500) {
          chErrors[idx].stack_numbers = 'Maximum 500 stacks allowed per chamber.';
        } else {
          const seenStacks = new Set<string>();
          for (const st of c.stackNumbers) {
            const cleaned = st.trim();
            if (!cleaned) continue;
            if (cleaned.length > 50) {
              chErrors[idx].stack_numbers = 'Stack number must not exceed 50 characters.';
              break;
            }
            const lowerSt = cleaned.toLowerCase();
            if (seenStacks.has(lowerSt)) {
              chErrors[idx].stack_numbers = 'Stack numbers must be unique within a chamber.';
              break;
            }
            seenStacks.add(lowerSt);
          }
        }
      });
    }

    this.formErrors = errors;
    this.chamberErrors = chErrors;

    const hasTopError = Object.keys(errors).length > 0;
    const hasChamberError = chErrors.some((ce) => Object.keys(ce).length > 0);
    return !hasTopError && !hasChamberError;
  }

  saveGodown(): void {
    this.formSubmitted = true;
    this.modalError = '';

    if (!this.validateForm()) {
      this.modalError = 'Please fix the highlighted validation errors before saving.';
      return;
    }

    const payload: GodownPayload = {
      warehouse_id: Number(this.formWarehouseId),
      name: this.formName.trim(),
      capacity_qtl:
        this.formCapacityQtl !== null && String(this.formCapacityQtl) !== ''
          ? Number(this.formCapacityQtl)
          : null,
      remarks: this.formRemarks.trim() || null,
      chambers: this.formChambers.map((c) => {
        const chamberPayload: {
          id?: number;
          name: string;
          capacity_qtl?: number | null;
          stack_numbers?: string[];
        } = {
          name: c.name.trim(),
          capacity_qtl:
            c.capacityQtl !== null && String(c.capacityQtl) !== ''
              ? Number(c.capacityQtl)
              : null,
          stack_numbers: c.stackNumbers.map((s) => s.trim()).filter((s) => !!s),
        };
        if (this.isEdit && c.id) {
          chamberPayload.id = c.id;
        }
        return chamberPayload;
      }),
    };

    this.isSaving = true;
    const request$ =
      this.isEdit && this.editingGodownId
        ? this.mastersService.updateGodown(this.editingGodownId, payload)
        : this.mastersService.createGodown(payload);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.isSaving = false;
        const msg =
          res?.message ||
          (this.isEdit ? 'Godown updated successfully.' : 'Godown created successfully.');
        this.notificationService.show(msg, 'success', 3500);
        this.closeModal();
        this.loadGodowns();
      },
      error: (err) => {
        this.isSaving = false;
        this.applyBackendValidationErrors(err);
        this.cdr.detectChanges();
      },
    });
  }

  private applyBackendValidationErrors(err: { error?: { errors?: Record<string, string[] | string>; message?: string } }): void {
    const serverErrors = err?.error?.errors;
    if (serverErrors && typeof serverErrors === 'object') {
      for (const [key, messages] of Object.entries(serverErrors)) {
        const firstMsg = Array.isArray(messages) ? String(messages[0]) : String(messages);
        if (key === 'warehouse_id') this.formErrors.warehouse_id = firstMsg;
        else if (key === 'name') this.formErrors.name = firstMsg;
        else if (key === 'capacity_qtl') this.formErrors.capacity_qtl = firstMsg;
        else if (key === 'remarks') this.formErrors.remarks = firstMsg;
        else if (key.startsWith('chambers.')) {
          const match = key.match(/^chambers\.(\d+)\.(.+)$/);
          if (match) {
            const idx = Number(match[1]);
            const field = match[2];
            this.chamberErrors[idx] = this.chamberErrors[idx] || {};
            if (field === 'name') this.chamberErrors[idx].name = firstMsg;
            else if (field === 'capacity_qtl') this.chamberErrors[idx].capacity_qtl = firstMsg;
            else if (field.startsWith('stack_numbers')) {
              this.chamberErrors[idx].stack_numbers = firstMsg;
            }
          }
        }
      }
    }
    this.modalError = err?.error?.message || 'Unable to save godown. Please check your inputs.';
  }

  // ── Modal 2: View Details ──

  openViewModal(godown: GodownViewModel): void {
    this.viewingGodown = godown;
    this.isViewModalOpen = true;

    this.mastersService
      .getGodownById(godown.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const item = res?.data;
          if (item && item.id) {
            this.viewingGodown = this.mapApiToView(item);
            this.cdr.detectChanges();
          }
        },
        error: () => {
          // Keep existing row data if show fails
        },
      });
  }

  closeViewModal(): void {
    this.isViewModalOpen = false;
    this.viewingGodown = null;
  }

  // ── Toggle Status (with can-deactivate check) ──

  toggleStatus(godown: GodownViewModel): void {
    const nextActive = !godown.isActive;

    if (!nextActive) {
      this.mastersService
        .canDeactivateGodown(godown.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            const data = res?.data ?? res;
            const canDeactivate = data?.can_deactivate ?? data?.allowed ?? true;
            if (!canDeactivate) {
              const blockers = Array.isArray(data?.blockers) ? data.blockers.join(', ') : '';
              const msg =
                data?.message ||
                (blockers
                  ? `Cannot deactivate godown: ${blockers}`
                  : 'This godown is currently in use and cannot be deactivated.');
              this.notificationService.show(msg, 'error', 4000);
              return;
            }
            this.performStatusUpdate(godown.id, false);
          },
          error: () => {
            this.performStatusUpdate(godown.id, false);
          },
        });
    } else {
      this.performStatusUpdate(godown.id, true);
    }
  }

  private performStatusUpdate(id: number, isActive: boolean): void {
    this.mastersService
      .updateGodownStatus(id, isActive)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const msg =
            res?.message ||
            `Godown ${isActive ? 'activated' : 'deactivated'} successfully.`;
          this.notificationService.show(msg, 'success', 3000);
          this.loadGodowns();
        },
        error: (err) => {
          const msg = err?.error?.message || 'Failed to update godown status.';
          this.notificationService.show(msg, 'error', 3500);
          this.cdr.detectChanges();
        },
      });
  }
}
