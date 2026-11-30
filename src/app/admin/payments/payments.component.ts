import { Component, OnInit, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgSelectModule } from '@ng-select/ng-select';
import { NgxPaginationModule } from 'ngx-pagination';
import { combineLatest } from 'rxjs';
import {
  SaudaErpMockService,
  PaymentEntryRecord,
  JournalEntryRecord,
} from '../../core/services/sauda-erp-mock.service';
import { NotificationService } from '../../core/services/notificationnew.service';

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxPaginationModule, NgSelectModule],
  templateUrl: './payments.component.html',
  styleUrl: './payments.component.scss',
})
export class PaymentsComponent implements OnInit {
  private erpService = inject(SaudaErpMockService);
  private notificationService = inject(NotificationService);
  private destroyRef = inject(DestroyRef);

  // View state
  showCreateModal = false;
  showExcelUploadModal = false;
  showReportFilterModal = false;

  // Payments list
  paymentEntries: PaymentEntryRecord[] = [];
  filteredEntries: PaymentEntryRecord[] = [];

  // Journal Vouchers & Parties
  journalVouchers: JournalEntryRecord[] = [];
  allParties: string[] = [];
  partyFilterOptions: Array<{ label: string; value: string }> = [
    { label: 'All Parties', value: 'All' },
  ];

  // Manual Entry Form matching client sheet: PAYMENT ENTRY
  entryForm = {
    date: new Date().toISOString().slice(0, 10),
    voucherDetails: '',
    received: null as number | null,
    payment: null as number | null,
    party: null as string | null,
    narration: '',
  };

  // Filters & Search
  searchTerm = '';
  selectedPartyFilter = 'All';
  startDateFilter = '';
  endDateFilter = '';

  appliedSearchTerm = '';
  appliedPartyFilter = 'All';
  appliedStartDate = '';
  appliedEndDate = '';
  showReset = false;

  // Pagination
  page = 1;
  pageSize = 10;

  // Excel Upload state
  selectedFile: File | null = null;
  excelParsedRows: Array<{
    date: string;
    voucherDetails: string;
    received: number;
    payment: number;
    account: string;
    narration: string;
  }> = [];

  get currentClosingBalance(): number {
    return this.paymentEntries.length > 0
      ? this.paymentEntries[this.paymentEntries.length - 1].balanceAfter
      : 0;
  }

  get projectedNewBalance(): number {
    const prev = this.currentClosingBalance;
    const recv = Number(this.entryForm.received || 0);
    const pay = Number(this.entryForm.payment || 0);
    return Number((prev + recv - pay).toFixed(2));
  }

  get totalReceivedSum(): number {
    return this.filteredEntries.reduce((sum, e) => sum + Number(e.receivedAmount || 0), 0);
  }

  get totalPaymentSum(): number {
    return this.filteredEntries.reduce((sum, e) => sum + Number(e.paymentAmount || 0), 0);
  }

  ngOnInit(): void {
    combineLatest([
      this.erpService.sellers$,
      this.erpService.buyers$,
      this.erpService.journalEntries$,
      this.erpService.paymentEntries$,
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([sellers, buyers, journals, payments]) => {
        this.paymentEntries = payments;
        this.journalVouchers = journals;

        const partySet = new Set<string>();
        sellers.filter((s) => s.isActive).forEach((s) => partySet.add(s.name));
        buyers.filter((b) => b.isActive).forEach((b) => partySet.add(b.name));
        journals.forEach((j) => {
          if (j.buyerName) partySet.add(j.buyerName);
          if (j.sellerName) partySet.add(j.sellerName);
        });
        payments.forEach((e) => {
          if (e.partyName) partySet.add(e.partyName);
          if (e.accountName && !e.accountName.includes('Bank') && !e.accountName.includes('Cash')) {
            partySet.add(e.accountName);
          }
        });

        if (partySet.size === 0) {
          partySet.add('Sharma Grain Traders');
          partySet.add('City Wholesale Market');
          partySet.add('Om Traders');
          partySet.add('Marwar Agro Retailers');
          partySet.add('Desert Fresh Traders');
        }

        this.allParties = Array.from(partySet).filter(Boolean).sort();
        this.partyFilterOptions = [
          { label: 'All Parties', value: 'All' },
          ...this.allParties.map((party) => ({ label: party, value: party })),
        ];
        this.applyFilters();
      });
  }

  onJournalVoucherChange(): void {
    const selected = this.journalVouchers.find((j) => j.voucherNo === this.entryForm.voucherDetails);
    if (selected) {
      if (!this.entryForm.party) {
        this.entryForm.party = selected.buyerName || selected.sellerName || null;
      }
      if (!this.entryForm.narration) {
        this.entryForm.narration = `Settlement against Journal Voucher ${selected.voucherNo} (Invoice #${selected.invoiceNo})`;
      }
    }
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim().toLowerCase();
    this.appliedPartyFilter = this.selectedPartyFilter;
    this.appliedStartDate = this.startDateFilter;
    this.appliedEndDate = this.endDateFilter;

    this.showReset =
      !!this.appliedSearchTerm ||
      this.appliedPartyFilter !== 'All' ||
      !!this.appliedStartDate ||
      !!this.appliedEndDate;

    this.page = 1;
    this.applyFilters();
  }

  applyFilters(): void {
    const term = this.appliedSearchTerm;
    const party = this.appliedPartyFilter;
    const start = this.appliedStartDate;
    const end = this.appliedEndDate;

    this.filteredEntries = this.paymentEntries.filter((e) => {
      const partyVal = (e.partyName || e.accountName || '').toLowerCase();
      const matchSearch =
        !term ||
        e.voucherDetails.toLowerCase().includes(term) ||
        partyVal.includes(term) ||
        e.narration.toLowerCase().includes(term);

      const matchParty = party === 'All' || partyVal === party.toLowerCase();
      const matchStart = !start || e.entryDate >= start;
      const matchEnd = !end || e.entryDate <= end;

      return matchSearch && matchParty && matchStart && matchEnd;
    });

    this.page = 1;
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.selectedPartyFilter = 'All';
    this.startDateFilter = '';
    this.endDateFilter = '';

    this.appliedSearchTerm = '';
    this.appliedPartyFilter = 'All';
    this.appliedStartDate = '';
    this.appliedEndDate = '';
    this.showReset = false;

    this.applyFilters();
  }

  openCreateModal(): void {
    this.resetEntryForm();
    this.showCreateModal = true;
  }

  closeCreateModal(): void {
    this.showCreateModal = false;
  }

  savePaymentEntry(): void {
    if (!this.entryForm.voucherDetails.trim()) {
      this.notificationService.show('Please enter Voucher Details.', 'error', 3500);
      return;
    }

    if (!this.entryForm.party) {
      this.notificationService.show('Please select a Party.', 'error', 3500);
      return;
    }

    const recv = Number(this.entryForm.received || 0);
    const pay = Number(this.entryForm.payment || 0);

    if (recv <= 0 && pay <= 0) {
      this.notificationService.show('Please enter either a Received amount or Payment amount.', 'error', 3500);
      return;
    }

    const res = this.erpService.createPaymentEntry({
      entryDate: this.entryForm.date,
      voucherDetails: this.entryForm.voucherDetails.trim().toUpperCase(),
      receivedAmount: recv,
      paymentAmount: pay,
      accountName: this.entryForm.party,
      partyName: this.entryForm.party,
      narration: this.entryForm.narration.trim() || 'Payment Entry',
      recordedBy: 'Sauda Admin',
    });

    if (res.ok) {
      this.notificationService.show(res.message, 'success', 3500);
      this.resetEntryForm();
      this.closeCreateModal();
    } else {
      this.notificationService.show(res.message, 'error', 3500);
    }
  }

  resetEntryForm(): void {
    this.entryForm = {
      date: new Date().toISOString().slice(0, 10),
      voucherDetails: '',
      received: null,
      payment: null,
      party: null,
      narration: '',
    };
  }

  // ==========================================
  // EXCEL UPLOAD WORKFLOW (UPLOAD EXCEL)
  // ==========================================
  openExcelUploadModal(): void {
    this.selectedFile = null;
    this.excelParsedRows = [];
    this.showExcelUploadModal = true;
  }

  closeExcelUploadModal(): void {
    this.showExcelUploadModal = false;
    this.selectedFile = null;
    this.excelParsedRows = [];
  }

  onFileSelected(event: any): void {
    const file = event.target.files?.[0];
    if (!file) return;

    this.selectedFile = file;
    const reader = new FileReader();

    reader.onload = (e: any) => {
      const text: string = e.target.result;
      this.parseCsvOrText(text);
    };

    reader.readAsText(file);
  }

  private parseCsvOrText(content: string): void {
    const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) {
      this.notificationService.show('Uploaded file is empty or missing data rows.', 'error', 3500);
      return;
    }

    const rows: typeof this.excelParsedRows = [];
    // Skip header line
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim().replace(/^["']|["']$/g, ''));
      if (parts.length >= 4) {
        rows.push({
          date: parts[0] || new Date().toISOString().slice(0, 10),
          voucherDetails: parts[1] || `IMP-VCH-${i}`,
          received: Number(parts[2] || 0),
          payment: Number(parts[3] || 0),
          account: parts[4] || 'State Bank of India (Mandi Main Branch)',
          narration: parts[5] || 'Imported via Excel Batch',
        });
      }
    }

    this.excelParsedRows = rows;
  }

  confirmExcelImport(): void {
    if (this.excelParsedRows.length === 0) {
      this.notificationService.show('No valid rows found to import.', 'error', 3500);
      return;
    }

    const mapped = this.excelParsedRows.map((r) => ({
      entryDate: r.date,
      voucherDetails: r.voucherDetails.toUpperCase(),
      receivedAmount: r.received,
      paymentAmount: r.payment,
      accountName: r.account,
      narration: r.narration,
      recordedBy: 'Excel Bulk Import',
    }));

    const res = this.erpService.importPaymentEntries(mapped);
    this.notificationService.show(res.message, 'success', 4000);
    this.closeExcelUploadModal();
  }

  downloadSampleExcel(): void {
    const headers = 'DATE,VOUCHER DETAILS,RECEIVED,PAYMENT,A/C,NARRATION\n';
    const sampleRows = [
      '2026-11-20,UTR-SBI-991201,150000,0,State Bank of India (Mandi Main Branch),Payment received from customer\n',
      '2026-11-21,CHQ-445890,0,85000,Sharma Grain Traders,Supplier payment against Bajra lot\n',
      '2026-11-22,CASH-PAY-0044,0,5000,Cash in Hand (Mandi Petty Cash),Loading labour hamali paid\n',
    ].join('');

    const blob = new Blob([headers + sampleRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Payment_Entry_Sample_Template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  // ==========================================
  // REPORT GENERATION (Report generation outside)
  // ==========================================
  exportReportToCsv(): void {
    let csv = 'DATE,VOUCHER DETAILS,ACCOUNT (A/C),RECEIVED (₹),PAYMENT (₹),AUTOMATIC BALANCE (₹),NARRATION\n';

    for (const e of this.filteredEntries) {
      csv += `"${e.entryDate}","${e.voucherDetails}","${e.accountName}",${e.receivedAmount || 0},${e.paymentAmount || 0},${e.balanceAfter || 0},"${e.narration || ''}"\n`;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Payment_Entries_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    this.notificationService.show('Report generated and downloaded successfully.', 'success', 3000);
  }

 
}
