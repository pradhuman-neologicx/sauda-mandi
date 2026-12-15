import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  NgZone,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import {
  JournalBrokerageCreatePayload,
  JournalBrokeragePartyValuePayload,
  JournalBrokerageUpdatePayload,
  JournalEntryApiItem,
  JournalEntryCreatePayload,
  JournalEntryService,
  JournalEntryUpdatePayload,
  JournalEntryViewRecord,
  JournalInvoiceOptionApiItem,
  mapJournalEntryApiToView,
} from '../../core/services/journal-entry.service';
import { ApiEnvelope } from '../../core/services/api.service';
import { MastersService } from '../../core/services/masters.service';
import { JwtService } from '../../core/services/jwt.service';
import { NotificationService } from '../../core/services/notificationnew.service';

interface JournalPartyOption {
  id: number;
  name: string;
  role?: string;
  roleLabel?: string;
}

interface JournalInvoiceOption {
  invoiceNo: string;
  displayLabel: string;
  label: string;
  invoiceId: number | null;
  saudaId: number | null;
  saudaNo: string;
  saudaType: string;
  truckId: number | null;
  truckEntryNo: string;
  firmName: string;
  commodities: string;
  isBrokerage: boolean;
  party: JournalPartyOption | null;
  seller: JournalPartyOption | null;
  buyer: JournalPartyOption | null;
  parties: JournalPartyOption[];
  qtyQtl: number;
  ratePerKg: number;
  pendingAmount: number;
}

interface BrokeragePartyDeductionForm {
  checked: boolean;
  expanded: boolean;
  qtyQtl: number;
  brokerageRate: number;
  brokerage: number;
  interest: number;
  tds: number;
  other: number;
}

interface BrokerageAccordionItem {
  key: 'party1' | 'party2';
  title: string;
  party: JournalPartyOption;
  form: BrokeragePartyDeductionForm;
}

@Component({
  selector: 'app-junral-entries',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxPaginationModule, NgSelectModule],
  templateUrl: './junral-entries.component.html',
  styleUrl: './junral-entries.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class JunralEntriesComponent implements OnInit {
  private journalEntryService = inject(JournalEntryService);
  private mastersService = inject(MastersService);
  private jwtService = inject(JwtService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);

  // View state: 'list' or 'create'
  viewMode: 'list' | 'create' = 'create';

  // Edit state
  isEditMode = false;
  editingEntryId: string | null = null;
  editingVersion = 1;
  editReason = '';
  isAdmin = true;

  // Loading states
  isPartiesLoading = false;
  isInvoicesLoading = false;
  isListLoading = false;
  isEntryLoading = false;
  isSubmitting = false;
  isDeleting = false;

  private listRequestSub: Subscription | null = null;
  private listRequestSeq = 0;
  private queryParamSeq = 0;

  // Lookup & API Data
  partiesList: JournalPartyOption[] = [];
  filteredPartiesList: JournalPartyOption[] = [];
  invoiceOptions: JournalInvoiceOption[] = [];
  selectedInvoiceOption: JournalInvoiceOption | null = null;
  journalEntries: JournalEntryViewRecord[] = [];
  totalItems = 0;

  // Query param context filters
  firmIdFilter: string = '';
  saudaIdFilter: string = '';
  truckIdFilter: string = '';

  // Selected Sauda & Invoice metadata
  selectedSaudaNo = '';
  selectedSaudaType = '';
  isBrokerageInvoice = false;
  brokerageParty1: JournalPartyOption | null = null;
  brokerageParty2: JournalPartyOption | null = null;
  brokeragePartyForms: {
    party1: BrokeragePartyDeductionForm;
    party2: BrokeragePartyDeductionForm;
  } = {
    party1: this.createDefaultBrokeragePartyForm(),
    party2: this.createDefaultBrokeragePartyForm(),
  };

  private pendingEditInvoiceSync: {
    invoiceNo: string | null;
    partyId: number | null;
    partyName: string;
    saudaNo?: string;
    saudaType?: string;
    brokeragePartyValues?: JournalEntryViewRecord['brokeragePartyValues'];
  } | null = null;

  // Form Model matching backend API payload
  form = {
    entryDate: this.getLocalTodayDate(),
    saudaNo: '',
    buyerId: null as number | null,
    buyerName: '',
    invoiceNo: null as string | null,
    dharamKanta: 0,
    mudat: 0,
    labour: 0,
    claim: 0,
    brokerage: 0,
    interest: 0,
    warehouseRent: 0,
    tds: 0,
    other: 0,
    otherDetails: '',
    narration: '',
  };

  // Detailed Row Calculation State (Qty in QTL converted to Kg via * 100 before calculation)
  // 1. Dharam Kanta: (Qty (QTL) * 100) * (dkGm / 1000) * Rate (₹/Kg) = Amount
  dkQtyQtl = 0;
  dkGm = 500;
  dkRate = 0;

  // 2. Mudat: (Qty (QTL) * 100) * (mudatPercent / 100) * Rate (₹/Kg) = Amount
  mudatQtyQtl = 0;
  mudatPercent = 5;
  mudatRate = 0;

  // 3. Labour: (Qty (QTL) * 100) * labourRate (12 / 15 / custom) = Amount
  labourQtyQtl = 0;
  labourRate = 12;

  // 4. Claim: manual + remarks
  claimRemarks = '';

  // 5. Brokerage: (Qty (QTL) * 100) * brokerageRate (7 / 10 / custom) = Amount
  brokerageQtyQtl = 0;
  brokerageRate = 7;

  // 6-8 manual remarks (kept for UI consistency if needed)
  interestRemarks = '';
  warehouseRentRemarks = '';
  tdsRemarks = '';

  // 9. Other: Details -> Amount
  otherDetails = '';

  // Listing Search, Filters & Pagination
  searchTerm = '';
  filterPartyId: number | null = null;
  fromDateFilter = '';
  toDateFilter = '';

  appliedSearchTerm = '';
  appliedPartyId: number | null = null;
  appliedFromDate = '';
  appliedToDate = '';
  showReset = false;

  page = 1;
  pageSize = 15;

  // Delete confirmation modal
  isDeleteModalOpen = false;
  entryToDelete: JournalEntryViewRecord | null = null;
  deleteReason = '';
  deleteError = '';

  brokerageAccordions: BrokerageAccordionItem[] = [];

  private rebuildBrokerageAccordions(): void {
    const items: BrokerageAccordionItem[] = [];
    if (this.brokerageParty1) {
      items.push({
        key: 'party1',
        title: 'Party 1',
        party: this.brokerageParty1,
        form: this.brokeragePartyForms.party1,
      });
    }
    if (this.brokerageParty2) {
      items.push({
        key: 'party2',
        title: 'Party 2',
        party: this.brokerageParty2,
        form: this.brokeragePartyForms.party2,
      });
    }
    this.brokerageAccordions = items;
  }

  get totalAdjustments(): number {
    if (this.isBrokerageInvoice) {
      return Number(
        (
          this.getBrokeragePartyTotal('party1') +
          this.getBrokeragePartyTotal('party2')
        ).toFixed(2),
      );
    }

    return Number(
      (
        Number(this.form.dharamKanta || 0) +
        Number(this.form.mudat || 0) +
        Number(this.form.labour || 0) +
        Number(this.form.claim || 0) +
        Number(this.form.brokerage || 0) +
        Number(this.form.interest || 0) +
        Number(this.form.warehouseRent || 0) +
        Number(this.form.tds || 0) +
        Number(this.form.other || 0)
      ).toFixed(2),
    );
  }


  private getLocalTodayDate(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  ngOnInit(): void {
    const role = String(
      this.jwtService.getadmiRole() || this.jwtService.getUser()?.role || '',
    )
      .trim()
      .toLowerCase();
    this.isAdmin = role !== 'operations executive';

    this.loadPartiesFromLookup();
    this.loadInvoiceOptions();

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.queryParamSeq++;
        const view = params.get('view');
        const editId = params.get('editId');
        const firmId = params.get('firm_id');
        const saudaId = params.get('sauda_id');
        const truckId = params.get('truck_id');
        const partyId = params.get('party_id');

        if (firmId) this.firmIdFilter = firmId;
        if (saudaId) this.saudaIdFilter = saudaId;
        if (truckId) this.truckIdFilter = truckId;
        if (partyId && Number(partyId) > 0) {
          this.filterPartyId = Number(partyId);
          this.appliedPartyId = Number(partyId);
        }

        if (editId) {
          this.startEditById(editId);
        } else if (view === 'list' || view === 'create') {
          this.viewMode = view;
        }

        this.loadJournalEntries();
      });
  }

  private extractArrayFromResponse<T = Record<string, unknown>>(res: unknown, keys: string[] = []): T[] {
    if (Array.isArray(res)) return res as T[];
    const obj = (res ?? {}) as Record<string, unknown>;
    if (Array.isArray(obj['data'])) return obj['data'] as T[];
    const dataObj =
      typeof obj['data'] === 'object' && obj['data'] !== null
        ? (obj['data'] as Record<string, unknown>)
        : null;
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as T[];
      if (dataObj && Array.isArray(dataObj[k])) return dataObj[k] as T[];
    }
    if (dataObj && Array.isArray(dataObj['items'])) return dataObj['items'] as T[];
    if (Array.isArray(obj['items'])) return obj['items'] as T[];
    return [];
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    const httpErr = err as { error?: { errors?: Record<string, string[] | string>; message?: string }; message?: string } | undefined;
    const validationErrors = httpErr?.error?.errors;
    if (validationErrors && typeof validationErrors === 'object') {
      const firstKey = Object.keys(validationErrors)[0];
      const firstVal = validationErrors[firstKey];
      if (Array.isArray(firstVal) && firstVal[0]) return String(firstVal[0]);
      if (typeof firstVal === 'string' && firstVal) return firstVal;
    }
    return (
      httpErr?.error?.message ||
      httpErr?.message ||
      fallback
    );
  }

  loadPartiesFromLookup(): void {
    this.isPartiesLoading = true;
    this.mastersService
      .getLookups(['parties'])
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            if (this.isPartiesLoading) {
              this.isPartiesLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        }),
      )
      .subscribe({
        next: (res) => {
          this.ngZone.run(() => {
            try {
              const data = res?.data ?? res ?? {};
              const rawParties = Array.isArray(data.parties)
                ? data.parties
                : this.extractArrayFromResponse<{ id: number | string; name?: string }>(res, ['parties']);
              this.partiesList = rawParties
                .map((p) => ({
                  id: Number(p.id),
                  name: String(p.name || '').trim(),
                }))
                .filter((p: JournalPartyOption) => p.id > 0 && p.name.length > 0)
                .sort((a: JournalPartyOption, b: JournalPartyOption) =>
                  a.name.localeCompare(b.name),
                );
            } finally {
              this.isPartiesLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isPartiesLoading = false;
            this.cdr.markForCheck();
            this.cdr.detectChanges();
            this.notificationService.show(
              this.extractErrorMessage(err, 'Failed to load parties from lookup.'),
              'error',
              3500,
            );
          });
        },
      });
  }

  switchToCreate(): void {
    if (this.isEditMode) {
      this.resetForm();
    }
    this.viewMode = 'create';
    if (this.invoiceOptions.length === 0 && !this.isInvoicesLoading) {
      this.loadInvoiceOptions();
    }
  }

  switchToList(): void {
    this.viewMode = 'list';
    this.loadJournalEntries();
  }

  onPartySelect(buyerId: number | null | undefined): void {
    this.form.buyerId = buyerId ? Number(buyerId) : null;
    const matchedParty =
      this.filteredPartiesList.find((p) => p.id === this.form.buyerId) ??
      this.partiesList.find((p) => p.id === this.form.buyerId);
    this.form.buyerName = matchedParty ? matchedParty.name : '';
  }

  private normalizeSaudaType(rawType: string | null | undefined): string {
    const clean = String(rawType ?? '').trim();
    if (!clean) return '';
    const lower = clean.toLowerCase();
    if (lower === 'purchase') return 'Purchase';
    if (lower === 'sales') return 'Sales';
    if (lower === 'brokerage' || lower === 'brokage') return 'Brokerage';
    return clean;
  }

  private toInvoicePartyOption(
    rawParty: { id?: number | string | null; name?: string | null } | null | undefined,
    role?: string | null,
  ): JournalPartyOption | null {
    const id = rawParty?.id != null ? Number(rawParty.id) : 0;
    const name = String(rawParty?.name ?? '').trim();
    if (id <= 0 || !name) return null;
    const normRole = role ? String(role).trim().toLowerCase() : undefined;
    const roleLabel =
      normRole === 'seller'
        ? 'Party 1'
        : normRole === 'buyer'
          ? 'Party 2'
          : undefined;
    return { id, name, role: normRole, roleLabel };
  }

  private mapInvoiceOption(raw: JournalInvoiceOptionApiItem | string): JournalInvoiceOption {
    if (typeof raw === 'string') {
      const no = raw.trim();
      return {
        invoiceNo: no,
        displayLabel: no,
        label: no,
        invoiceId: null,
        saudaId: null,
        saudaNo: '',
        saudaType: '',
        truckId: null,
        truckEntryNo: '',
        firmName: '',
        commodities: '',
        isBrokerage: false,
        party: null,
        seller: null,
        buyer: null,
        parties: [],
        qtyQtl: 0,
        ratePerKg: 0,
        pendingAmount: 0,
      };
    }

    const invoiceNo = String(
      raw.invoice_no ?? raw.invoiceNo ?? raw.label ?? '',
    ).trim();
    const saudaNo = String(
      raw.sauda_no ?? raw.sauda?.sauda_no ?? '',
    ).trim();
    const saudaType = this.normalizeSaudaType(
      raw.sauda?.sauda_type ?? raw.sauda_type ?? raw.truck?.entry_type ?? '',
    );
    const truckEntryNo = String(
      raw.truck?.entry_no ?? raw.entry_no ?? '',
    ).trim();
    const firmName = String(raw.firm?.name ?? '').trim();
    const commodities = String(raw.commodities ?? '').trim();
    const isBrokerage =
      Boolean(raw.is_brokerage) || saudaType.toLowerCase() === 'brokerage';

    const seller = this.toInvoicePartyOption(raw.seller, 'seller');
    const buyer = this.toInvoicePartyOption(raw.buyer, 'buyer');
    const party = this.toInvoicePartyOption(raw.party);

    const mappedParties: JournalPartyOption[] = Array.isArray(raw.parties)
      ? raw.parties
          .map((item) => {
            const role = item.role ? String(item.role).trim().toLowerCase() : undefined;
            const partyObj = item.party ?? { id: item.id, name: item.name };
            return this.toInvoicePartyOption(partyObj, role);
          })
          .filter((p): p is JournalPartyOption => p !== null)
      : [];

    if (isBrokerage && mappedParties.length === 0) {
      if (seller) mappedParties.push(seller);
      if (buyer) mappedParties.push(buyer);
    }

    const loadedMt =
      raw.loaded_qty_mt != null ? Number(raw.loaded_qty_mt) * 10 : 0;
    const qtyQtl = Number(
      raw.qty_qtl ??
        raw.weight_qtl ??
        raw.quantity_qtl ??
        raw.total_weight_qtl ??
        (loadedMt || 0),
    ) || 0;
    const ratePerKg = Number(
      raw.rate_per_kg ?? raw.rate ?? raw.avg_rate ?? 0,
    ) || 0;
    const pendingAmount = Number(
      raw.pending_amount ??
        raw.net_pending_amount ??
        raw.balance_amount ??
        raw.final_amount ??
        raw.total_amount ??
        raw.invoice_amount ??
        0,
    ) || 0;

    const parts = [invoiceNo];
    if (saudaType) parts.push(`[${saudaType}]`);
    if (saudaNo) parts.push(`(${saudaNo})`);
    if (qtyQtl > 0) parts.push(`${qtyQtl} QTL`);

    return {
      invoiceNo,
      displayLabel: parts.join(' - '),
      label: String(raw.label ?? '').trim() || parts.join(' - '),
      invoiceId:
        raw.invoice_id != null
          ? Number(raw.invoice_id)
          : raw.id != null
            ? Number(raw.id)
            : null,
      saudaId:
        raw.sauda_id != null
          ? Number(raw.sauda_id)
          : raw.sauda?.id != null
            ? Number(raw.sauda.id)
            : null,
      saudaNo,
      saudaType,
      truckId:
        raw.truck_id != null
          ? Number(raw.truck_id)
          : raw.truck?.id != null
            ? Number(raw.truck.id)
            : null,
      truckEntryNo,
      firmName,
      commodities,
      isBrokerage,
      party,
      seller,
      buyer,
      parties: mappedParties,
      qtyQtl: Number(qtyQtl.toFixed(3)),
      ratePerKg,
      pendingAmount,
    };
  }

  searchInvoiceOption = (term: string, item: JournalInvoiceOption): boolean => {
    const q = term.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      item.invoiceNo,
      item.label,
      item.saudaNo,
      item.saudaType,
      item.truckEntryNo,
      item.firmName,
      item.commodities,
      item.party?.name,
      item.seller?.name,
      item.buyer?.name,
      ...item.parties.map((p) => p.name),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  };

  private buildPartiesForInvoice(
    matched: JournalInvoiceOption | null,
    preservePartyId?: number | null,
    preservePartyName?: string,
  ): {
    partyOptions: JournalPartyOption[];
    party1: JournalPartyOption | null;
    party2: JournalPartyOption | null;
    defaultParty: JournalPartyOption | null;
  } {
    if (!matched) {
      const preserved =
        preservePartyId && preservePartyId > 0
          ? [{ id: preservePartyId, name: preservePartyName || `Party #${preservePartyId}` }]
          : [];
      return {
        partyOptions: preserved,
        party1: null,
        party2: null,
        defaultParty: preserved[0] ?? null,
      };
    }

    if (matched.isBrokerage) {
      const party1 =
        matched.parties.find((p) => p.role === 'seller') ??
        matched.seller ??
        matched.parties[0] ??
        null;
      const party2 =
        matched.parties.find((p) => p.role === 'buyer') ??
        matched.buyer ??
        matched.parties[1] ??
        null;

      const rawCombined =
        matched.parties.length > 0
          ? matched.parties
          : [party1, party2].filter((p): p is JournalPartyOption => p !== null);

      const deduped: JournalPartyOption[] = [];
      for (const p of rawCombined) {
        if (!deduped.some((existing) => existing.id === p.id)) {
          deduped.push(p);
        }
      }

      if (
        preservePartyId &&
        preservePartyId > 0 &&
        !deduped.some((p) => p.id === preservePartyId)
      ) {
        deduped.push({
          id: preservePartyId,
          name: preservePartyName || `Party #${preservePartyId}`,
        });
      }

      return {
        partyOptions: deduped,
        party1,
        party2,
        defaultParty: party2 ?? party1 ?? deduped[0] ?? null,
      };
    }

    const singleParty =
      matched.party ??
      (matched.saudaType === 'Sales' ? matched.buyer : matched.seller) ??
      matched.buyer ??
      matched.seller ??
      matched.parties[0] ??
      null;

    const partyOptions: JournalPartyOption[] = singleParty ? [singleParty] : [];
    if (
      preservePartyId &&
      preservePartyId > 0 &&
      !partyOptions.some((p) => p.id === preservePartyId)
    ) {
      partyOptions.push({
        id: preservePartyId,
        name: preservePartyName || `Party #${preservePartyId}`,
      });
    }

    return {
      partyOptions,
      party1: null,
      party2: null,
      defaultParty: singleParty ?? partyOptions[0] ?? null,
    };
  }

  private loadInvoiceOptions(): void {
    this.isInvoicesLoading = true;
    this.journalEntryService
      .getInvoiceOptions()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            if (this.isInvoicesLoading) {
              this.isInvoicesLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            try {
              const rawList = this.extractArrayFromResponse<JournalInvoiceOptionApiItem | string>(res, [
                'invoices',
                'options',
                'invoice_options',
                'items',
              ]);
              const mapped = rawList
                .map((it) => this.mapInvoiceOption(it))
                .filter((opt: JournalInvoiceOption) => opt.invoiceNo.length > 0);

              this.invoiceOptions = mapped;

              if (this.pendingEditInvoiceSync) {
                const sync = this.pendingEditInvoiceSync;
                this.pendingEditInvoiceSync = null;
                this.syncInvoiceStateForEdit(
                  sync.invoiceNo,
                  sync.partyId,
                  sync.partyName,
                  sync.saudaNo,
                  sync.saudaType,
                  sync.brokeragePartyValues,
                );
              }
            } finally {
              this.isInvoicesLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isInvoicesLoading = false;
            this.cdr.markForCheck();
            this.cdr.detectChanges();
            this.notificationService.show(
              this.extractErrorMessage(
                err,
                'Failed to load invoice options.',
              ),
              'error',
              3500,
            );
          });
        },
      });
  }

  private syncInvoiceStateForEdit(
    invoiceNo: string | null,
    partyId: number | null,
    partyName: string,
    saudaNo?: string,
    saudaType?: string,
    brokeragePartyValues?: JournalEntryViewRecord['brokeragePartyValues'],
  ): void {
    const cleanInvoiceNo = invoiceNo ? invoiceNo.trim() : '';
    if (!cleanInvoiceNo) {
      this.filteredPartiesList =
        partyId && partyId > 0
          ? [{ id: partyId, name: partyName || `Party #${partyId}` }]
          : [];
      return;
    }

    if (
      !this.invoiceOptions.some(
        (m) => m.invoiceNo.toLowerCase() === cleanInvoiceNo.toLowerCase(),
      )
    ) {
      this.invoiceOptions = [this.mapInvoiceOption(cleanInvoiceNo), ...this.invoiceOptions];
    }

    const found =
      this.invoiceOptions.find(
        (o) => o.invoiceNo.toLowerCase() === cleanInvoiceNo.toLowerCase(),
      ) || null;
    this.selectedInvoiceOption = found;
    this.selectedSaudaNo = found?.saudaNo || saudaNo || '';
    this.selectedSaudaType = found?.saudaType || this.normalizeSaudaType(saudaType) || '';
    this.isBrokerageInvoice =
      Boolean(found?.isBrokerage) ||
      this.selectedSaudaType.toLowerCase() === 'brokerage';

    const resolved = this.buildPartiesForInvoice(found, partyId, partyName);
    this.filteredPartiesList = resolved.partyOptions;
    this.brokerageParty1 = resolved.party1;
    this.brokerageParty2 = resolved.party2;

    if (!this.form.buyerId && resolved.defaultParty) {
      this.form.buyerId = resolved.defaultParty.id;
      this.form.buyerName = resolved.defaultParty.name;
    }

    if (this.isBrokerageInvoice) {
      const qtyQtl = found?.qtyQtl || this.brokerageQtyQtl || 0;
      const mapSavedPartyForm = (
        saved: Partial<JournalBrokeragePartyValuePayload> | null | undefined,
      ): BrokeragePartyDeductionForm => {
        const savedQty = Number(saved?.brokerage_qty_qtl ?? 0) || 0;
        const savedRate = Number(saved?.brokerage_rate ?? 0) || 0;
        const savedInterest = Number(saved?.interest ?? 0) || 0;
        const savedTds = Number(saved?.tds ?? 0) || 0;
        const savedOther = Number(saved?.other ?? 0) || 0;
        const hasValues =
          savedQty > 0 ||
          savedRate > 0 ||
          savedInterest > 0 ||
          savedTds > 0 ||
          savedOther > 0;
        const effectiveQty = savedQty > 0 ? savedQty : qtyQtl;
        return {
          checked: hasValues,
          expanded: hasValues,
          qtyQtl: effectiveQty,
          brokerageRate: savedRate,
          brokerage: Number((this.qtlToKg(effectiveQty) * savedRate).toFixed(2)),
          interest: savedInterest,
          tds: savedTds,
          other: savedOther,
        };
      };

      if (brokeragePartyValues?.seller || brokeragePartyValues?.buyer) {
        this.brokeragePartyForms = {
          party1: mapSavedPartyForm(brokeragePartyValues.seller),
          party2: mapSavedPartyForm(brokeragePartyValues.buyer),
        };
      } else {
        const party1Matches =
          this.brokerageParty1 && this.form.buyerId === this.brokerageParty1.id;
        const party2Matches =
          this.brokerageParty2 && this.form.buyerId === this.brokerageParty2.id;

        this.brokeragePartyForms = {
          party1: {
            ...this.createDefaultBrokeragePartyForm(qtyQtl),
            checked: Boolean(party1Matches),
            expanded: Boolean(party1Matches),
            ...(party1Matches
              ? {
                  brokerageRate: this.brokerageRate,
                  brokerage: this.form.brokerage,
                  interest: this.form.interest,
                  tds: this.form.tds,
                  other: this.form.other,
                }
              : {}),
          },
          party2: {
            ...this.createDefaultBrokeragePartyForm(qtyQtl),
            checked: Boolean(party2Matches || (!party1Matches && this.brokerageParty2)),
            expanded: Boolean(party2Matches || (!party1Matches && this.brokerageParty2)),
            ...(party2Matches || !party1Matches
              ? {
                  brokerageRate: this.brokerageRate,
                  brokerage: this.form.brokerage,
                  interest: this.form.interest,
                  tds: this.form.tds,
                  other: this.form.other,
                }
              : {}),
          },
        };
      }
    } else {
      this.resetBrokeragePartyForms(0);
    }
    this.rebuildBrokerageAccordions();

    if (found) {
      if (this.dkQtyQtl <= 0 && found.qtyQtl > 0) {
        const qty = found.qtyQtl;
        this.dkQtyQtl = qty;
        this.mudatQtyQtl = qty;
        this.labourQtyQtl = qty;
        this.brokerageQtyQtl = qty;
      }
      if (this.dkRate <= 0 && found.ratePerKg > 0) {
        this.dkRate = found.ratePerKg;
        this.mudatRate = found.ratePerKg;
      }
    }
  }

  onInvoiceSelect(invoiceNo: string | null | undefined): void {
    this.form.invoiceNo = invoiceNo ? String(invoiceNo).trim() : null;
    if (!this.form.invoiceNo) {
      this.selectedInvoiceOption = null;
      this.selectedSaudaNo = '';
      this.selectedSaudaType = '';
      this.isBrokerageInvoice = false;
      this.brokerageParty1 = null;
      this.brokerageParty2 = null;
      this.form.saudaNo = '';
      this.filteredPartiesList = [];
      this.form.buyerId = null;
      this.form.buyerName = '';
      this.resetBrokeragePartyForms(0);
      this.applyQtyAndRate(0, 0);
      return;
    }

    const matched =
      this.invoiceOptions.find(
        (opt) =>
          opt.invoiceNo.toLowerCase() === this.form.invoiceNo!.toLowerCase(),
      ) || null;
    this.selectedInvoiceOption = matched;

    if (matched) {
      this.selectedSaudaNo = matched.saudaNo || '';
      this.selectedSaudaType = matched.saudaType || '';
      this.isBrokerageInvoice = matched.isBrokerage;
      this.form.saudaNo = matched.saudaNo || '';

      const resolved = this.buildPartiesForInvoice(matched);
      this.filteredPartiesList = resolved.partyOptions;
      this.brokerageParty1 = resolved.party1;
      this.brokerageParty2 = resolved.party2;

      if (resolved.defaultParty) {
        this.form.buyerId = resolved.defaultParty.id;
        this.form.buyerName = resolved.defaultParty.name;
      } else {
        this.form.buyerId = null;
        this.form.buyerName = '';
      }

      if (matched.qtyQtl > 0 || matched.ratePerKg > 0) {
        this.applyQtyAndRate(matched.qtyQtl, matched.ratePerKg);
      } else {
        this.applyQtyAndRate(0, 0);
      }

      if (matched.isBrokerage) {
        this.resetBrokeragePartyForms(matched.qtyQtl);
      } else {
        this.resetBrokeragePartyForms(0);
      }
      if (
        !this.form.narration ||
        this.form.narration.startsWith('Journal adjustment against Invoice #')
      ) {
        this.form.narration = `Journal adjustment against Invoice #${matched.invoiceNo}`;
      }
    }
  }

  private applyQtyAndRate(qtyQtl: number, rate: number): void {
    const cleanQty = Number((qtyQtl || 0).toFixed(3));
    const cleanRate = Number(rate || 0);

    this.dkQtyQtl = cleanQty;
    this.dkRate = cleanRate;
    this.calcDharamKanta();

    this.mudatQtyQtl = cleanQty;
    this.mudatRate = cleanRate;
    this.calcMudat();

    this.labourQtyQtl = cleanQty;
    this.calcLabour();

    this.brokerageQtyQtl = cleanQty;
    this.calcBrokerage();
  }

  // ── Calculation Handlers ────────────────────────────────────────────────
  private qtlToKg(qtyQtl: number): number {
    return Number(qtyQtl || 0) * 100;
  }

  calcDharamKanta(): void {
    const qtyKg = this.qtlToKg(this.dkQtyQtl);
    const gm = Number(this.dkGm || 0);
    const rate = Number(this.dkRate || 0);
    this.form.dharamKanta = Number((qtyKg * (gm / 1000) * rate).toFixed(2));
  }

  calcMudat(): void {
    const qtyKg = this.qtlToKg(this.mudatQtyQtl);
    const pct = Number(this.mudatPercent || 0);
    const rate = Number(this.mudatRate || 0);
    this.form.mudat = Number((qtyKg * rate * (pct / 100)).toFixed(2));
  }

  calcLabour(): void {
    const qtyKg = this.qtlToKg(this.labourQtyQtl);
    const rate = Number(this.labourRate || 0);
    this.form.labour = Number((qtyKg * rate).toFixed(2));
  }

  setLabourRate(rate: number): void {
    this.labourRate = rate;
    this.calcLabour();
  }

  calcBrokerage(): void {
    const qtyKg = this.qtlToKg(this.brokerageQtyQtl);
    const rate = Number(this.brokerageRate || 0);
    this.form.brokerage = Number((qtyKg * rate).toFixed(2));
  }

  setBrokerageRate(rate: number): void {
    this.brokerageRate = rate;
    this.calcBrokerage();
  }

  private createDefaultBrokeragePartyForm(
    qtyQtl = 0,
  ): BrokeragePartyDeductionForm {
    const cleanQty = Number((qtyQtl || 0).toFixed(3));
    const brokerageRate = 7;
    return {
      checked: true,
      expanded: true,
      qtyQtl: cleanQty,
      brokerageRate,
      brokerage: Number((this.qtlToKg(cleanQty) * brokerageRate).toFixed(2)),
      interest: 0,
      tds: 0,
      other: 0,
    };
  }

  private resetBrokeragePartyForms(qtyQtl = 0): void {
    this.brokeragePartyForms = {
      party1: this.createDefaultBrokeragePartyForm(qtyQtl),
      party2: this.createDefaultBrokeragePartyForm(qtyQtl),
    };
    this.rebuildBrokerageAccordions();
  }

  toggleBrokerageAccordion(key: 'party1' | 'party2'): void {
    this.brokeragePartyForms[key].expanded =
      !this.brokeragePartyForms[key].expanded;
  }

  onBrokeragePartyCheckChange(
    key: 'party1' | 'party2',
    checked: boolean,
  ): void {
    this.brokeragePartyForms[key].checked = checked;
    if (checked) {
      this.brokeragePartyForms[key].expanded = true;
    }
  }

  calcPartyBrokerage(key: 'party1' | 'party2'): void {
    const item = this.brokeragePartyForms[key];
    const qtyKg = this.qtlToKg(item.qtyQtl);
    const rate = Number(item.brokerageRate || 0);
    item.brokerage = Number((qtyKg * rate).toFixed(2));
  }

  setPartyBrokerageRate(key: 'party1' | 'party2', rate: number): void {
    this.brokeragePartyForms[key].brokerageRate = rate;
    this.calcPartyBrokerage(key);
  }

  getBrokeragePartyTotal(key: 'party1' | 'party2'): number {
    const item = this.brokeragePartyForms[key];
    if (!item.checked) return 0;
    return Number(
      (
        Number(item.brokerage || 0) +
        Number(item.interest || 0) +
        Number(item.tds || 0) +
        Number(item.other || 0)
      ).toFixed(2),
    );
  }

  // ── Listing API ─────────────────────────────────────────────────────────
  loadJournalEntries(page = this.page): void {
    const requestId = ++this.listRequestSeq;
    this.listRequestSub?.unsubscribe();
    this.isListLoading = true;
    this.page = page;
    this.cdr.markForCheck();

    this.listRequestSub = this.journalEntryService
      .getJournalEntries({
        firm_id: this.firmIdFilter || undefined,
        sauda_id: this.saudaIdFilter || undefined,
        truck_id: this.truckIdFilter || undefined,
        party_id: this.appliedPartyId ?? undefined,
        from: this.appliedFromDate || undefined,
        to: this.appliedToDate || undefined,
        search: this.appliedSearchTerm || undefined,
        page: this.page,
        per_page: this.pageSize,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            if (requestId === this.listRequestSeq && this.isListLoading) {
              this.isListLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            if (requestId !== this.listRequestSeq) return;
            try {
              const rawItems = this.extractArrayFromResponse<JournalEntryApiItem>(res, [
                'journal_entries',
                'entries',
                'items',
              ]);
              this.journalEntries = rawItems.map((it) =>
                mapJournalEntryApiToView(it),
              );
              const resData = (res?.data ?? {}) as Record<string, unknown>;
              const meta = (
                resData['meta'] ??
                res['meta'] ??
                resData['pagination'] ??
                res['pagination'] ??
                res?.data ??
                res
              ) as { total?: number | string } | undefined;
              const total = Number(meta?.total ?? this.journalEntries.length);
              this.totalItems = isNaN(total) ? this.journalEntries.length : total;
            } finally {
              this.isListLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            if (requestId !== this.listRequestSeq) return;
            this.isListLoading = false;
            this.cdr.markForCheck();
            this.cdr.detectChanges();
            this.notificationService.show(
              this.extractErrorMessage(err, 'Failed to load journal entries.'),
              'error',
              3500,
            );
          });
        },
      });
  }

  onSearch(): void {
    if (
      this.fromDateFilter &&
      this.toDateFilter &&
      this.fromDateFilter > this.toDateFilter
    ) {
      this.notificationService.show(
        'From Date cannot be later than To Date.',
        'error',
        3000,
      );
      return;
    }

    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedPartyId = this.filterPartyId ? Number(this.filterPartyId) : null;
    this.appliedFromDate = this.fromDateFilter;
    this.appliedToDate = this.toDateFilter;
    this.showReset =
      this.appliedSearchTerm.length > 0 ||
      this.appliedPartyId !== null ||
      this.appliedFromDate.length > 0 ||
      this.appliedToDate.length > 0;
    this.loadJournalEntries(1);
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.filterPartyId = null;
    this.fromDateFilter = '';
    this.toDateFilter = '';
    this.appliedSearchTerm = '';
    this.appliedPartyId = null;
    this.appliedFromDate = '';
    this.appliedToDate = '';
    this.showReset = false;
    this.loadJournalEntries(1);
  }

  onPageChange(newPage: number): void {
    this.loadJournalEntries(newPage);
  }

  // ── Create & Update (Edit Prefill via Show-by-ID) ───────────────────────
  startEditById(id: string): void {
    this.viewMode = 'create';
    this.isEditMode = true;
    this.editingEntryId = String(id);
    this.editReason = '';
    this.isEntryLoading = true;

    this.journalEntryService
      .getJournalEntryById(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            if (this.isEntryLoading) {
              this.isEntryLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            try {
              const resData = res?.data as { journal_entry?: JournalEntryApiItem } | JournalEntryApiItem | undefined;
              const raw =
                (resData && !Array.isArray(resData) && 'journal_entry' in resData
                  ? resData.journal_entry
                  : undefined) ??
                (resData as JournalEntryApiItem | undefined) ??
                (res as unknown as JournalEntryApiItem);
              if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
                this.notificationService.show(
                  'Journal entry details could not be loaded for editing.',
                  'error',
                  3500,
                );
                return;
              }

              const entry = mapJournalEntryApiToView(raw);
              this.applyEntryToForm(entry);
            } finally {
              this.isEntryLoading = false;
              this.cdr.markForCheck();
              this.cdr.detectChanges();
            }
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isEntryLoading = false;
            this.cdr.markForCheck();
            this.cdr.detectChanges();
            this.notificationService.show(
              this.extractErrorMessage(
                err,
                'Failed to fetch journal entry details for edit.',
              ),
              'error',
              3500,
            );
          });
        },
      });
  }

  private applyEntryToForm(entry: JournalEntryViewRecord): void {
    this.editingEntryId = entry.id;
    this.editingVersion = entry.version || 1;
    this.selectedSaudaNo = entry.saudaNo || '';

    this.form = {
      entryDate: entry.entryDate || this.getLocalTodayDate(),
      saudaNo: entry.saudaNo || '',
      buyerId: entry.buyerId,
      buyerName: entry.buyerName,
      invoiceNo: entry.invoiceNo && entry.invoiceNo !== '—' ? entry.invoiceNo : null,
      dharamKanta: entry.dharamKanta,
      mudat: entry.mudat,
      labour: entry.labour,
      claim: entry.claim,
      brokerage: entry.brokerage,
      interest: entry.interest,
      warehouseRent: entry.warehouseRent,
      tds: entry.tds,
      other: entry.other,
      otherDetails: entry.otherDetails || '',
      narration: entry.narration || '',
    };

    this.dkQtyQtl = entry.dkQtyQtl;
    this.dkGm = entry.dkGm;
    this.dkRate = entry.dkRate;

    this.mudatQtyQtl = entry.mudatQtyQtl;
    this.mudatPercent = entry.mudatPercent;
    this.mudatRate = entry.mudatRate;

    this.labourQtyQtl = entry.labourQtyQtl;
    this.labourRate = entry.labourRate;

    this.claimRemarks = entry.claimRemarks || '';
    this.interestRemarks = entry.interestRemarks || '';
    this.warehouseRentRemarks = entry.warehouseRentRemarks || '';
    this.tdsRemarks = entry.tdsRemarks || '';

    this.brokerageQtyQtl = entry.brokerageQtyQtl;
    this.brokerageRate = entry.brokerageRate;

    this.otherDetails = entry.otherDetails || '';

    if (this.isInvoicesLoading) {
      this.pendingEditInvoiceSync = {
        invoiceNo: this.form.invoiceNo,
        partyId: entry.buyerId,
        partyName: entry.buyerName,
        saudaNo: entry.saudaNo,
        saudaType: entry.saudaType,
        brokeragePartyValues: entry.brokeragePartyValues,
      };
      this.filteredPartiesList =
        entry.buyerId && entry.buyerId > 0
          ? [{ id: entry.buyerId, name: entry.buyerName || `Party #${entry.buyerId}` }]
          : [];
    } else {
      this.syncInvoiceStateForEdit(
        this.form.invoiceNo,
        entry.buyerId,
        entry.buyerName,
        entry.saudaNo,
        entry.saudaType,
        entry.brokeragePartyValues,
      );
    }
  }

  saveJournalEntry(): void {
    if (this.isSubmitting) return;

    if (!this.form.entryDate) {
      this.notificationService.show(
        'Please select Voucher Date.',
        'error',
        3500,
      );
      return;
    }

    if (!this.form.invoiceNo) {
      this.notificationService.show(
        'Please select Invoice Number.',
        'error',
        3500,
      );
      return;
    }

    const effectiveBuyerId = Number(
      this.form.buyerId ||
        this.brokerageParty2?.id ||
        this.brokerageParty1?.id ||
        0,
    );

    if (!this.isBrokerageInvoice && !effectiveBuyerId) {
      this.notificationService.show(
        'Please select Party Name.',
        'error',
        3500,
      );
      return;
    }

    if (this.isEditMode && !this.editReason.trim()) {
      this.notificationService.show(
        'Please enter a revision reason for updating this journal entry.',
        'error',
        3500,
      );
      return;
    }

    let createPayload: JournalEntryCreatePayload | JournalBrokerageCreatePayload;

    if (this.isBrokerageInvoice) {
      const checkedAccordions = this.brokerageAccordions.filter(
        (acc) => acc.form.checked,
      );
      if (checkedAccordions.length === 0) {
        this.notificationService.show(
          'Please select at least one party (Party 1 or Party 2).',
          'error',
          3500,
        );
        return;
      }

      const buildPartyValue = (
        party: JournalPartyOption,
        partyForm: BrokeragePartyDeductionForm,
      ): JournalBrokeragePartyValuePayload =>
        partyForm.checked
          ? {
              party_id: Number(party.id),
              brokerage_qty_qtl: Number(partyForm.qtyQtl || 0),
              brokerage_rate: Number(partyForm.brokerageRate || 0),
              interest: Number(partyForm.interest || 0),
              tds: Number(partyForm.tds || 0),
              other: Number(partyForm.other || 0),
            }
          : {
              party_id: Number(party.id),
              brokerage_qty_qtl: 0,
              brokerage_rate: 0,
              interest: 0,
              tds: 0,
              other: 0,
            };

      const partyValues: JournalBrokerageCreatePayload['party_values'] = {};
      if (this.brokerageParty1) {
        partyValues.seller = buildPartyValue(
          this.brokerageParty1,
          this.brokeragePartyForms.party1,
        );
      }
      if (this.brokerageParty2) {
        partyValues.buyer = buildPartyValue(
          this.brokerageParty2,
          this.brokeragePartyForms.party2,
        );
      }

      createPayload = {
        entry_date: this.form.entryDate,
        invoice_no: String(this.form.invoiceNo).trim(),
        party_values: partyValues,
        ...(this.form.narration.trim()
          ? { narration: this.form.narration.trim() }
          : {}),
      };
    } else {
      createPayload = {
        entry_date: this.form.entryDate,
        buyer_id: effectiveBuyerId,
        invoice_no: String(this.form.invoiceNo).trim(),
        dk_gm: Number(this.dkGm || 0),
        mudat_percent: Number(this.mudatPercent || 0),
        labour_rate: Number(this.labourRate || 0),
        brokerage_rate: Number(this.brokerageRate || 0),
        claim: Number(this.form.claim || 0),
        claim_remarks: this.claimRemarks.trim() || null,
        interest: Number(this.form.interest || 0),
        warehouse_rent: Number(this.form.warehouseRent || 0),
        tds: Number(this.form.tds || 0),
        other: Number(this.form.other || 0),
        other_details: this.otherDetails.trim() || null,
        narration: this.form.narration.trim() || null,
      };
    }

    this.isSubmitting = true;
    const request$ =
      this.isEditMode && this.editingEntryId
        ? this.journalEntryService.updateJournalEntry(this.editingEntryId, {
            ...createPayload,
            reason: this.editReason.trim(),
            version: this.editingVersion,
          } as JournalEntryUpdatePayload | JournalBrokerageUpdatePayload)
        : this.journalEntryService.createJournalEntry(createPayload);

    request$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            this.isSubmitting = false;
            this.cdr.markForCheck();
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            const wasEditMode = this.isEditMode;
            const targetPage = wasEditMode ? this.page : 1;
            const msg =
              res?.message ||
              (wasEditMode
                ? 'Journal entry updated successfully.'
                : 'Journal entry created successfully.');
            this.isSubmitting = false;
            this.resetForm();
            this.viewMode = 'list';
            this.page = targetPage;
            this.isListLoading = true;
            this.notificationService.show(msg, 'success', 4000);
            this.cdr.markForCheck();
            this.cdr.detectChanges();

            const seqBefore = this.queryParamSeq;
            this.router
              .navigate([], {
                relativeTo: this.route,
                queryParams: { view: 'list' },
                replaceUrl: true,
              })
              .then(() => {
                if (this.queryParamSeq === seqBefore) {
                  this.loadJournalEntries(targetPage);
                }
              })
              .catch(() => {
                this.loadJournalEntries(targetPage);
              });
            this.loadInvoiceOptions();
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isSubmitting = false;
            this.cdr.markForCheck();
            this.cdr.detectChanges();
            this.notificationService.show(
              this.extractErrorMessage(
                err,
                this.isEditMode
                  ? 'Failed to update journal entry.'
                  : 'Failed to create journal entry.',
              ),
              'error',
              4000,
            );
          });
        },
      });
  }

  resetForm(): void {
    this.isSubmitting = false;
    this.isEditMode = false;
    this.editingEntryId = null;
    this.editingVersion = 1;
    this.editReason = '';
    this.selectedSaudaNo = '';
    this.selectedSaudaType = '';
    this.isBrokerageInvoice = false;
    this.brokerageParty1 = null;
    this.brokerageParty2 = null;
    this.selectedInvoiceOption = null;
    this.filteredPartiesList = [];
    this.pendingEditInvoiceSync = null;
    this.resetBrokeragePartyForms(0);

    this.form = {
      entryDate: this.getLocalTodayDate(),
      saudaNo: '',
      buyerId: null,
      buyerName: '',
      invoiceNo: null,
      dharamKanta: 0,
      mudat: 0,
      labour: 0,
      claim: 0,
      brokerage: 0,
      interest: 0,
      warehouseRent: 0,
      tds: 0,
      other: 0,
      otherDetails: '',
      narration: '',
    };

    this.dkQtyQtl = 0;
    this.dkGm = 500;
    this.dkRate = 0;

    this.mudatQtyQtl = 0;
    this.mudatPercent = 5;
    this.mudatRate = 0;

    this.labourQtyQtl = 0;
    this.labourRate = 12;

    this.claimRemarks = '';

    this.brokerageQtyQtl = 0;
    this.brokerageRate = 7;

    this.interestRemarks = '';
    this.warehouseRentRemarks = '';
    this.tdsRemarks = '';
    this.otherDetails = '';
  }

  // ── Delete Confirmation (Admin) ─────────────────────────────────────────
  openDeleteModal(entry: JournalEntryViewRecord): void {
    this.entryToDelete = entry;
    this.deleteReason = '';
    this.deleteError = '';
    this.isDeleteModalOpen = true;
  }

  closeDeleteModal(): void {
    this.isDeleteModalOpen = false;
    this.entryToDelete = null;
    this.deleteReason = '';
    this.deleteError = '';
  }

  confirmDelete(): void {
    if (!this.entryToDelete || this.isDeleting) return;
    const reason = this.deleteReason.trim();
    if (!reason) {
      this.deleteError = 'Please enter a reason for deleting this voucher.';
      return;
    }

    this.deleteError = '';
    this.isDeleting = true;

    this.journalEntryService
      .deleteJournalEntry(this.entryToDelete.id, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            this.isDeleting = false;
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            this.isDeleting = false;
            this.closeDeleteModal();
            this.cdr.detectChanges();
            this.notificationService.show(
              res?.message || 'Journal entry deleted successfully.',
              'success',
              3500,
            );
            this.loadJournalEntries(this.page);
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isDeleting = false;
            this.deleteError = this.extractErrorMessage(
              err,
              'Failed to delete journal entry.',
            );
            this.cdr.detectChanges();
          });
        },
      });
  }

  openDetailsPage(entry: JournalEntryViewRecord): void {
    this.router.navigate(['/admin/journal-entries', entry.id], {
      state: { entry },
    });
  }
}
