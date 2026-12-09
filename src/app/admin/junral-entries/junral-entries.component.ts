import {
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
import { finalize } from 'rxjs/operators';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import {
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
}

interface JournalInvoiceOption {
  invoiceNo: string;
  displayLabel: string;
  invoiceId: number | null;
  saudaId: number | null;
  saudaNo: string;
  truckId: number | null;
  qtyQtl: number;
  ratePerKg: number;
  pendingAmount: number;
}

@Component({
  selector: 'app-junral-entries',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxPaginationModule, NgSelectModule],
  templateUrl: './junral-entries.component.html',
  styleUrl: './junral-entries.component.scss',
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

  // Lookup & API Data
  partiesList: JournalPartyOption[] = [];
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

  get totalAdjustments(): number {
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

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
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
          this.isPartiesLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res) => {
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
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(err, 'Failed to load parties from lookup.'),
            'error',
            3500,
          );
        },
      });
  }

  switchToCreate(): void {
    if (this.isEditMode) {
      this.resetForm();
    }
    this.viewMode = 'create';
  }

  switchToList(): void {
    this.viewMode = 'list';
    this.loadJournalEntries();
  }

  onPartySelect(buyerId: number | null | undefined): void {
    this.form.buyerId = buyerId ? Number(buyerId) : null;
    const matchedParty = this.partiesList.find((p) => p.id === this.form.buyerId);
    this.form.buyerName = matchedParty ? matchedParty.name : '';

    this.form.invoiceNo = null;
    this.selectedInvoiceOption = null;
    this.selectedSaudaNo = '';
    this.form.saudaNo = '';
    this.invoiceOptions = [];
    this.applyQtyAndRate(0, 0);

    if (!this.form.buyerId) {
      return;
    }

    this.fetchInvoiceOptionsForParty(this.form.buyerId);
  }

  private mapInvoiceOption(raw: JournalInvoiceOptionApiItem | string): JournalInvoiceOption {
    if (typeof raw === 'string') {
      const no = raw.trim();
      return {
        invoiceNo: no,
        displayLabel: no,
        invoiceId: null,
        saudaId: null,
        saudaNo: '',
        truckId: null,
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
    if (saudaNo) parts.push(`(${saudaNo})`);
    if (qtyQtl > 0) parts.push(`${qtyQtl} QTL`);

    return {
      invoiceNo,
      displayLabel: parts.join(' - '),
      invoiceId:
        raw.invoice_id != null
          ? Number(raw.invoice_id)
          : raw.id != null
            ? Number(raw.id)
            : null,
      saudaId: raw.sauda_id != null ? Number(raw.sauda_id) : null,
      saudaNo,
      truckId: raw.truck_id != null ? Number(raw.truck_id) : null,
      qtyQtl: Number(qtyQtl.toFixed(3)),
      ratePerKg,
      pendingAmount,
    };
  }

  private fetchInvoiceOptionsForParty(
    partyId: number,
    options?: { preserveExistingInvoice?: string | null; applyMissingQtyRateOnly?: boolean },
  ): void {
    this.isInvoicesLoading = true;
    this.journalEntryService
      .getInvoiceOptions(partyId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isInvoicesLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const rawList = this.extractArrayFromResponse<JournalInvoiceOptionApiItem | string>(res, [
            'invoices',
            'options',
            'invoice_options',
            'items',
          ]);
          const mapped = rawList
            .map((it) => this.mapInvoiceOption(it))
            .filter((opt: JournalInvoiceOption) => opt.invoiceNo.length > 0);

          const preserveNo = options?.preserveExistingInvoice?.trim();
          if (
            preserveNo &&
            !mapped.some(
              (m) => m.invoiceNo.toLowerCase() === preserveNo.toLowerCase(),
            )
          ) {
            mapped.unshift(this.mapInvoiceOption(preserveNo));
          }

          this.invoiceOptions = mapped;

          if (preserveNo) {
            const found =
              this.invoiceOptions.find(
                (o) => o.invoiceNo.toLowerCase() === preserveNo.toLowerCase(),
              ) || null;
            this.selectedInvoiceOption = found;
            if (found && options?.applyMissingQtyRateOnly) {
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
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(
              err,
              'Failed to load invoices for selected party.',
            ),
            'error',
            3500,
          );
        },
      });
  }

  onInvoiceSelect(invoiceNo: string | null | undefined): void {
    this.form.invoiceNo = invoiceNo ? String(invoiceNo).trim() : null;
    if (!this.form.invoiceNo) {
      this.selectedInvoiceOption = null;
      this.selectedSaudaNo = '';
      this.form.saudaNo = '';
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
      this.form.saudaNo = matched.saudaNo || '';
      if (matched.qtyQtl > 0 || matched.ratePerKg > 0) {
        this.applyQtyAndRate(matched.qtyQtl, matched.ratePerKg);
      }
      if (!this.form.narration) {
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

  // ── Listing API ─────────────────────────────────────────────────────────
  loadJournalEntries(page = this.page): void {
    this.isListLoading = true;
    this.page = page;

    this.journalEntryService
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
          this.isListLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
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
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(err, 'Failed to load journal entries.'),
            'error',
            3500,
          );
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
          this.isEntryLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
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
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(
              err,
              'Failed to fetch journal entry details for edit.',
            ),
            'error',
            3500,
          );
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

    if (entry.buyerId) {
      this.fetchInvoiceOptionsForParty(entry.buyerId, {
        preserveExistingInvoice: this.form.invoiceNo,
        applyMissingQtyRateOnly: true,
      });
    } else if (this.form.invoiceNo) {
      this.invoiceOptions = [this.mapInvoiceOption(this.form.invoiceNo)];
      this.selectedInvoiceOption = this.invoiceOptions[0];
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

    if (!this.form.buyerId) {
      this.notificationService.show(
        'Please select Buyer Party.',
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

    if (this.isEditMode && !this.editReason.trim()) {
      this.notificationService.show(
        'Please enter a revision reason for updating this journal entry.',
        'error',
        3500,
      );
      return;
    }

    const basePayload: JournalEntryCreatePayload = {
      entry_date: this.form.entryDate,
      buyer_id: Number(this.form.buyerId),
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

    this.isSubmitting = true;
    const request$ =
      this.isEditMode && this.editingEntryId
        ? this.journalEntryService.updateJournalEntry(this.editingEntryId, {
            ...basePayload,
            reason: this.editReason.trim(),
            version: this.editingVersion,
          } as JournalEntryUpdatePayload)
        : this.journalEntryService.createJournalEntry(basePayload);

    request$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            this.isSubmitting = false;
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            const wasEditMode = this.isEditMode;
            const msg =
              res?.message ||
              (wasEditMode
                ? 'Journal entry updated successfully.'
                : 'Journal entry created successfully.');
            this.isSubmitting = false;
            this.resetForm();
            this.viewMode = 'list';
            this.cdr.detectChanges();
            this.notificationService.show(msg, 'success', 4000);
            this.router.navigate([], {
              relativeTo: this.route,
              queryParams: { view: 'list' },
              replaceUrl: true,
            });
            this.loadJournalEntries(wasEditMode ? this.page : 1);
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isSubmitting = false;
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
    this.isEditMode = false;
    this.editingEntryId = null;
    this.editingVersion = 1;
    this.editReason = '';
    this.selectedSaudaNo = '';
    this.selectedInvoiceOption = null;
    this.invoiceOptions = [];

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
