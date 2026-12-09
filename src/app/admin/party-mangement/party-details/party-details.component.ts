import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import {
  MastersService,
  PartyApiItem,
} from 'src/app/core/services/masters.service';
import {
  PaymentEntryCreatePayload,
  PaymentEntryService,
  PaymentEntryViewRecord,
  PaymentVoucherOption,
  mapPaymentEntryApiToView,
  mapPaymentVoucherOption,
} from 'src/app/core/services/payment-entry.service';
import {
  SaudaApiItem,
  SaudaService,
} from 'src/app/core/services/sauda.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

export interface PartyDetailProfile {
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

export interface PartySaudaRow {
  id: string;
  saudaNo: string;
  saudaDate: string;
  saudaType: string;
  clientFirm: string;
  commodity: string;
  quantityQtl: number;
  totalAmountInr: number;
  dueDate: string;
  status: string;
}

export interface PartyDropdownOption {
  id: number;
  name: string;
}

export interface PartyVoucherSelectItem {
  value: string;
  displayLabel: string;
  isManual?: boolean;
  option?: PaymentVoucherOption;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgSelectModule, NgxPaginationModule],
  selector: 'app-party-details',
  styleUrl: './party-details.component.scss',
  templateUrl: './party-details.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PartyDetailsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private mastersService = inject(MastersService);
  private paymentEntryService = inject(PaymentEntryService);
  private saudaService = inject(SaudaService);
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  selectedParty: PartyDetailProfile | null = null;
  isLoading = false;
  loadError = '';

  partySaudas: PartySaudaRow[] = [];
  partyPaymentEntries: PaymentEntryViewRecord[] = [];
  currentPartyId: string | null = null;

  pageSizeOptions = [10, 25, 50, 100];

  saudaPage = 1;
  saudaPageSize = 10;
  totalSaudas = 0;

  paymentPage = 1;
  paymentPageSize = 10;
  totalPayments = 0;

  isSaudasLoading = false;
  isPaymentsLoading = false;
  isPartiesLoading = false;
  isVoucherOptionsLoading = false;
  isSubmittingPayment = false;

  partiesList: PartyDropdownOption[] = [];
  voucherSelectItems: PartyVoucherSelectItem[] = [];

  showCreatePaymentModal = false;
  entryForm = {
    date: this.getLocalTodayDate(),
    partyId: null as number | null,
    journalEntryId: null as number | null,
    voucherDetails: null as string | null,
    received: null as number | null,
    payment: null as number | null,
    narration: '',
  };

  activeDetailTab: 'overview' | 'saudas' | 'payments' = 'overview';

  get totalPaymentsCount(): number {
    return this.totalPayments;
  }

  get saudaShowingStart(): number {
    if (this.totalSaudas === 0 || this.partySaudas.length === 0) return 0;
    return (this.saudaPage - 1) * this.saudaPageSize + 1;
  }

  get saudaShowingEnd(): number {
    if (this.totalSaudas === 0 || this.partySaudas.length === 0) return 0;
    return Math.min(
      this.saudaShowingStart + this.partySaudas.length - 1,
      this.totalSaudas,
    );
  }

  get paymentShowingStart(): number {
    if (this.totalPayments === 0 || this.partyPaymentEntries.length === 0) {
      return 0;
    }
    return (this.paymentPage - 1) * this.paymentPageSize + 1;
  }

  get paymentShowingEnd(): number {
    if (this.totalPayments === 0 || this.partyPaymentEntries.length === 0) {
      return 0;
    }
    return Math.min(
      this.paymentShowingStart + this.partyPaymentEntries.length - 1,
      this.totalPayments,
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
    const stateParty = history.state?.party as PartyDetailProfile | undefined;
    if (stateParty && stateParty.id) {
      this.selectedParty = stateParty;
    }

    this.loadPartiesFromLookup();

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (!id) {
          this.loadError = 'Invalid party ID.';
          return;
        }
        this.currentPartyId = id;
        this.saudaPage = 1;
        this.paymentPage = 1;
        this.fetchPartyDetails(id);
        this.loadPartySaudas(id, 1);
        this.loadPartyPaymentEntries(id, 1);
      });
  }

  private extractArrayFromResponse(res: any, keys: string[] = []): any[] {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.data)) return res.data;
    for (const k of keys) {
      if (Array.isArray(res?.[k])) return res[k];
      if (Array.isArray(res?.data?.[k])) return res.data[k];
    }
    if (Array.isArray(res?.data?.items)) return res.data.items;
    if (Array.isArray(res?.items)) return res.items;
    return [];
  }

  private extractErrorMessage(err: any, fallback: string): string {
    const validationErrors = err?.error?.errors;
    if (validationErrors && typeof validationErrors === 'object') {
      const firstKey = Object.keys(validationErrors)[0];
      const firstVal = validationErrors[firstKey];
      if (Array.isArray(firstVal) && firstVal[0]) return String(firstVal[0]);
      if (typeof firstVal === 'string' && firstVal) return firstVal;
    }
    return err?.error?.message || err?.message || fallback;
  }

  private mapParty(item: PartyApiItem): PartyDetailProfile {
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

  private mapSaudaApiToRow(item: SaudaApiItem): PartySaudaRow {
    const items = Array.isArray(item.items) ? item.items : [];
    const commodityNames = items
      .map((it) => String(it.product?.name ?? it.product_name ?? it.commodity ?? '').trim())
      .filter(Boolean);
    const commodity =
      item.commodities ||
      (commodityNames.length > 1
        ? `${commodityNames[0]} (+${commodityNames.length - 1})`
        : commodityNames[0] || '—');

    const itemsTotalQtl = items.reduce(
      (sum, it) => sum + (Number(it.weight_qtl ?? 0) || 0),
      0,
    );
    const quantityQtl =
      item.quantity_qtl !== undefined && item.quantity_qtl !== null
        ? Number(item.quantity_qtl)
        : item.total_weight_qtl !== undefined && item.total_weight_qtl !== null
          ? Number(item.total_weight_qtl)
          : itemsTotalQtl;

    const itemsTotalInr = items.reduce((sum, it) => {
      const w = Number(it.weight_qtl ?? 0) || 0;
      const r = Number(it.rate_per_kg ?? 0) || 0;
      const lineTotal =
        Number(it.line_total ?? it.total_amount ?? it.amount ?? 0) ||
        w * 100 * r;
      return sum + lineTotal;
    }, 0);
    const totalAmountInr =
      Number(
        item.total_amount ?? item.total_amount_inr ?? item.total_value ?? 0,
      ) || itemsTotalInr;

    return {
      id: String(item.id),
      saudaNo: item.sauda_no || item.sauda_number || `SAUDA-${item.id}`,
      saudaDate: String(item.sauda_date ?? '').slice(0, 10),
      saudaType: String(item.sauda_type || '—'),
      clientFirm: String(item.firm?.name ?? item.firm_name ?? '—'),
      commodity,
      quantityQtl: Number(quantityQtl.toFixed(3)),
      totalAmountInr,
      dueDate: item.due_date ? String(item.due_date).slice(0, 10) : '',
      status: String(item.status || 'Open'),
    };
  }

  private fetchPartyDetails(id: string): void {
    this.loadError = '';
    if (!this.selectedParty || String(this.selectedParty.id) !== String(id)) {
      this.isLoading = true;
    }

    this.mastersService
      .getPartyById(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          const item = res?.data?.party ?? res?.data ?? res;
          if (item && item.id) {
            this.selectedParty = this.mapParty(item);
          } else if (!this.selectedParty) {
            this.loadError = 'Party details not found.';
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          if (!this.selectedParty) {
            this.loadError = 'Failed to load party details.';
          }
          this.cdr.detectChanges();
        },
      });
  }

  private loadPartySaudas(
    partyId: number | string,
    page = this.saudaPage,
  ): void {
    this.isSaudasLoading = true;
    this.saudaPage = page;
    this.saudaService
      .getSaudas({
        party_id: partyId,
        page: this.saudaPage,
        per_page: this.saudaPageSize,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSaudasLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          const rawSaudas = this.extractArrayFromResponse(res, [
            'saudas',
            'items',
          ]);
          this.partySaudas = rawSaudas.map((it: SaudaApiItem) =>
            this.mapSaudaApiToRow(it),
          );
          const pagination =
            res?.data?.pagination ??
            res?.pagination ??
            res?.data?.meta ??
            res?.meta ??
            null;
          const total = Number(pagination?.total ?? this.partySaudas.length);
          this.totalSaudas = Number.isFinite(total)
            ? total
            : this.partySaudas.length;
          if (pagination?.current_page != null) {
            this.saudaPage = Number(pagination.current_page) || this.saudaPage;
          }
          if (pagination?.per_page != null) {
            this.saudaPageSize =
              Number(pagination.per_page) || this.saudaPageSize;
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.notificationService.show(
            this.extractErrorMessage(err, 'Failed to load party saudas.'),
            'error',
            3500,
          );
        },
      });
  }

  onSaudaPageChange(newPage: number): void {
    const partyId = this.selectedParty?.id ?? this.currentPartyId;
    if (!partyId) return;
    this.loadPartySaudas(partyId, newPage);
  }

  onSaudaPageSizeChange(): void {
    const partyId = this.selectedParty?.id ?? this.currentPartyId;
    if (!partyId) return;
    this.loadPartySaudas(partyId, 1);
  }

  private loadPartiesFromLookup(): void {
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
        next: (res: any) => {
          const data = res?.data ?? res ?? {};
          const rawParties = Array.isArray(data.parties)
            ? data.parties
            : this.extractArrayFromResponse(res, ['parties']);
          this.partiesList = rawParties
            .map((p: any) => ({
              id: Number(p.id),
              name: String(p.name || '').trim(),
            }))
            .filter((p: PartyDropdownOption) => p.id > 0 && p.name.length > 0)
            .sort((a: PartyDropdownOption, b: PartyDropdownOption) =>
              a.name.localeCompare(b.name),
            );
          this.cdr.detectChanges();
        },
        error: () => {
          if (this.selectedParty) {
            this.partiesList = [
              { id: this.selectedParty.id, name: this.selectedParty.name },
            ];
          }
        },
      });
  }

  loadPartyPaymentEntries(
    partyId: number | string,
    page = this.paymentPage,
  ): void {
    this.isPaymentsLoading = true;
    this.paymentPage = page;
    this.paymentEntryService
      .getPaymentEntries({
        party_id: partyId,
        page: this.paymentPage,
        per_page: this.paymentPageSize,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isPaymentsLoading = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          const rawItems = this.extractArrayFromResponse(res, [
            'payment_entries',
            'entries',
            'items',
          ]);
          this.partyPaymentEntries = rawItems.map((it: any) =>
            mapPaymentEntryApiToView(it),
          );
          const pagination =
            res?.data?.pagination ??
            res?.pagination ??
            res?.data?.meta ??
            res?.meta ??
            null;
          const fallbackTotal =
            res?.data?.totals?.entries ?? this.partyPaymentEntries.length;
          const total = Number(pagination?.total ?? fallbackTotal);
          this.totalPayments = Number.isFinite(total)
            ? total
            : this.partyPaymentEntries.length;
          if (pagination?.current_page != null) {
            this.paymentPage =
              Number(pagination.current_page) || this.paymentPage;
          }
          if (pagination?.per_page != null) {
            this.paymentPageSize =
              Number(pagination.per_page) || this.paymentPageSize;
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.notificationService.show(
            this.extractErrorMessage(
              err,
              'Failed to load party payment entries.',
            ),
            'error',
            3500,
          );
        },
      });
  }

  onPaymentPageChange(newPage: number): void {
    const partyId = this.selectedParty?.id ?? this.currentPartyId;
    if (!partyId) return;
    this.loadPartyPaymentEntries(partyId, newPage);
  }

  onPaymentPageSizeChange(): void {
    const partyId = this.selectedParty?.id ?? this.currentPartyId;
    if (!partyId) return;
    this.loadPartyPaymentEntries(partyId, 1);
  }

  onPartySelect(partyId: number | null | undefined): void {
    this.entryForm.partyId = partyId ? Number(partyId) : null;
    this.entryForm.journalEntryId = null;
    this.entryForm.voucherDetails = null;
    this.voucherSelectItems = [];

    if (!this.entryForm.partyId) {
      return;
    }

    this.fetchVoucherOptionsForParty(this.entryForm.partyId);
  }

  private fetchVoucherOptionsForParty(partyId: number): void {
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
        next: (res: any) => {
          const rawList = this.extractArrayFromResponse(res, [
            'vouchers',
            'voucher_options',
            'options',
            'journal_entries',
            'items',
          ]);
          const mapped = rawList
            .map((it: any) => mapPaymentVoucherOption(it))
            .filter(
              (opt: PaymentVoucherOption) =>
                opt.journalEntryId > 0 || opt.voucherNo.length > 0,
            );
          this.voucherSelectItems = mapped.map((opt) => ({
            value:
              opt.autofillVoucherDetails ||
              opt.voucherNo ||
              `JV-${opt.journalEntryId}`,
            displayLabel: opt.displayLabel,
            option: opt,
          }));
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.notificationService.show(
            this.extractErrorMessage(
              err,
              'Failed to load voucher options for party.',
            ),
            'error',
            3500,
          );
        },
      });
  }

  addManualVoucherTag = (term: string): PartyVoucherSelectItem => {
    const clean = term.trim().toUpperCase();
    return {
      value: clean,
      displayLabel: clean,
      isManual: true,
    };
  };

  onVoucherChange(value?: string | null): void {
    const cleanVal = (value ?? this.entryForm.voucherDetails ?? '').trim();
    if (!cleanVal) {
      this.entryForm.voucherDetails = null;
      this.entryForm.journalEntryId = null;
      return;
    }

    this.entryForm.voucherDetails = cleanVal;
    const matched = this.voucherSelectItems.find(
      (it) => it.value.toLowerCase() === cleanVal.toLowerCase(),
    );

    if (matched?.option) {
      const opt = matched.option;
      this.entryForm.journalEntryId = opt.journalEntryId || null;
      this.entryForm.voucherDetails =
        opt.autofillVoucherDetails || opt.voucherNo || cleanVal;
      this.entryForm.received = opt.autofillReceived;
      this.entryForm.payment = opt.autofillPaid;
      this.entryForm.narration = opt.autofillNarration ?? '';
    } else {
      this.entryForm.journalEntryId = null;
    }
  }

  openCreatePaymentModal(): void {
    this.resetEntryForm();
    this.showCreatePaymentModal = true;
    if (this.entryForm.partyId) {
      this.fetchVoucherOptionsForParty(this.entryForm.partyId);
    }
  }

  closeCreatePaymentModal(): void {
    this.showCreatePaymentModal = false;
  }

  resetEntryForm(): void {
    this.voucherSelectItems = [];
    this.entryForm = {
      date: this.getLocalTodayDate(),
      partyId: this.selectedParty?.id ?? null,
      journalEntryId: null,
      voucherDetails: null,
      received: null,
      payment: null,
      narration: '',
    };
  }

  savePaymentEntry(): void {
    if (this.isSubmittingPayment) return;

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

    const payload: PaymentEntryCreatePayload = {
      entry_date: this.entryForm.date,
      party_id: Number(this.entryForm.partyId),
      ...(this.entryForm.journalEntryId
        ? { journal_entry_id: Number(this.entryForm.journalEntryId) }
        : { voucher_details: voucher.toUpperCase() }),
      received_amount: recv,
      payment_amount: pay,
      narration: this.entryForm.narration.trim() || null,
    };

    this.isSubmittingPayment = true;
    this.paymentEntryService
      .createPaymentEntry(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSubmittingPayment = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.notificationService.show(
            res?.message || 'Payment entry recorded successfully.',
            'success',
            3500,
          );
          this.resetEntryForm();
          this.closeCreatePaymentModal();
          this.activeDetailTab = 'payments';
          if (this.selectedParty?.id) {
            this.loadPartyPaymentEntries(this.selectedParty.id, 1);
          }
        },
        error: (err: any) => {
          this.notificationService.show(
            this.extractErrorMessage(err, 'Failed to create payment entry.'),
            'error',
            4000,
          );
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

  goBack(): void {
    this.router.navigate(['/admin/party-management']);
  }

  editParty(): void {
    if (!this.selectedParty) return;
    this.router.navigate(['/admin/party-management'], {
      queryParams: { editId: this.selectedParty.id },
    });
  }
}
