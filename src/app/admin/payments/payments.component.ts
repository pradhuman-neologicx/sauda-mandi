import { HttpResponse } from '@angular/common/http';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import {
  PaymentEntryApiItem,
  PaymentEntryCreatePayload,
  PaymentEntryService,
  PaymentEntryUpdatePayload,
  PaymentEntryViewRecord,
  PaymentRawRevision,
  PaymentRevisionDiff,
  PaymentRevisionEntry,
  PaymentVoucherOption,
  PaymentVoucherOptionApiItem,
  mapPaymentEntryApiToView,
  mapPaymentVoucherOption,
} from '../../core/services/payment-entry.service';
import { ApiEnvelope } from '../../core/services/api.service';
import { MastersService } from '../../core/services/masters.service';
import { JwtService } from '../../core/services/jwt.service';
import { NotificationService } from '../../core/services/notificationnew.service';

interface PaymentPartyOption {
  id: number;
  name: string;
}

interface VoucherSelectItem {
  value: string;
  displayLabel: string;
  isManual?: boolean;
  option?: PaymentVoucherOption;
}

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxPaginationModule, NgSelectModule],
  templateUrl: './payments.component.html',
  styleUrl: './payments.component.scss',
})
export class PaymentsComponent implements OnInit {
  private paymentEntryService = inject(PaymentEntryService);
  private mastersService = inject(MastersService);
  private jwtService = inject(JwtService);
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  private csvRequestSub: Subscription | null = null;

  // Role check (Admin can edit/delete)
  isAdmin = true;

  // View & Modal state
  showCreateModal = false;
  showExcelUploadModal = false;
  showDetailModal = false;
  showDeleteModal = false;

  // Edit state
  isEditMode = false;
  editingEntryId: string | null = null;
  editingVersion = 1;
  editReason = '';

  // Loading states
  isPartiesLoading = false;
  isVoucherOptionsLoading = false;
  isListLoading = false;
  isEntryLoading = false;
  isSubmitting = false;
  isDetailLoading = false;
  isRevisionsLoading = false;
  isDeleting = false;
  isDownloadingTemplate = false;
  isDryRunningCsv = false;
  isImportingCsv = false;
  isExportingCsv = false;

  // Lookup & API Data
  partiesList: PaymentPartyOption[] = [];
  voucherOptions: PaymentVoucherOption[] = [];
  voucherSelectItems: VoucherSelectItem[] = [];
  selectedVoucherOption: PaymentVoucherOption | null = null;

  paymentEntries: PaymentEntryViewRecord[] = [];
  totalItems = 0;

  // Summary KPIs from API (with fallback calculation)
  summaryReceived: number | null = null;
  summaryPayment: number | null = null;

  // Detail & Revisions Modal state
  selectedDetailEntry: PaymentEntryViewRecord | null = null;
  detailRevisionsList: PaymentRevisionEntry[] = [];
  detailActiveTab: 'details' | 'revisions' = 'details';
  detailError = '';

  // Delete Modal state
  entryToDelete: PaymentEntryViewRecord | null = null;
  deleteReason = '';
  deleteError = '';

  // Entry Form (Create & Edit)
  entryForm = {
    date: this.getLocalTodayDate(),
    partyId: null as number | null,
    journalEntryId: null as number | null,
    voucherDetails: null as string | null,
    received: null as number | null,
    payment: null as number | null,
    narration: '',
  };

  // Filters & Search
  searchTerm = '';
  selectedPartyFilter: number | null = null;
  selectedTypeFilter = '';
  selectedSourceFilter = '';
  startDateFilter = '';
  endDateFilter = '';

  appliedSearchTerm = '';
  appliedPartyId: number | null = null;
  appliedType = '';
  appliedSource = '';
  appliedStartDate = '';
  appliedEndDate = '';
  showReset = false;

  // Pagination
  page = 1;
  pageSize = 15;

  // CSV Import & Dry Run Validation State
  selectedFile: File | null = null;
  isCsvDragOver = false;
  csvDryRunValidated = false;
  csvDryRunCanImport = false;
  csvDryRunMessage = '';
  csvDryRunTotalRows: number | null = null;
  csvDryRunValidRows: number | null = null;
  csvDryRunErrorRows: number | null = null;
  csvValidationErrors: Array<{
    row: string;
    field: string;
    message: string;
  }> = [];
  csvPreviewRows: Array<{
    date: string;
    voucherDetails: string;
    received: number;
    payment: number;
    partyName: string;
    narration: string;
  }> = [];

  typeFilterOptions = [
    { label: 'All Types', value: '' },
    { label: 'Received', value: 'received' },
    { label: 'Payment', value: 'payment' },
  ];

  sourceFilterOptions = [
    { label: 'All Sources', value: '' },
    { label: 'Manual', value: 'manual' },
    { label: 'CSV Import', value: 'csv' },
  ];

  get totalReceivedSum(): number {
    if (this.summaryReceived !== null) {
      return this.summaryReceived;
    }
    return this.paymentEntries.reduce(
      (sum, e) => sum + Number(e.receivedAmount || 0),
      0,
    );
  }

  get totalPaymentSum(): number {
    if (this.summaryPayment !== null) {
      return this.summaryPayment;
    }
    return this.paymentEntries.reduce(
      (sum, e) => sum + Number(e.paymentAmount || 0),
      0,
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
    this.loadPaymentEntries(1);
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
    return httpErr?.error?.message || httpErr?.message || fallback;
  }

  // ── Lookups ─────────────────────────────────────────────────────────────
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
            .filter((p: PaymentPartyOption) => p.id > 0 && p.name.length > 0)
            .sort((a: PaymentPartyOption, b: PaymentPartyOption) =>
              a.name.localeCompare(b.name),
            );
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(err, 'Failed to load parties.'),
            'error',
            3500,
          );
        },
      });
  }

  // ── Listing API ─────────────────────────────────────────────────────────
  loadPaymentEntries(page = this.page): void {
    this.isListLoading = true;
    this.page = page;

    this.paymentEntryService
      .getPaymentEntries({
        party_id: this.appliedPartyId ?? undefined,
        type: this.appliedType || undefined,
        source: this.appliedSource || undefined,
        from: this.appliedStartDate || undefined,
        to: this.appliedEndDate || undefined,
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
          const rawItems = this.extractArrayFromResponse<PaymentEntryApiItem>(res, [
            'payment_entries',
            'entries',
            'items',
          ]);
          this.paymentEntries = rawItems.map((it) =>
            mapPaymentEntryApiToView(it),
          );

          const dataObj = (res?.data ?? {}) as Record<string, unknown>;
          const metaObj = (
            dataObj['meta'] ??
            res['meta'] ??
            dataObj['pagination'] ??
            res['pagination'] ??
            res?.data ??
            res
          ) as { total?: number; summary?: Record<string, unknown> } | undefined;
          const total = Number(metaObj?.total ?? this.paymentEntries.length);
          this.totalItems = isNaN(total) ? this.paymentEntries.length : total;

          const summary = (
            dataObj['summary'] ??
            res['summary'] ??
            metaObj?.summary ??
            null
          ) as Record<string, unknown> | null;
          this.summaryReceived =
            summary?.['total_received'] != null
              ? Number(summary['total_received'])
              : summary?.['received_total'] != null
                ? Number(summary['received_total'])
                : null;
          this.summaryPayment =
            summary?.['total_payment'] != null
              ? Number(summary['total_payment'])
              : summary?.['total_paid'] != null
                ? Number(summary['total_paid'])
                : summary?.['payment_total'] != null
                  ? Number(summary['payment_total'])
                  : null;

          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(err, 'Failed to load payment entries.'),
            'error',
            3500,
          );
        },
      });
  }

  onSearch(): void {
    if (
      this.startDateFilter &&
      this.endDateFilter &&
      this.startDateFilter > this.endDateFilter
    ) {
      this.notificationService.show(
        'From Date cannot be later than To Date.',
        'error',
        3000,
      );
      return;
    }

    this.appliedSearchTerm = this.searchTerm.trim();
    this.appliedPartyId = this.selectedPartyFilter
      ? Number(this.selectedPartyFilter)
      : null;
    this.appliedType = this.selectedTypeFilter || '';
    this.appliedSource = this.selectedSourceFilter || '';
    this.appliedStartDate = this.startDateFilter;
    this.appliedEndDate = this.endDateFilter;

    this.showReset =
      this.appliedSearchTerm.length > 0 ||
      this.appliedPartyId !== null ||
      this.appliedType.length > 0 ||
      this.appliedSource.length > 0 ||
      this.appliedStartDate.length > 0 ||
      this.appliedEndDate.length > 0;

    this.loadPaymentEntries(1);
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.selectedPartyFilter = null;
    this.selectedTypeFilter = '';
    this.selectedSourceFilter = '';
    this.startDateFilter = '';
    this.endDateFilter = '';

    this.appliedSearchTerm = '';
    this.appliedPartyId = null;
    this.appliedType = '';
    this.appliedSource = '';
    this.appliedStartDate = '';
    this.appliedEndDate = '';
    this.showReset = false;

    this.loadPaymentEntries(1);
  }

  onPageChange(newPage: number): void {
    this.loadPaymentEntries(newPage);
  }

  // ── Create & Edit Modal ─────────────────────────────────────────────────
  openCreateModal(): void {
    this.isEditMode = false;
    this.editingEntryId = null;
    this.editingVersion = 1;
    this.editReason = '';
    this.resetEntryForm();
    this.showCreateModal = true;
  }

  openEditModal(entry: PaymentEntryViewRecord): void {
    if (!this.isAdmin) return;
    this.isEditMode = true;
    this.editingEntryId = entry.id;
    this.editingVersion = entry.version || 1;
    this.editReason = '';
    this.resetEntryForm();
    this.showCreateModal = true;
    this.isEntryLoading = true;

    this.paymentEntryService
      .getPaymentEntryById(entry.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isEntryLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const resData = res?.data as { payment_entry?: PaymentEntryApiItem } | PaymentEntryApiItem | undefined;
          const raw =
            (resData && !Array.isArray(resData) && 'payment_entry' in resData
              ? resData.payment_entry
              : undefined) ??
            (resData as PaymentEntryApiItem | undefined) ??
            (res as unknown as PaymentEntryApiItem);
          const fetched =
            raw && typeof raw === 'object' && !Array.isArray(raw) && raw.id
              ? mapPaymentEntryApiToView(raw)
              : entry;
          this.applyEntryToForm(fetched);
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(
              err,
              'Failed to fetch payment entry details for editing.',
            ),
            'error',
            3500,
          );
          this.applyEntryToForm(entry);
        },
      });
  }

  private applyEntryToForm(entry: PaymentEntryViewRecord): void {
    this.editingEntryId = entry.id;
    this.editingVersion = entry.version || 1;

    const voucherVal = entry.voucherDetails && entry.voucherDetails !== '—'
      ? entry.voucherDetails
      : null;

    this.entryForm = {
      date: entry.entryDate || this.getLocalTodayDate(),
      partyId: entry.partyId,
      journalEntryId: entry.journalEntryId,
      voucherDetails: voucherVal,
      received: entry.receivedAmount > 0 ? entry.receivedAmount : null,
      payment: entry.paymentAmount > 0 ? entry.paymentAmount : null,
      narration: entry.narration || '',
    };

    if (entry.partyId) {
      this.fetchVoucherOptionsForParty(entry.partyId, {
        preserveVoucher: voucherVal,
        preserveJournalEntryId: entry.journalEntryId,
      });
    } else if (voucherVal) {
      this.voucherSelectItems = [
        { value: voucherVal, displayLabel: voucherVal, isManual: true },
      ];
    }
  }

  closeCreateModal(): void {
    this.showCreateModal = false;
    this.isEditMode = false;
    this.editingEntryId = null;
    this.editReason = '';
  }

  onPartySelect(partyId: number | null | undefined): void {
    this.entryForm.partyId = partyId ? Number(partyId) : null;
    this.entryForm.journalEntryId = null;
    this.entryForm.voucherDetails = null;
    this.selectedVoucherOption = null;
    this.voucherOptions = [];
    this.voucherSelectItems = [];

    if (!this.entryForm.partyId) {
      return;
    }

    this.fetchVoucherOptionsForParty(this.entryForm.partyId);
  }

  private fetchVoucherOptionsForParty(
    partyId: number,
    options?: {
      preserveVoucher?: string | null;
      preserveJournalEntryId?: number | null;
    },
  ): void {
    this.isVoucherOptionsLoading = true;
    this.paymentEntryService
      .getVoucherOptions(partyId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isVoucherOptionsLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          const rawList = this.extractArrayFromResponse<PaymentVoucherOptionApiItem>(res, [
            'vouchers',
            'voucher_options',
            'options',
            'journal_entries',
            'items',
          ]);

          const mapped = rawList
            .map((it) => mapPaymentVoucherOption(it))
            .filter(
              (opt: PaymentVoucherOption) =>
                opt.journalEntryId > 0 || opt.voucherNo.length > 0,
            );

          this.voucherOptions = mapped;
          const items: VoucherSelectItem[] = mapped.map((opt) => ({
            value:
              opt.autofillVoucherDetails ||
              opt.voucherNo ||
              `JV-${opt.journalEntryId}`,
            displayLabel: opt.displayLabel,
            option: opt,
          }));

          const preserve = options?.preserveVoucher?.trim();
          if (preserve) {
            const exists = items.some(
              (i) => i.value.toLowerCase() === preserve.toLowerCase(),
            );
            if (!exists) {
              items.unshift({
                value: preserve,
                displayLabel: preserve,
                isManual: !options?.preserveJournalEntryId,
              });
            }
          }

          this.voucherSelectItems = items;
          if (preserve) {
            const matched = items.find(
              (i) => i.value.toLowerCase() === preserve.toLowerCase(),
            );
            this.selectedVoucherOption = matched?.option ?? null;
            if (matched?.option?.journalEntryId) {
              this.entryForm.journalEntryId = matched.option.journalEntryId;
            }
          }
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          this.notificationService.show(
            this.extractErrorMessage(
              err,
              'Failed to load voucher options for selected party.',
            ),
            'error',
            3500,
          );
        },
      });
  }

  addManualVoucherTag = (term: string): VoucherSelectItem => {
    const clean = term.trim().toUpperCase();
    return {
      value: clean,
      displayLabel: clean,
      isManual: true,
    };
  };

  onVoucherChange(selectedValue: string | null | undefined): void {
    const cleanVal = (selectedValue ?? '').trim();
    if (!cleanVal) {
      this.entryForm.voucherDetails = null;
      this.entryForm.journalEntryId = null;
      this.selectedVoucherOption = null;
      return;
    }

    this.entryForm.voucherDetails = cleanVal;
    const matchedItem = this.voucherSelectItems.find(
      (it) => it.value.toLowerCase() === cleanVal.toLowerCase(),
    );

    if (matchedItem?.option) {
      const opt = matchedItem.option;
      this.selectedVoucherOption = opt;
      this.entryForm.journalEntryId = opt.journalEntryId || null;
      this.entryForm.voucherDetails =
        opt.autofillVoucherDetails || opt.voucherNo || cleanVal;

      if (!this.isEditMode) {
        this.entryForm.received = opt.autofillReceived;
        this.entryForm.payment = opt.autofillPaid;
        this.entryForm.narration = opt.autofillNarration ?? '';
      }
    } else {
      this.selectedVoucherOption = null;
      this.entryForm.journalEntryId = null;
    }
  }

  savePaymentEntry(): void {
    if (this.isSubmitting) return;

    if (!this.entryForm.date) {
      this.notificationService.show('Please select Date.', 'error', 3500);
      return;
    }

    if (!this.entryForm.partyId) {
      this.notificationService.show('Please select a Party.', 'error', 3500);
      return;
    }

    const voucher = (this.entryForm.voucherDetails || '').trim();
    if (!voucher && !this.entryForm.journalEntryId) {
      this.notificationService.show(
        'Please select or enter Voucher Details.',
        'error',
        3500,
      );
      return;
    }

    const recv = Number(this.entryForm.received || 0);
    const pay = Number(this.entryForm.payment || 0);

    if (recv <= 0 && pay <= 0) {
      this.notificationService.show(
        'Please enter either a Received amount or Payment amount.',
        'error',
        3500,
      );
      return;
    }

    if (this.isEditMode && !this.editReason.trim()) {
      this.notificationService.show(
        'Please enter a revision reason for updating this payment entry.',
        'error',
        3500,
      );
      return;
    }

    this.isSubmitting = true;

    if (this.isEditMode && this.editingEntryId) {
      const updatePayload: PaymentEntryUpdatePayload = {
        entry_date: this.entryForm.date,
        party_id: Number(this.entryForm.partyId),
        ...(this.entryForm.journalEntryId
          ? { journal_entry_id: Number(this.entryForm.journalEntryId) }
          : {}),
        ...(voucher ? { voucher_details: voucher } : {}),
        received_amount: recv,
        payment_amount: pay,
        narration: this.entryForm.narration.trim() || null,
        reason: this.editReason.trim(),
        version: this.editingVersion,
      };

      this.paymentEntryService
        .updatePaymentEntry(this.editingEntryId, updatePayload)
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
              this.isSubmitting = false;
              this.closeCreateModal();
              this.cdr.detectChanges();
              this.notificationService.show(
                res?.message || 'Payment entry updated successfully.',
                'success',
                3500,
              );
              this.loadPaymentEntries(this.page);
            });
          },
          error: (err: unknown) => {
            this.ngZone.run(() => {
              this.isSubmitting = false;
              this.cdr.detectChanges();
              this.notificationService.show(
                this.extractErrorMessage(err, 'Failed to update payment entry.'),
                'error',
                4000,
              );
            });
          },
        });
      return;
    }

    const createPayload: PaymentEntryCreatePayload = {
      entry_date: this.entryForm.date,
      party_id: Number(this.entryForm.partyId),
      ...(this.entryForm.journalEntryId
        ? { journal_entry_id: Number(this.entryForm.journalEntryId) }
        : { voucher_details: voucher.toUpperCase() }),
      received_amount: recv,
      payment_amount: pay,
      narration: this.entryForm.narration.trim() || null,
    };

    this.paymentEntryService
      .createPaymentEntry(createPayload)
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
            this.isSubmitting = false;
            this.resetEntryForm();
            this.closeCreateModal();
            this.cdr.detectChanges();
            this.notificationService.show(
              res?.message || 'Payment entry recorded successfully.',
              'success',
              3500,
            );
            this.loadPaymentEntries(1);
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isSubmitting = false;
            this.cdr.detectChanges();
            this.notificationService.show(
              this.extractErrorMessage(err, 'Failed to create payment entry.'),
              'error',
              4000,
            );
          });
        },
      });
  }

  resetEntryForm(): void {
    this.selectedVoucherOption = null;
    this.voucherOptions = [];
    this.voucherSelectItems = [];
    this.entryForm = {
      date: this.getLocalTodayDate(),
      partyId: null,
      journalEntryId: null,
      voucherDetails: null,
      received: null,
      payment: null,
      narration: '',
    };
  }

  // ── Show Payment Entry & Revisions Modal ────────────────────────────────
  openDetailModal(entry: PaymentEntryViewRecord): void {
    this.selectedDetailEntry = entry;
    this.detailRevisionsList = [];
    this.detailActiveTab = 'details';
    this.detailError = '';
    this.showDetailModal = true;
    this.isDetailLoading = true;
    this.isRevisionsLoading = true;

    forkJoin({
      detail: this.paymentEntryService
        .getPaymentEntryById(entry.id)
        .pipe(catchError((err: unknown) => of({ __error: err } as { __error: unknown }))),
      revisions: this.paymentEntryService
        .getPaymentEntryRevisions(entry.id)
        .pipe(catchError(() => of(null))),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isDetailLoading = false;
          this.isRevisionsLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe(({ detail, revisions }) => {
        const detailErr = (detail as { __error?: unknown } | null)?.__error;
        if (detail && !detailErr) {
          const envelope = detail as ApiEnvelope<{ payment_entry?: PaymentEntryApiItem } & PaymentEntryApiItem>;
          const raw =
            (envelope?.data as { payment_entry?: PaymentEntryApiItem } | undefined)?.payment_entry ??
            (envelope?.data as PaymentEntryApiItem | undefined) ??
            (detail as unknown as PaymentEntryApiItem);
          if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.id) {
            this.selectedDetailEntry = mapPaymentEntryApiToView(raw);
            if (Array.isArray(raw.revisions) && !revisions) {
              this.detailRevisionsList = raw.revisions.map(
                (r: PaymentRawRevision, idx: number) => this.mapRevisionEntry(r, idx),
              );
            }
          }
        } else if (!this.selectedDetailEntry) {
          const err = detailErr;
          this.detailError = this.extractErrorMessage(
            err,
            'Failed to load payment entry details.',
          );
        }

        if (revisions) {
          const revData = revisions.data as { revisions?: PaymentRawRevision[]; items?: PaymentRawRevision[] } | PaymentRawRevision[] | undefined;
          const rawRevs =
            (!Array.isArray(revData) ? revData?.revisions ?? revData?.items : undefined) ??
            (revisions['revisions'] as PaymentRawRevision[] | undefined) ??
            (Array.isArray(revData) ? revData : []) ??
            [];
          this.detailRevisionsList = (
            Array.isArray(rawRevs) ? rawRevs : []
          ).map((r: PaymentRawRevision, idx: number) => this.mapRevisionEntry(r, idx));
        }

        this.cdr.detectChanges();
      });
  }

  closeDetailModal(): void {
    this.showDetailModal = false;
    this.selectedDetailEntry = null;
    this.detailRevisionsList = [];
    this.detailError = '';
  }

  private formatAuditTimestamp(value: string | null | undefined): string {
    if (!value) return '—';
    const d = new Date(value);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleString();
  }

  private mapDiffChanges(rawChanges: unknown): PaymentRevisionDiff[] {
    if (Array.isArray(rawChanges)) {
      return rawChanges.map((item) => {
        const c = (item ?? {}) as Record<string, unknown>;
        return {
          field: String(c['field'] ?? c['key'] ?? c['attribute'] ?? '—'),
          oldValue: c['old_value'] ?? c['oldValue'] ?? c['from'] ?? c['before'] ?? '—',
          newValue: c['new_value'] ?? c['newValue'] ?? c['to'] ?? c['after'] ?? '—',
        };
      });
    }
    if (rawChanges && typeof rawChanges === 'object') {
      return Object.entries(rawChanges as Record<string, unknown>).map(([field, rawVal]) => {
        const val = (typeof rawVal === 'object' && rawVal !== null
          ? rawVal
          : null) as Record<string, unknown> | null;
        return {
          field,
          oldValue:
            val?.['old_value'] ?? val?.['oldValue'] ?? val?.['old'] ?? val?.['from'] ?? '—',
          newValue:
            val?.['new_value'] ??
            val?.['newValue'] ??
            val?.['new'] ??
            val?.['to'] ??
            String(rawVal ?? '—'),
        };
      });
    }
    return [];
  }

  private mapRevisionEntry(r: PaymentRawRevision, idx: number): PaymentRevisionEntry {
    const changedBy =
      typeof r?.changed_by === 'object' && r?.changed_by !== null
        ? r.changed_by.name
        : typeof r?.created_by === 'object' && r?.created_by !== null
          ? r.created_by.name
          : String(
              r?.changed_by_name ??
                r?.changed_by ??
                r?.user?.name ??
                r?.created_by ??
                'System',
            );

    const actionRaw = String(r?.action ?? r?.event ?? 'Updated').trim();
    const action = actionRaw
      ? actionRaw.charAt(0).toUpperCase() + actionRaw.slice(1)
      : 'Updated';

    return {
      version: Number(r?.version ?? r?.revision_no ?? idx + 1),
      action,
      changedBy,
      changedAt: this.formatAuditTimestamp(
        r?.changed_at ?? r?.created_at ?? r?.updated_at,
      ),
      reason: String(r?.reason ?? r?.revision_reason ?? '—'),
      changes: this.mapDiffChanges(
        r?.changes ?? r?.diff ?? r?.changed_fields ?? r?.payload,
      ),
    };
  }

  // ── Delete Confirmation (Admin) ─────────────────────────────────────────
  openDeleteModal(entry: PaymentEntryViewRecord): void {
    if (!this.isAdmin) return;
    this.entryToDelete = entry;
    this.deleteReason = '';
    this.deleteError = '';
    this.showDeleteModal = true;
  }

  closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.entryToDelete = null;
    this.deleteReason = '';
    this.deleteError = '';
  }

  confirmDelete(): void {
    if (!this.entryToDelete || this.isDeleting) return;
    const reason = this.deleteReason.trim();
    if (!reason) {
      this.deleteError = 'Please enter a reason for deleting this payment entry.';
      return;
    }

    this.deleteError = '';
    this.isDeleting = true;

    this.paymentEntryService
      .deletePaymentEntry(this.entryToDelete.id, reason)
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
              res?.message || 'Payment entry deleted successfully.',
              'success',
              3500,
            );
            this.loadPaymentEntries(this.page);
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isDeleting = false;
            this.deleteError = this.extractErrorMessage(
              err,
              'Failed to delete payment entry.',
            );
            this.cdr.detectChanges();
          });
        },
      });
  }

  // ==========================================
  // CSV TEMPLATE, DRY-RUN VALIDATION, IMPORT & EXPORT
  // ==========================================
  private resetCsvImportState(): void {
    this.csvDryRunValidated = false;
    this.csvDryRunCanImport = false;
    this.csvDryRunMessage = '';
    this.csvDryRunTotalRows = null;
    this.csvDryRunValidRows = null;
    this.csvDryRunErrorRows = null;
    this.csvValidationErrors = [];
    this.csvPreviewRows = [];
  }

  openExcelUploadModal(): void {
    this.csvRequestSub?.unsubscribe();
    this.csvRequestSub = null;
    this.isDryRunningCsv = false;
    this.isImportingCsv = false;
    this.selectedFile = null;
    this.resetCsvImportState();
    this.showExcelUploadModal = true;
  }

  closeExcelUploadModal(): void {
    this.csvRequestSub?.unsubscribe();
    this.csvRequestSub = null;
    this.isDryRunningCsv = false;
    this.isImportingCsv = false;
    this.showExcelUploadModal = false;
    this.selectedFile = null;
    this.resetCsvImportState();
  }

  onFileSelected(event: Event): void {
    const input = event?.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    this.processSelectedCsvFile(file);
    if (input) {
      input.value = '';
    }
  }

  onCsvDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.isDryRunningCsv && !this.isImportingCsv) {
      this.isCsvDragOver = true;
    }
  }

  onCsvDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isCsvDragOver = false;
  }

  onCsvDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isCsvDragOver = false;
    if (this.isDryRunningCsv || this.isImportingCsv) return;

    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    this.processSelectedCsvFile(file);
  }

  private processSelectedCsvFile(file: File): void {
    this.selectedFile = file;
    this.resetCsvImportState();
    this.runCsvDryRun(file);
  }

  runCsvDryRun(file: File | null = this.selectedFile): void {
    if (!file || this.isImportingCsv) return;

    this.csvRequestSub?.unsubscribe();
    this.isDryRunningCsv = true;
    this.resetCsvImportState();
    this.cdr.detectChanges();

    this.csvRequestSub = this.paymentEntryService
      .importPaymentEntriesCsv(file, true)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            this.isDryRunningCsv = false;
            this.csvRequestSub = null;
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            this.isDryRunningCsv = false;
            try {
              this.applyCsvImportResponse(res, true);
            } catch {
              this.csvDryRunValidated = true;
              this.csvDryRunCanImport = false;
              this.csvDryRunMessage =
                'Unexpected validation response from server.';
            }
            this.cdr.detectChanges();

            if (this.csvDryRunCanImport) {
              this.notificationService.show(
                this.csvDryRunMessage ||
                  'CSV validation passed. Ready to import.',
                'success',
                3000,
              );
            } else {
              this.notificationService.show(
                this.csvDryRunMessage ||
                  'CSV validation found issues. Please review errors.',
                'error',
                4000,
              );
            }
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isDryRunningCsv = false;
            try {
              this.applyCsvImportError(err);
            } catch {
              this.csvDryRunValidated = true;
              this.csvDryRunCanImport = false;
              this.csvDryRunMessage = 'CSV validation failed.';
            }
            this.cdr.detectChanges();
            this.notificationService.show(
              this.csvDryRunMessage || 'CSV validation failed.',
              'error',
              4000,
            );
          });
        },
      });
  }

  confirmExcelImport(): void {
    if (
      !this.selectedFile ||
      !this.csvDryRunValidated ||
      !this.csvDryRunCanImport ||
      this.isDryRunningCsv ||
      this.isImportingCsv
    ) {
      return;
    }

    this.csvRequestSub?.unsubscribe();
    this.isImportingCsv = true;
    this.cdr.detectChanges();

    this.csvRequestSub = this.paymentEntryService
      .importPaymentEntriesCsv(this.selectedFile, false)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            this.isImportingCsv = false;
            this.csvRequestSub = null;
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe({
        next: (res: ApiEnvelope) => {
          this.ngZone.run(() => {
            this.isImportingCsv = false;
            try {
              this.applyCsvImportResponse(res, false);
            } catch {
              this.csvDryRunValidated = true;
              this.csvDryRunCanImport = false;
              this.csvDryRunMessage =
                'Unexpected response while importing CSV.';
            }

            if (
              this.csvValidationErrors.length > 0 ||
              !this.csvDryRunCanImport
            ) {
              this.cdr.detectChanges();
              this.notificationService.show(
                this.csvDryRunMessage ||
                  'CSV import completed with validation errors.',
                'error',
                4500,
              );
              return;
            }

            this.notificationService.show(
              this.csvDryRunMessage ||
                'CSV payment entries imported successfully.',
              'success',
              3500,
            );
            this.showExcelUploadModal = false;
            this.selectedFile = null;
            this.resetCsvImportState();
            this.cdr.detectChanges();
            this.loadPaymentEntries(1);
          });
        },
        error: (err: unknown) => {
          this.ngZone.run(() => {
            this.isImportingCsv = false;
            try {
              this.applyCsvImportError(err);
            } catch {
              this.csvDryRunValidated = true;
              this.csvDryRunCanImport = false;
              this.csvDryRunMessage = 'Failed to import CSV.';
            }
            this.cdr.detectChanges();
            this.notificationService.show(
              this.csvDryRunMessage || 'Failed to import CSV.',
              'error',
              4000,
            );
          });
        },
      });
  }

  downloadSampleExcel(): void {
    if (this.isDownloadingTemplate) return;
    this.isDownloadingTemplate = true;

    this.paymentEntryService
      .downloadImportTemplate()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            this.isDownloadingTemplate = false;
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe({
        next: (res: HttpResponse<Blob>) => {
          this.ngZone.run(() => {
            this.isDownloadingTemplate = false;
            this.cdr.detectChanges();
            this.triggerBlobDownload(
              res,
              'payment_entries_import_template.csv',
            );
            this.notificationService.show(
              'Import template CSV downloaded successfully.',
              'success',
              3000,
            );
          });
        },
        error: () => {
          this.ngZone.run(() => {
            this.isDownloadingTemplate = false;
            this.cdr.detectChanges();
          });
        },
      });
  }

  exportReportToCsv(): void {
    if (this.isExportingCsv) return;
    this.isExportingCsv = true;

    this.paymentEntryService
      .exportPaymentEntriesCsv({
        party_id: this.appliedPartyId ?? undefined,
        type: this.appliedType || undefined,
        source: this.appliedSource || undefined,
        from: this.appliedStartDate || undefined,
        to: this.appliedEndDate || undefined,
        search: this.appliedSearchTerm || undefined,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.ngZone.run(() => {
            this.isExportingCsv = false;
            this.cdr.detectChanges();
          });
        }),
      )
      .subscribe({
        next: (res: HttpResponse<Blob>) => {
          this.ngZone.run(() => {
            this.isExportingCsv = false;
            this.cdr.detectChanges();
            this.triggerBlobDownload(
              res,
              `payment_entries_${this.getLocalTodayDate()}.csv`,
            );
            this.notificationService.show(
              'CSV exported and downloaded successfully.',
              'success',
              3000,
            );
          });
        },
        error: () => {
          this.ngZone.run(() => {
            this.isExportingCsv = false;
            this.cdr.detectChanges();
          });
        },
      });
  }

  private triggerBlobDownload(
    res: HttpResponse<Blob>,
    fallbackFilename: string,
  ): void {
    const blob =
      res.body ?? new Blob([], { type: 'text/csv;charset=utf-8;' });
    const disposition = res.headers?.get('content-disposition') || '';
    const match = /filename\*?=(?:UTF-8''|")?([^";\n]+)"?/i.exec(disposition);
    const filename = match?.[1]
      ? decodeURIComponent(match[1].trim())
      : fallbackFilename;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  private toOptionalCount(val: unknown): number | null {
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }

  private normalizeCsvErrors(
    rawErrors: unknown,
  ): Array<{ row: string; field: string; message: string }> {
    const out: Array<{ row: string; field: string; message: string }> = [];
    if (!rawErrors) return out;

    if (Array.isArray(rawErrors)) {
      for (const item of rawErrors) {
        if (typeof item === 'string') {
          out.push({ row: '—', field: '—', message: item });
        } else if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const rowVal =
            obj['row'] ?? obj['row_number'] ?? obj['line'] ?? obj['index'];
          const fieldVal =
            obj['field'] ?? obj['column'] ?? obj['attribute'] ?? '—';
          const msgVal =
            obj['message'] ??
            (Array.isArray(obj['messages'])
              ? obj['messages'].join(' | ')
              : obj['messages']) ??
            obj['error'] ??
            (Array.isArray(obj['errors'])
              ? obj['errors'].join(', ')
              : obj['errors']) ??
            JSON.stringify(obj);
          out.push({
            row: rowVal !== undefined && rowVal !== null ? String(rowVal) : '—',
            field: String(fieldVal || '—'),
            message: String(msgVal || 'Validation failed'),
          });
        }
      }
      return out;
    }

    if (typeof rawErrors === 'object') {
      for (const [key, val] of Object.entries(
        rawErrors as Record<string, unknown>,
      )) {
        const msg = Array.isArray(val) ? val.join(', ') : String(val ?? '');
        if (msg.trim()) {
          out.push({ row: '—', field: key, message: msg });
        }
      }
    }

    return out;
  }

  private applyCsvImportResponse(res: ApiEnvelope, isDryRun: boolean): void {
    const payload = (
      res?.data && typeof res.data === 'object' ? res.data : res
    ) as Record<string, unknown>;
    const summary = (
      payload?.['summary'] && typeof payload['summary'] === 'object'
        ? payload['summary']
        : payload
    ) as Record<string, unknown>;

    this.csvDryRunValidated = isDryRun ? true : this.csvDryRunValidated;
    this.csvDryRunMessage = String(res?.message ?? payload?.['message'] ?? '').trim();
    this.csvDryRunTotalRows = this.toOptionalCount(
      summary?.['total_rows'] ?? summary?.['total'] ?? payload?.['total_rows'],
    );
    this.csvDryRunValidRows = this.toOptionalCount(
      summary?.['valid_rows'] ??
        summary?.['valid_count'] ??
        summary?.['imported_rows'] ??
        summary?.['imported_count'] ??
        summary?.['created_count'] ??
        payload?.['valid_rows'],
    );
    this.csvDryRunErrorRows = this.toOptionalCount(
      summary?.['error_rows'] ??
        summary?.['invalid_rows'] ??
        summary?.['error_count'] ??
        summary?.['failed_count'] ??
        payload?.['error_rows'] ??
        payload?.['invalid_rows'],
    );

    const rawErrors =
      payload?.['errors'] ??
      payload?.['row_errors'] ??
      payload?.['validation_errors'] ??
      payload?.['failed_rows'] ??
      res?.['errors'];
    this.csvValidationErrors = this.normalizeCsvErrors(rawErrors);

    const rawPreview =
      payload?.['rows'] ??
      payload?.['preview'] ??
      payload?.['valid_entries'] ??
      payload?.['items'] ??
      [];
    this.csvPreviewRows = Array.isArray(rawPreview)
      ? rawPreview.map((item) => {
          const r = (item ?? {}) as Record<string, unknown>;
          const party = r['party'] as { name?: string } | undefined;
          return {
            date: String(r['entry_date'] ?? r['date'] ?? '').slice(0, 10) || '—',
            voucherDetails: String(
              r['voucher_details'] ?? r['voucher_no'] ?? '—',
            ).trim(),
            received: Number(r['received_amount'] ?? r['received'] ?? 0) || 0,
            payment: Number(r['payment_amount'] ?? r['payment'] ?? 0) || 0,
            partyName: String(
              party?.name ?? r['party_name'] ?? r['account_name'] ?? '—',
            ).trim(),
            narration: String(r['narration'] ?? '').trim(),
          };
        })
      : [];

    const explicitCanImport = payload?.['can_import'] ?? payload?.['valid'];
    const hasErrors =
      this.csvValidationErrors.length > 0 ||
      (this.csvDryRunErrorRows !== null && this.csvDryRunErrorRows > 0);
    const hasZeroRows =
      this.csvDryRunTotalRows === 0 ||
      (this.csvDryRunValidRows === 0 && this.csvPreviewRows.length === 0);

    this.csvDryRunCanImport =
      !hasErrors &&
      !hasZeroRows &&
      (typeof explicitCanImport === 'boolean' ? explicitCanImport : true);
  }

  private applyCsvImportError(err: unknown): void {
    const httpErr = err as { error?: Record<string, unknown> } | undefined;
    const errBody = (httpErr?.error && typeof httpErr.error === 'object' ? httpErr.error : {}) as Record<string, unknown>;
    const payload = (
      errBody?.['data'] && typeof errBody['data'] === 'object' ? errBody['data'] : errBody
    ) as Record<string, unknown>;

    this.csvDryRunValidated = true;
    this.csvDryRunCanImport = false;
    this.csvDryRunMessage = this.extractErrorMessage(
      err,
      'CSV validation failed.',
    );

    const summary = (
      payload?.['summary'] && typeof payload['summary'] === 'object'
        ? payload['summary']
        : payload
    ) as Record<string, unknown>;
    this.csvDryRunTotalRows = this.toOptionalCount(
      summary?.['total_rows'] ?? summary?.['total'] ?? payload?.['total_rows'],
    );
    this.csvDryRunValidRows = this.toOptionalCount(
      summary?.['valid_rows'] ?? summary?.['valid_count'] ?? payload?.['valid_rows'],
    );
    this.csvDryRunErrorRows = this.toOptionalCount(
      summary?.['error_rows'] ??
        summary?.['invalid_rows'] ??
        summary?.['error_count'] ??
        payload?.['error_rows'],
    );

    const validationErrors = (err as { validationErrors?: unknown } | undefined)?.validationErrors;
    this.csvValidationErrors = this.normalizeCsvErrors(
      payload?.['errors'] ??
        payload?.['row_errors'] ??
        payload?.['validation_errors'] ??
        payload?.['failed_rows'] ??
        errBody?.['errors'] ??
        validationErrors,
    );
  }
}
