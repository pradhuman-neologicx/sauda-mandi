import { HttpClient, HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ApiEnvelope, ApiService } from './api.service';
import { JwtService } from './jwt.service';

interface PaymentEntryListParams {
  party_id?: number | string;
  type?: 'received' | 'payment' | string;
  source?: 'manual' | 'csv' | string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface PaymentEntryCreatePayload {
  entry_date: string;
  party_id: number;
  journal_entry_id?: number | null;
  voucher_details?: string | null;
  received_amount: number;
  payment_amount: number;
  narration?: string | null;
}

export interface PaymentEntryUpdatePayload {
  entry_date: string;
  party_id: number;
  journal_entry_id?: number | null;
  voucher_details?: string | null;
  received_amount: number;
  payment_amount: number;
  narration?: string | null;
  reason: string;
  version: number;
}

interface PaymentVoucherAutofillApi {
  voucher_details?: string | null;
  received_amount?: number | string | null;
  payment_amount?: number | string | null;
  narration?: string | null;
}

export interface PaymentVoucherOptionApiItem {
  id?: number | string;
  journal_entry_id?: number | string;
  voucher_no?: string;
  voucher_number?: string;
  voucher_details?: string;
  entry_date?: string;
  invoice_no?: string | null;
  sauda?: {
    id?: number | string | null;
    sauda_no?: string | null;
    sauda_type?: string | null;
  } | null;
  truck?: {
    id?: number | string | null;
    entry_no?: string | null;
    entry_type?: string | null;
  } | null;
  sauda_id?: number | string | null;
  sauda_no?: string | null;
  sauda_type?: string | null;
  party_id?: number | string | null;
  party_name?: string | null;
  total_adjustments?: number | string | null;
  pending_amount?: number | string | null;
  net_pending_amount?: number | string | null;
  balance_amount?: number | string | null;
  amount?: number | string | null;
  direction?: string | null;
  autofill?: PaymentVoucherAutofillApi | null;
  autofill_received?: number | string | null;
  received_amount?: number | string | null;
  recommended_received?: number | string | null;
  autofill_paid?: number | string | null;
  autofill_payment?: number | string | null;
  payment_amount?: number | string | null;
  paid_amount?: number | string | null;
  recommended_payment?: number | string | null;
  is_settled?: boolean | number | null;
  settled?: boolean | number | null;
  label?: string | null;
  display_label?: string | null;
}

export interface PaymentVoucherOption {
  journalEntryId: number;
  voucherNo: string;
  invoiceNo: string;
  saudaNo: string;
  entryDate: string;
  displayLabel: string;
  pendingAmount: number;
  autofillVoucherDetails: string | null;
  autofillReceived: number | null;
  autofillPaid: number | null;
  autofillNarration: string | null;
  isSettled: boolean;
}

export interface PaymentRawRevision {
  version?: number;
  revision_no?: number;
  action?: string;
  event?: string;
  changed_by?: { id?: number; name: string } | string | null;
  changed_by_name?: string | null;
  created_by?: { id?: number; name: string } | string | null;
  user?: { id?: number; name: string } | null;
  changed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  reason?: string | null;
  revision_reason?: string | null;
  changes?: unknown;
  diff?: unknown;
  changed_fields?: unknown;
  payload?: unknown;
}

export interface PaymentEntryApiItem {
  id: number | string;
  entry_date?: string;
  party_id?: number | null;
  party?: { id: number; name: string } | null;
  party_name?: string | null;
  account_name?: string | null;
  journal_entry_id?: number | null;
  journal_entry?: {
    id: number;
    voucher_no?: string;
    invoice_no?: string;
  } | null;
  voucher_no?: string | null;
  voucher_details?: string | null;
  type?: string | null;
  entry_type?: string | null;
  source?: string | null;
  received_amount?: number | string | null;
  payment_amount?: number | string | null;
  balance_after?: number | string | null;
  running_balance?: number | string | null;
  automatic_balance?: number | string | null;
  narration?: string | null;
  version?: number | null;
  created_by?: { id?: number; name: string } | string | null;
  created_by_name?: string | null;
  updated_by?: { id?: number; name: string } | string | null;
  updated_by_name?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  revisions?: PaymentRawRevision[];
}

export interface PaymentEntryViewRecord {
  id: string;
  entryDate: string;
  partyId: number | null;
  partyName: string;
  journalEntryId: number | null;
  journalVoucherNo?: string;
  invoiceNo?: string;
  voucherDetails: string;
  entryType: string;
  source: string;
  receivedAmount: number;
  paymentAmount: number;
  narration: string;
  version: number;
  recordedBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface PaymentRevisionDiff {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface PaymentRevisionEntry {
  version: number;
  action: string;
  changedBy: string;
  changedAt: string;
  reason: string;
  changes: PaymentRevisionDiff[];
}

function parseOptionalAmount(val: unknown): number | null {
  if (val === null || val === undefined || val === '') {
    return null;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

export function mapPaymentVoucherOption(
  raw: PaymentVoucherOptionApiItem,
): PaymentVoucherOption {
  const journalEntryId =
    Number(raw.journal_entry_id ?? raw.id ?? 0) || 0;
  const voucherNo = String(
    raw.voucher_no ?? raw.voucher_number ?? raw.voucher_details ?? '',
  ).trim();
  const invoiceNo = String(raw.invoice_no ?? '').trim();
  const saudaNo = String(raw.sauda?.sauda_no ?? raw.sauda_no ?? '').trim();
  const entryDate = String(raw.entry_date ?? '').slice(0, 10);

  const pendingAmount =
    Number(
      raw.net_pending_amount ??
        raw.pending_amount ??
        raw.balance_amount ??
        raw.amount ??
        0,
    ) || 0;

  const autofill = raw.autofill;
  const autofillVoucherDetailsRaw = String(
    autofill?.voucher_details ?? '',
  ).trim();
  const autofillVoucherDetails = autofillVoucherDetailsRaw || null;

  const autofillReceived = parseOptionalAmount(
    autofill
      ? autofill.received_amount
      : (raw.autofill_received ??
          raw.received_amount ??
          raw.recommended_received),
  );

  const autofillPaid = parseOptionalAmount(
    autofill
      ? autofill.payment_amount
      : (raw.autofill_paid ??
          raw.autofill_payment ??
          raw.payment_amount ??
          raw.paid_amount ??
          raw.recommended_payment),
  );

  const autofillNarrationRaw = String(autofill?.narration ?? '').trim();
  const autofillNarration = autofillNarrationRaw || null;

  const isSettled = Boolean(raw.is_settled ?? raw.settled ?? false);

  let displayLabel = String(raw.label ?? raw.display_label ?? '').trim();
  if (!displayLabel) {
    const parts = [
      voucherNo || autofillVoucherDetails || `JV-${journalEntryId}`,
    ];
    if (invoiceNo) parts.push(`Inv: ${invoiceNo}`);
    if (saudaNo) parts.push(`(${saudaNo})`);
    const autoAmt = autofillReceived ?? autofillPaid ?? pendingAmount;
    if (autoAmt && autoAmt > 0) {
      parts.push(`₹${autoAmt.toLocaleString('en-IN')}`);
    }
    if (isSettled) parts.push('[Settled]');
    displayLabel = parts.join(' - ');
  }

  return {
    journalEntryId,
    voucherNo,
    invoiceNo,
    saudaNo,
    entryDate,
    displayLabel,
    pendingAmount,
    autofillVoucherDetails,
    autofillReceived,
    autofillPaid,
    autofillNarration,
    isSettled,
  };
}

export function mapPaymentEntryApiToView(
  raw: PaymentEntryApiItem,
): PaymentEntryViewRecord {
  const id = String(raw.id ?? '');
  const partyId =
    raw.party_id != null
      ? Number(raw.party_id)
      : raw.party?.id != null
        ? Number(raw.party.id)
        : null;
  const partyName = String(
    raw.party?.name ?? raw.party_name ?? raw.account_name ?? '—',
  ).trim();

  const journalEntryId =
    raw.journal_entry_id != null
      ? Number(raw.journal_entry_id)
      : raw.journal_entry?.id != null
        ? Number(raw.journal_entry.id)
        : null;
  const journalVoucherNo = String(
    raw.journal_entry?.voucher_no ?? raw.voucher_no ?? '',
  ).trim();
  const invoiceNo = String(raw.journal_entry?.invoice_no ?? '').trim();

  const receivedAmount = Number(raw.received_amount ?? 0) || 0;
  const paymentAmount = Number(raw.payment_amount ?? 0) || 0;

  const voucherDetails = String(
    raw.voucher_details ??
      journalVoucherNo ??
      (id ? `PAY-${id}` : '—'),
  ).trim();

  const entryType = String(
    raw.type ??
      raw.entry_type ??
      (receivedAmount > 0 && paymentAmount <= 0 ? 'received' : paymentAmount > 0 ? 'payment' : '—'),
  ).trim();

  const source = String(raw.source ?? 'manual').trim();

  const createdBy =
    typeof raw.created_by === 'object' && raw.created_by !== null
      ? raw.created_by.name
      : String(raw.created_by_name ?? raw.created_by ?? 'System');
  const updatedBy =
    typeof raw.updated_by === 'object' && raw.updated_by !== null
      ? raw.updated_by.name
      : raw.updated_by_name ??
        (raw.updated_by ? String(raw.updated_by) : undefined);

  return {
    id,
    entryDate: String(raw.entry_date ?? '').slice(0, 10),
    partyId,
    partyName: partyName || '—',
    journalEntryId,
    journalVoucherNo: journalVoucherNo || undefined,
    invoiceNo: invoiceNo || undefined,
    voucherDetails: voucherDetails || '—',
    entryType,
    source,
    receivedAmount,
    paymentAmount,
    narration: String(raw.narration ?? ''),
    version: Number(raw.version ?? 1) || 1,
    recordedBy: createdBy,
    createdAt: String(raw.created_at ?? ''),
    updatedBy,
    updatedAt: raw.updated_at ?? undefined,
  };
}

@Injectable({
  providedIn: 'root',
})
export class PaymentEntryService {
  private http = inject(HttpClient);
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  private multipartAuthHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    });
  }

  private blobAuthHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      Accept: 'text/csv, application/octet-stream, */*',
    });
  }

  private buildListParams(params?: PaymentEntryListParams): HttpParams {
    let httpParams = new HttpParams();
    if (!params) return httpParams;

    if (
      params.party_id !== undefined &&
      params.party_id !== null &&
      params.party_id !== ''
    ) {
      httpParams = httpParams.set('party_id', String(params.party_id));
    }
    if (params.type) {
      httpParams = httpParams.set('type', params.type);
    }
    if (params.source) {
      httpParams = httpParams.set('source', params.source);
    }
    if (params.from) {
      httpParams = httpParams.set('from', params.from);
    }
    if (params.to) {
      httpParams = httpParams.set('to', params.to);
    }
    if (params.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.per_page) {
      httpParams = httpParams.set('per_page', String(params.per_page));
    }
    return httpParams;
  }

  getPaymentEntries(params?: PaymentEntryListParams): Observable<ApiEnvelope> {
    return this.apiservice.get('payment-entries', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getVoucherOptions(partyId: number | string): Observable<ApiEnvelope> {
    const httpParams = new HttpParams().set('party_id', String(partyId));
    return this.apiservice.get('payment-entries/voucher-options', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  createPaymentEntry(body: PaymentEntryCreatePayload): Observable<ApiEnvelope> {
    return this.apiservice.post('payment-entries', body, {
      headers: this.authHeaders(),
    });
  }

  getPaymentEntryById(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`payment-entries/${id}`, {
      headers: this.authHeaders(),
    });
  }

  getPaymentEntryRevisions(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`payment-entries/${id}/revisions`, {
      headers: this.authHeaders(),
    });
  }

  updatePaymentEntry(
    id: number | string,
    body: PaymentEntryUpdatePayload,
  ): Observable<ApiEnvelope> {
    return this.apiservice.put(`payment-entries/${id}`, body, {
      headers: this.authHeaders(),
    });
  }

  deletePaymentEntry(
    id: number | string,
    reason: string,
  ): Observable<ApiEnvelope> {
    return this.apiservice.delete(`payment-entries/${id}`, {
      headers: this.authHeaders(),
      body: { reason },
    });
  }

  downloadImportTemplate(): Observable<HttpResponse<Blob>> {
    return this.apiservice.get('payment-entries/template', {
      headers: this.blobAuthHeaders(),
      responseType: 'blob',
      observe: 'response',
    });
  }

  importPaymentEntriesCsv(file: File, dryRun: boolean): Observable<ApiEnvelope> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('dry_run', dryRun ? '1' : '0');

    return this.http.post<ApiEnvelope>(`${environment.api_url}payment-entries/import`, formData, {
      headers: this.multipartAuthHeaders(),
    });
  }

  exportPaymentEntriesCsv(
    params?: PaymentEntryListParams,
  ): Observable<HttpResponse<Blob>> {
    return this.apiservice.get('payment-entries/export', {
      headers: this.blobAuthHeaders(),
      params: this.buildListParams(params),
      responseType: 'blob',
      observe: 'response',
    });
  }
}
