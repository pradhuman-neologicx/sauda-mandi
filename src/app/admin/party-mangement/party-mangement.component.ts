import {
  Component,
  OnInit,
  inject,
  DestroyRef,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { NgxPaginationModule } from 'ngx-pagination';
import {
  SaudaErpMockService,
  SaudaRecord,
  LedgerSettlementRecord,
} from 'src/app/core/services/sauda-erp-mock.service';
import {
  MastersService,
  PartyApiItem,
  PartyPayload,
} from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

export interface UnifiedParty {
  id: number;
  name: string;
  role: 'Seller' | 'Buyer';
  phone: string;
  email: string;
  defaultCreditDays: number | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

@Component({
  selector: 'app-party-mangement',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgxPaginationModule],
  templateUrl: './party-mangement.component.html',
  styleUrl: './party-mangement.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PartyMangementComponent implements OnInit {
  private fb = inject(FormBuilder);
  private erpService = inject(SaudaErpMockService);
  private mastersService = inject(MastersService);
  private notificationService = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  // Master lists
  filteredParties: UnifiedParty[] = [];
  totalParties = 0;
  saudas: SaudaRecord[] = [];
  settlements: LedgerSettlementRecord[] = [];
  partySaudas: SaudaRecord[] = [];
  partySettlements: LedgerSettlementRecord[] = [];
  activeDetailTab: 'overview' | 'saudas' | 'payments' = 'overview';

  // Filter States
  statusFilter: 'All' | 'Active' | 'Inactive' = 'All';
  searchTerm = '';
  appliedSearchTerm = '';
  showReset = false;

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];
  itemsPerPageCount = 10;

  // Modal States
  showAddModal = false;
  showEditModal = false;
  showViewModal = false;
  showToggleModal = false;
  isSubmitting = false;

  selectedParty: UnifiedParty | null = null;
  partyToToggle: UnifiedParty | null = null;

  modalError = '';

  // Reactive Forms
  addPartyForm!: FormGroup;
  editPartyForm!: FormGroup;
  editingPartyId = 0;
  editingPartyName = '';

  // KPIs
  totalPartiesCount = 0;
  activePartiesCount = 0;
  creditPartiesCount = 0;
  inactivePartiesCount = 0;

  get showingStart(): number {
    if (this.totalParties === 0 || this.filteredParties.length === 0) return 0;
    return (this.page - 1) * this.itemsPerPageCount + 1;
  }

  get showingEnd(): number {
    if (this.totalParties === 0 || this.filteredParties.length === 0) return 0;
    return Math.min(
      this.showingStart + this.filteredParties.length - 1,
      this.totalParties,
    );
  }

  private buildPartyFormGroup(): FormGroup {
    return this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(150),
          Validators.pattern(/^[^<>]*\S[^<>]*$/),
        ],
      ],
      phone: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
      email: ['', [Validators.email, Validators.maxLength(191)]],
      defaultCreditDays: [
        15,
        [Validators.min(0), Validators.max(365), Validators.pattern(/^\d*$/)],
      ],
    });
  }

  ngOnInit(): void {
    this.addPartyForm = this.buildPartyFormGroup();
    this.editPartyForm = this.buildPartyFormGroup();

    this.loadParties();

    // Keep mock saudas/settlements for view modal until Sauda/Payments APIs are integrated
    this.erpService.saudas$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saudas) => (this.saudas = saudas));
    this.erpService.ledgerSettlements$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((settlements) => (this.settlements = settlements));

    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        if (params['action'] === 'add') {
          this.openAddModal();
        }
      });
  }

  private mapParty(item: PartyApiItem): UnifiedParty {
    return {
      id: item.id,
      name: item.name,
      role: 'Seller',
      phone: item.phone || '',
      email: item.email || '',
      defaultCreditDays:
        item.default_credit_days !== undefined ? item.default_credit_days : null,
      isActive: Boolean(item.is_active),
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    };
  }

  loadParties(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    const statusParam =
      this.statusFilter === 'Active'
        ? 'active'
        : this.statusFilter === 'Inactive'
          ? 'inactive'
          : '';

    this.mastersService
      .getParties({
        search: this.appliedSearchTerm,
        status: statusParam,
        page: this.page,
        per_page: perPage,
      })
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const items: PartyApiItem[] = res.data.items || [];
            this.filteredParties = items.map((item) => this.mapParty(item));
            const pagination = res.data.pagination;
            this.totalParties = pagination?.total ?? this.filteredParties.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;
            this.updateKPIs();
          }
        },
        error: () => {
          this.filteredParties = [];
          this.totalParties = 0;
          this.updateKPIs();
        },
      });
  }

  private updateKPIs(): void {
    this.totalPartiesCount = this.totalParties;
    this.activePartiesCount = this.filteredParties.filter(
      (p) => p.isActive,
    ).length;
    this.creditPartiesCount = this.filteredParties.filter(
      (p) =>
        p.isActive &&
        p.defaultCreditDays !== null &&
        p.defaultCreditDays > 0,
    ).length;
    this.inactivePartiesCount = this.filteredParties.filter(
      (p) => !p.isActive,
    ).length;
    this.showReset =
      Boolean(this.appliedSearchTerm) || this.statusFilter !== 'All';
  }

  // ── Filters & Search ──

  setStatusFilter(status: 'All' | 'Active' | 'Inactive'): void {
    this.statusFilter = status;
    this.page = 1;
    this.loadParties();
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.page = 1;
    this.loadParties();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.statusFilter = 'All';
    this.page = 1;
    this.loadParties();
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadParties();
  }

  onTableDataChange(event: number): void {
    this.page = event;
    this.loadParties();
  }

  // ── Validation Helper (matches PartyRequest.php) ──

  private buildPayloadFromForm(formGroup: FormGroup): PartyPayload | null {
    if (formGroup.invalid) {
      formGroup.markAllAsTouched();
      this.modalError = 'Please fix the highlighted validation errors.';
      return null;
    }

    const { name, phone, email, defaultCreditDays } = formGroup.value;
    const trimmedEmail = (email || '').trim();
    const creditDays =
      defaultCreditDays !== null &&
      defaultCreditDays !== undefined &&
      String(defaultCreditDays) !== ''
        ? Number(defaultCreditDays)
        : null;

    return {
      name: (name || '').trim(),
      phone: (phone || '').trim(),
      email: trimmedEmail || null,
      default_credit_days: creditDays,
    };
  }

  // ── Modals & Actions ──

  openAddModal(): void {
    this.modalError = '';
    this.addPartyForm.reset({
      name: '',
      phone: '',
      email: '',
      defaultCreditDays: 15,
    });
    this.showAddModal = true;
  }

  closeAddModal(): void {
    this.showAddModal = false;
    this.modalError = '';
  }

  submitAddParty(): void {
    this.modalError = '';
    const payload = this.buildPayloadFromForm(this.addPartyForm);
    if (!payload) return;

    this.isSubmitting = true;
    this.mastersService
      .createParty(payload)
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
              res.message || `Party "${payload.name}" added successfully.`,
              'success',
              3000,
            );
            this.closeAddModal();
            this.cdr.detectChanges();
            this.loadParties();
          } else {
            this.modalError = res?.message || 'Failed to add party.';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.modalError = err?.message || 'Failed to add party.';
          this.cdr.detectChanges();
        },
      });
  }

  openEditModal(party: UnifiedParty): void {
    this.modalError = '';
    this.editingPartyId = party.id;
    this.editingPartyName = party.name;
    this.editPartyForm.reset({
      name: party.name,
      phone: party.phone,
      email: party.email,
      defaultCreditDays: party.defaultCreditDays,
    });
    this.showEditModal = true;

    // Fetch latest party details by ID to prefill edit form
    this.mastersService
      .getPartyById(party.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const latest = this.mapParty(res.data);
            this.editingPartyName = latest.name;
            this.editPartyForm.patchValue({
              name: latest.name,
              phone: latest.phone,
              email: latest.email,
              defaultCreditDays: latest.defaultCreditDays,
            });
          }
        },
      });
  }

  closeEditModal(): void {
    this.showEditModal = false;
    this.modalError = '';
  }

  submitEditParty(): void {
    this.modalError = '';
    const payload = this.buildPayloadFromForm(this.editPartyForm);
    if (!payload) return;

    this.isSubmitting = true;
    this.mastersService
      .updateParty(this.editingPartyId, payload)
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.isSubmitting = false;
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || `Party "${payload.name}" updated successfully.`,
              'success',
              3000,
            );
            this.closeEditModal();
            this.cdr.detectChanges();
            this.loadParties();
          } else {
            this.modalError = res?.message || 'Failed to update party.';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.modalError = err?.message || 'Failed to update party.';
          this.cdr.detectChanges();
        },
      });
  }

  setActiveDetailTab(tab: 'overview' | 'saudas' | 'payments'): void {
    this.activeDetailTab = tab;
  }

  getSaudaBadgeClass(status: string): string {
    switch (status) {
      case 'Completed':
        return 'badge-green';
      case 'Partial':
        return 'badge-amber';
      case 'Open':
        return 'badge-blue';
      case 'Voided':
        return 'badge-gray';
      default:
        return 'badge-gray';
    }
  }

  openViewModal(party: UnifiedParty): void {
    this.selectedParty = party;
    const pName = party.name.trim().toLowerCase();

    this.partySaudas = this.saudas.filter(
      (s) =>
        (s.partyName && s.partyName.trim().toLowerCase() === pName) ||
        (s.sellerName && s.sellerName.trim().toLowerCase() === pName) ||
        (s.buyerName && s.buyerName.trim().toLowerCase() === pName) ||
        (s.partyName && s.partyName.toLowerCase().includes(pName)),
    );

    this.partySettlements = this.settlements.filter(
      (st) => st.partyName && st.partyName.trim().toLowerCase() === pName,
    );

    this.activeDetailTab = 'overview';
    this.showViewModal = true;
  }

  closeViewModal(): void {
    this.selectedParty = null;
    this.partySaudas = [];
    this.partySettlements = [];
    this.showViewModal = false;
  }

  // ── Active / Inactive Status Toggle ──

  openToggleModal(party: UnifiedParty): void {
    this.partyToToggle = party;
    this.showToggleModal = true;
  }

  closeToggleModal(): void {
    this.partyToToggle = null;
    this.showToggleModal = false;
  }

  confirmStatusToggle(): void {
    if (!this.partyToToggle) return;

    const party = this.partyToToggle;
    const nextStatus = !party.isActive;
    this.closeToggleModal();

    this.mastersService
      .updatePartyStatus(party.id, nextStatus)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'Party status updated.',
              'success',
              3000,
            );
            this.loadParties();
          }
        },
      });
  }

  quickToggleStatus(party: UnifiedParty): void {
    const nextStatus = !party.isActive;
    this.mastersService
      .updatePartyStatus(party.id, nextStatus)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'Party status updated.',
              'success',
              3000,
            );
            this.loadParties();
          }
        },
      });
  }
}
