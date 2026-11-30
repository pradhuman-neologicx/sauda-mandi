import { Component, OnInit, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import { combineLatest } from 'rxjs';
import {
  SaudaErpMockService,
  JournalEntryRecord,
  InvoiceRecord,
  SaudaRecord,
  TruckEntryRecord,
} from '../../core/services/sauda-erp-mock.service';
import { NotificationService } from '../../core/services/notificationnew.service';

@Component({
  selector: 'app-junral-entries',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxPaginationModule, NgSelectModule],
  templateUrl: './junral-entries.component.html',
  styleUrl: './junral-entries.component.scss',
})
export class JunralEntriesComponent implements OnInit {
  private erpService = inject(SaudaErpMockService);
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);

  // View state: 'list' or 'create'
  viewMode: 'list' | 'create' = 'create';

  // Data
  journalEntries: JournalEntryRecord[] = [];
  filteredEntries: JournalEntryRecord[] = [];
  saudas: SaudaRecord[] = [];
  trucks: TruckEntryRecord[] = [];
  allInvoices: InvoiceRecord[] = [];
  pendingInvoices: InvoiceRecord[] = [];
  allBuyers: string[] = [];
  invoiceNoOptions: string[] = [];

  // Filter toggle in form: SHOW PENDING AMOUNT INVOICE ONLY
  showPendingOnly = true;

  // Selected Sauda & Invoice
  selectedSaudaNo = '';
  selectedSauda: SaudaRecord | null = null;
  selectedInvoice: InvoiceRecord | null = null;

  // Form Model matching client sheet
  form = {
    entryDate: new Date().toISOString().slice(0, 10),
    saudaNo: '',
    buyer: null as string | null,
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

  // Detailed Row Calculation State (Qty in QTL, Rate prefilled readonly; gm & % editable; custom Labour Rate supported)
  // 1. Dharam Kanta: Qty (QTL) * (dkGm / 1000) * Rate = Amount
  dkQtyQtl = 0;
  dkGm = 500;
  dkRate = 0;

  // 2. Mudat: Qty (QTL) * (mudatPercent / 100) * Rate = Amount
  mudatQtyQtl = 0;
  mudatPercent = 5;
  mudatRate = 0;

  // 3. Labour: Qty (QTL) * labourRate (12 / 15 / custom) = Amount
  labourQtyQtl = 0;
  labourRate = 12;

  // 4. Claim: manual
  claimRemarks = '';

  // 5. Brokerage: Qty (QTL) * brokerageRate (7 / 10 / custom) = Amount
  brokerageQtyQtl = 0;
  brokerageRate = 7;

  // 6. Interest: manual
  interestRemarks = '';

  // 7. Warehouse Rent: manual
  warehouseRentRemarks = '';

  // 8. TDS: manual
  tdsRemarks = '';

  // 9. Other: Details -> Amount
  otherDetails = '';

  // Search & Pagination in table
  searchTerm = '';
  page = 1;
  pageSize = 10;

  // View modal
  selectedEntryForView: JournalEntryRecord | null = null;
  showViewModal = false;

  get totalAdjustments(): number {
    return Number((
      Number(this.form.dharamKanta || 0) +
      Number(this.form.mudat || 0) +
      Number(this.form.labour || 0) +
      Number(this.form.claim || 0) +
      Number(this.form.brokerage || 0) +
      Number(this.form.interest || 0) +
      Number(this.form.warehouseRent || 0) +
      Number(this.form.tds || 0) +
      Number(this.form.other || 0)
    ).toFixed(2));
  }

  get invoicePendingAmount(): number {
    return this.selectedInvoice ? this.selectedInvoice.finalAmount : 0;
  }

  get netPendingAfterAdjustment(): number {
    return Math.max(0, this.invoicePendingAmount - this.totalAdjustments);
  }

  ngOnInit(): void {
    this.erpService.journalEntries$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((entries) => {
        this.journalEntries = entries;
        this.applyFilter();
      });

    combineLatest([
      this.erpService.saudas$,
      this.erpService.trucks$,
      this.erpService.invoices$,
      this.erpService.buyers$,
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([saudaList, truckList, invs, buyers]) => {
        this.saudas = saudaList;
        this.trucks = (truckList || []).filter((t) => t.status !== 'Removed');
        this.allInvoices = invs;
        this.pendingInvoices = invs.filter((inv) => inv.status !== 'Paid');

        const buyerSet = new Set<string>();
        buyers.filter((b) => b.isActive).forEach((b) => buyerSet.add(b.name.trim()));
        this.saudas.forEach((s) => {
          if (s.buyerName) buyerSet.add(s.buyerName.trim());
        });
        this.trucks.forEach((t) => {
          if (t.buyerName) buyerSet.add(t.buyerName.trim());
        });
        this.allBuyers = Array.from(buyerSet).filter(Boolean).sort();

        this.rebuildInvoiceOptions();
        this.updateInvoiceSelection();
      });
  }

  get eligibleInvoices(): InvoiceRecord[] {
    return this.showPendingOnly ? this.pendingInvoices : this.allInvoices;
  }

  rebuildInvoiceOptions(): void {
    const invSet = new Set<string>();
    for (const t of this.trucks) {
      if (t.invoiceNo && t.invoiceNo.trim()) {
        invSet.add(t.invoiceNo.trim());
      }
    }
    for (const inv of this.eligibleInvoices) {
      if (inv.invoiceNo && inv.invoiceNo.trim()) {
        invSet.add(inv.invoiceNo.trim());
      }
    }
    this.invoiceNoOptions = Array.from(invSet);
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

  onSaudaSelect(): void {
    if (!this.selectedSaudaNo) {
      this.selectedSauda = null;
      this.applyQtyAndRate(0, 0);
      return;
    }

    const s = this.saudas.find((item) => item.saudaNo === this.selectedSaudaNo);
    if (!s) {
      this.selectedSauda = null;
      return;
    }

    this.selectedSauda = s;
    this.form.saudaNo = s.saudaNo;

    // Capture Buyer Party only
    this.form.buyer =
      s.buyerName ||
      (s.saudaType === 'Sales' ? s.partyName : '') ||
      s.clientFirm ||
      null;

    // Check Truck Entry linked to this Sauda with an Invoice Number first
    const linkedTruckWithInv = this.trucks.find(
      (t) => (t.saudaId === s.id || t.saudaNo === s.saudaNo) && !!t.invoiceNo?.trim(),
    );

    const qtyQtl = linkedTruckWithInv
      ? Number((Number(linkedTruckWithInv.loadedQtyMt || 0) * 10).toFixed(3))
      : Number((Number(s.quantityMt || 0) * 10).toFixed(3));
    const rate = Number(
      linkedTruckWithInv?.commodityItems?.[0]?.rate ??
        s.commodityItems?.[0]?.rate ??
        s.commodityItems?.[0]?.ratePerKg ??
        0,
    );

    this.applyQtyAndRate(qtyQtl, rate);

    if (linkedTruckWithInv?.invoiceNo) {
      this.form.invoiceNo = linkedTruckWithInv.invoiceNo.trim();
      this.updateInvoiceSelection();
    } else if (s.invoiceNo) {
      this.form.invoiceNo = s.invoiceNo;
      this.updateInvoiceSelection();
    } else {
      const party = this.form.buyer || '';
      const match = this.eligibleInvoices.find(
        (inv) => inv.partyName.toLowerCase() === party.toLowerCase(),
      );
      if (match) {
        this.form.invoiceNo = match.invoiceNo;
        this.updateInvoiceSelection();
      }
    }

    if (!this.form.narration) {
      this.form.narration = `Journal adjustment for Sauda ${s.saudaNo} (${s.saudaType}) - ${s.commodity || 'Commodity'}`;
    }
  }

  onInvoiceSelect(value?: string | null): void {
    if (value !== undefined) {
      this.form.invoiceNo = value || null;
    }
    if (!this.form.invoiceNo) {
      this.selectedInvoice = null;
      return;
    }

    const cleanNo = this.form.invoiceNo.trim().toLowerCase();

    // 1. Match against Truck Entry Invoice Number
    const matchedTruck = this.trucks.find(
      (t) => t.invoiceNo && t.invoiceNo.trim().toLowerCase() === cleanNo,
    );
    if (matchedTruck) {
      const linkedSauda = matchedTruck.saudaId
        ? this.saudas.find((s) => s.id === matchedTruck.saudaId) || null
        : null;
      if (linkedSauda) {
        this.selectedSaudaNo = linkedSauda.saudaNo;
        this.selectedSauda = linkedSauda;
        this.form.saudaNo = linkedSauda.saudaNo;
      }

      const buyerParty =
        matchedTruck.buyerName ||
        linkedSauda?.buyerName ||
        matchedTruck.partyName ||
        linkedSauda?.partyName ||
        '';
      if (buyerParty) {
        this.form.buyer = buyerParty;
      }

      const qtyQtl = Number((Number(matchedTruck.loadedQtyMt || 0) * 10).toFixed(3));
      const rate = Number(
        matchedTruck.commodityItems?.[0]?.rate ??
          linkedSauda?.commodityItems?.[0]?.rate ??
          linkedSauda?.commodityItems?.[0]?.ratePerKg ??
          0,
      );
      this.applyQtyAndRate(qtyQtl, rate);

      if (!this.form.narration) {
        this.form.narration = `Journal adjustment against Truck ${matchedTruck.entryNo} (Invoice #${matchedTruck.invoiceNo})`;
      }
    }

    // 2. Match against System Invoices for pending balance tracking & fallback qty/rate prefill
    this.updateInvoiceSelection();
    if (this.selectedInvoice) {
      if (!this.form.buyer && this.selectedInvoice.partyRole === 'Buyer') {
        this.form.buyer = this.selectedInvoice.partyName;
      }
      if (!matchedTruck && this.selectedInvoice.linkedSaudas?.length) {
        const firstLinked = this.selectedInvoice.linkedSaudas[0];
        const linkedSauda = this.saudas.find(
          (s) => s.id === firstLinked.saudaId || s.saudaNo === firstLinked.saudaNo,
        );
        const qtyQtl = Number(
          (Number(firstLinked.quantityMt || linkedSauda?.quantityMt || 0) * 10).toFixed(3),
        );
        const rate = Number(
          linkedSauda?.commodityItems?.[0]?.rate ??
            linkedSauda?.commodityItems?.[0]?.ratePerKg ??
            0,
        );
        this.applyQtyAndRate(qtyQtl, rate);
      }
    }
  }

  private updateInvoiceSelection(): void {
    if (this.form.invoiceNo) {
      const cleanNo = this.form.invoiceNo.trim().toLowerCase();
      this.selectedInvoice =
        this.allInvoices.find((i) => i.invoiceNo.trim().toLowerCase() === cleanNo) || null;
    } else {
      this.selectedInvoice = null;
    }
  }

  // ── Calculation Handlers ────────────────────────────────────────────────
  calcDharamKanta(): void {
    const qty = Number(this.dkQtyQtl || 0);
    const gm = Number(this.dkGm || 0);
    const rate = Number(this.dkRate || 0);
    this.form.dharamKanta = Number((qty * (gm / 1000) * rate).toFixed(2));
  }

  calcMudat(): void {
    const qty = Number(this.mudatQtyQtl || 0);
    const pct = Number(this.mudatPercent || 0);
    const rate = Number(this.mudatRate || 0);
    this.form.mudat = Number((qty * rate * (pct / 100)).toFixed(2));
  }

  calcLabour(): void {
    const qty = Number(this.labourQtyQtl || 0);
    const rate = Number(this.labourRate || 0);
    this.form.labour = Number((qty * rate).toFixed(2));
  }

  setLabourRate(rate: number): void {
    this.labourRate = rate;
    this.calcLabour();
  }

  calcBrokerage(): void {
    const qty = Number(this.brokerageQtyQtl || 0);
    const rate = Number(this.brokerageRate || 0);
    this.form.brokerage = Number((qty * rate).toFixed(2));
  }

  setBrokerageRate(rate: number): void {
    this.brokerageRate = rate;
    this.calcBrokerage();
  }

  saveJournalEntry(): void {
    if (!this.form.invoiceNo && !this.form.buyer && !this.form.saudaNo) {
      this.notificationService.show(
        'Please select a Sauda, Invoice Number, or Buyer Party to record journal adjustments.',
        'error',
        3500,
      );
      return;
    }

    if (this.totalAdjustments <= 0) {
      this.notificationService.show(
        'Please enter or calculate at least one deduction/adjustment amount.',
        'error',
        3500,
      );
      return;
    }

    const payload = {
      entryDate: this.form.entryDate,
      saudaNo: this.selectedSauda?.saudaNo || this.form.saudaNo || undefined,
      buyerName: (this.form.buyer || '').trim() || '—',
      sellerName: '',
      invoiceNo:
        (this.form.invoiceNo || '').trim() ||
        (this.selectedSauda ? `SAU-${this.selectedSauda.saudaNo}` : 'DIRECT-JV'),
      invoiceId: this.selectedInvoice?.id,
      originalInvoicePendingAmount: this.invoicePendingAmount,
      dharamKanta: Number(this.form.dharamKanta || 0),
      mudat: Number(this.form.mudat || 0),
      labour: Number(this.form.labour || 0),
      claim: Number(this.form.claim || 0),
      brokerage: Number(this.form.brokerage || 0),
      interest: Number(this.form.interest || 0),
      warehouseRent: Number(this.form.warehouseRent || 0),
      tds: Number(this.form.tds || 0),
      other: Number(this.form.other || 0),
      otherDetails: this.otherDetails || undefined,
      totalAdjustments: this.totalAdjustments,
      netPendingAmountAfter: this.netPendingAfterAdjustment,
      narration: this.form.narration.trim() || 'Journal Entry Adjustment',
      recordedBy: 'Sauda Admin',
    };

    const res = this.erpService.createJournalEntry(payload);
    if (res.ok) {
      this.notificationService.show(res.message, 'success', 4000);
      this.resetForm();
      this.viewMode = 'list';
    } else {
      this.notificationService.show(res.message, 'error', 3500);
    }
  }

  resetForm(): void {
    this.selectedSaudaNo = '';
    this.selectedSauda = null;
    this.selectedInvoice = null;

    this.form = {
      entryDate: new Date().toISOString().slice(0, 10),
      saudaNo: '',
      buyer: null,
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

  applyFilter(): void {
    const term = this.searchTerm.trim().toLowerCase();
    if (!term) {
      this.filteredEntries = [...this.journalEntries];
    } else {
      this.filteredEntries = this.journalEntries.filter(
        (e) =>
          e.voucherNo.toLowerCase().includes(term) ||
          e.invoiceNo.toLowerCase().includes(term) ||
          (e.saudaNo && e.saudaNo.toLowerCase().includes(term)) ||
          e.buyerName.toLowerCase().includes(term) ||
          e.narration.toLowerCase().includes(term),
      );
    }
    this.page = 1;
  }

  openViewModal(entry: JournalEntryRecord): void {
    this.selectedEntryForView = entry;
    this.showViewModal = true;
  }

  closeViewModal(): void {
    this.selectedEntryForView = null;
    this.showViewModal = false;
  }

  printVoucher(): void {
    window.print();
  }
}
