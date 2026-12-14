import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiEnvelope, ApiService } from './api.service';
import { JwtService } from './jwt.service';

interface JournalEntryListParams {
  firm_id?: number | string;
  sauda_id?: number | string;
  truck_id?: number | string;
  party_id?: number | string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface JournalBrokeragePartyValuePayload {
  party_id: number;
  brokerage_qty_qtl: number;
  brokerage_rate: number;
  interest: number;
  tds: number;
  other: number;
}

export interface JournalBrokerageCreatePayload {
  entry_date: string;
  invoice_no: string;
  party_values: {
    seller?: JournalBrokeragePartyValuePayload;
    buyer?: JournalBrokeragePartyValuePayload;
  };
  narration?: string | null;
}

export interface JournalBrokerageUpdatePayload extends JournalBrokerageCreatePayload {
  reason: string;
  version: number;
}

export interface JournalEntryCreatePayload {
  entry_date: string;
  buyer_id: number;
  invoice_no: string;
  dk_gm: number;
  mudat_percent: number;
  labour_rate: number;
  brokerage_rate: number;
  claim: number;
  claim_remarks?: string | null;
  interest: number;
  warehouse_rent: number;
  tds: number;
  other: number;
  other_details?: string | null;
  narration?: string | null;
}

export interface JournalEntryUpdatePayload extends JournalEntryCreatePayload {
  reason: string;
  version: number;
}

export interface JournalEntryApiItem {
  id: number | string;
  voucher_no?: string;
  voucher_number?: string;
  entry_date?: string;
  buyer_id?: number | null;
  buyer?: { id: number; name: string } | null;
  buyer_name?: string | null;
  seller_id?: number | null;
  seller?: { id: number; name: string } | null;
  seller_name?: string | null;
  party?: { id: number; name: string } | null;
  party_name?: string | null;
  sauda_id?: number | null;
  sauda?: { id: number; sauda_no?: string; sauda_type?: string | null } | null;
  sauda_no?: string | null;
  sauda_type?: string | null;
  is_brokerage?: boolean | number | null;
  party_scope?: string | null;
  truck_id?: number | null;
  truck?: {
    id: number;
    entry_no?: string;
    entry_type?: string | null;
    invoice_no?: string;
  } | null;
  firm_id?: number | null;
  firm?: { id: number; name: string } | null;
  invoice_id?: number | null;
  invoice_no?: string | null;
  heads?: {
    dharam_kanta?: number | string | null;
    mudat?: number | string | null;
    labour?: number | string | null;
    claim?: number | string | null;
    brokerage?: number | string | null;
    interest?: number | string | null;
    warehouse_rent?: number | string | null;
    tds?: number | string | null;
    other?: number | string | null;
  } | null;
  calculation?: {
    dharam_kanta?: {
      qty_qtl?: number | string | null;
      gm?: number | string | null;
      rate?: number | string | null;
    } | null;
    mudat?: {
      qty_qtl?: number | string | null;
      percent?: number | string | null;
      rate?: number | string | null;
    } | null;
    labour?: {
      qty_qtl?: number | string | null;
      rate?: number | string | null;
    } | null;
    brokerage?: {
      qty_qtl?: number | string | null;
      rate?: number | string | null;
    } | null;
  } | null;
  remarks?: {
    claim?: string | null;
    interest?: string | null;
    warehouse_rent?: string | null;
    tds?: string | null;
    other_details?: string | null;
  } | null;
  qty_qtl?: number | string | null;
  weight_qtl?: number | string | null;
  quantity_qtl?: number | string | null;
  rate_per_kg?: number | string | null;
  rate?: number | string | null;
  dk_gm?: number | string | null;
  dharam_kanta?: number | string | null;
  mudat_percent?: number | string | null;
  mudat?: number | string | null;
  labour_rate?: number | string | null;
  labour?: number | string | null;
  brokerage_rate?: number | string | null;
  brokerage?: number | string | null;
  claim?: number | string | null;
  claim_remarks?: string | null;
  interest?: number | string | null;
  warehouse_rent?: number | string | null;
  tds?: number | string | null;
  other?: number | string | null;
  other_details?: string | null;
  total_adjustments?: number | string | null;
  total_amount?: number | string | null;
  original_invoice_pending_amount?: number | string | null;
  original_pending_amount?: number | string | null;
  invoice_amount?: number | string | null;
  net_pending_amount_after?: number | string | null;
  net_balance?: number | string | null;
  narration?: string | null;
  party_values?: {
    seller?: Partial<JournalBrokeragePartyValuePayload> | null;
    buyer?: Partial<JournalBrokeragePartyValuePayload> | null;
  } | null;
  version?: number | null;
  created_by?: { id?: number; name: string } | string | null;
  created_by_name?: string | null;
  updated_by?: { id?: number; name: string } | string | null;
  updated_by_name?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  revisions?: JournalRawRevision[];
}

export interface JournalRawRevision {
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

export interface JournalInvoiceRolePartyApiItem {
  role?: string | null;
  party?: { id?: number | string | null; name?: string | null } | null;
  id?: number | string | null;
  name?: string | null;
}

export interface JournalInvoiceOptionApiItem {
  id?: number | string;
  invoice_id?: number | string;
  invoice_no?: string;
  invoiceNo?: string;
  label?: string;
  sauda_id?: number | string | null;
  sauda_no?: string | null;
  sauda_type?: string | null;
  sauda?: {
    id?: number | string | null;
    sauda_no?: string | null;
    sauda_type?: string | null;
  } | null;
  truck_id?: number | string | null;
  entry_no?: string | null;
  truck?: {
    id?: number | string | null;
    entry_no?: string | null;
    entry_type?: string | null;
    vehicle_no?: string | null;
    dispatch_date?: string | null;
    status?: string | null;
  } | null;
  firm?: { id?: number | string | null; name?: string | null } | null;
  buyer?: { id?: number | string | null; name?: string | null } | null;
  seller?: { id?: number | string | null; name?: string | null } | null;
  party?: { id?: number | string | null; name?: string | null } | null;
  is_brokerage?: boolean | number | null;
  parties?: JournalInvoiceRolePartyApiItem[] | null;
  allowed_heads?: string[] | null;
  party_scopes?: string[] | null;
  commodities?: string | null;
  qty_qtl?: number | string | null;
  weight_qtl?: number | string | null;
  quantity_qtl?: number | string | null;
  total_weight_qtl?: number | string | null;
  loaded_qty_mt?: number | string | null;
  rate_per_kg?: number | string | null;
  rate?: number | string | null;
  avg_rate?: number | string | null;
  pending_amount?: number | string | null;
  balance_amount?: number | string | null;
  net_pending_amount?: number | string | null;
  final_amount?: number | string | null;
  total_amount?: number | string | null;
  invoice_amount?: number | string | null;
}

export interface JournalRevisionDiff {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface JournalRevisionEntry {
  version: number;
  action: string;
  changedBy: string;
  changedAt: string;
  reason: string;
  changes: JournalRevisionDiff[];
}

export interface JournalEntryViewRecord {
  id: string;
  voucherNo: string;
  entryDate: string;
  saudaId?: number | null;
  saudaNo?: string;
  saudaType?: string;
  isBrokerage?: boolean;
  partyScope?: string;
  truckId?: number | null;
  truckEntryNo?: string;
  firmId?: number | null;
  firmName?: string;
  buyerId: number | null;
  buyerName: string;
  sellerName: string;
  invoiceNo: string;
  invoiceId?: string;
  qtyQtl: number;
  ratePerKg: number;
  dkQtyQtl: number;
  dkGm: number;
  dkRate: number;
  mudatQtyQtl: number;
  mudatPercent: number;
  mudatRate: number;
  labourQtyQtl: number;
  labourRate: number;
  brokerageQtyQtl: number;
  brokerageRate: number;
  dharamKanta: number;
  mudat: number;
  labour: number;
  claim: number;
  claimRemarks?: string;
  brokerage: number;
  interest: number;
  interestRemarks?: string;
  warehouseRent: number;
  warehouseRentRemarks?: string;
  tds: number;
  tdsRemarks?: string;
  other: number;
  otherDetails?: string;
  totalAdjustments: number;
  narration: string;
  brokeragePartyValues?: {
    seller?: Partial<JournalBrokeragePartyValuePayload> | null;
    buyer?: Partial<JournalBrokeragePartyValuePayload> | null;
  };
  version: number;
  recordedBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
}

export function mapJournalEntryApiToView(
  raw: JournalEntryApiItem,
): JournalEntryViewRecord {
  const id = String(raw.id ?? '');
  const buyerId =
    raw.buyer_id != null
      ? Number(raw.buyer_id)
      : raw.buyer?.id != null
        ? Number(raw.buyer.id)
        : raw.party?.id != null
          ? Number(raw.party.id)
          : raw.seller?.id != null
            ? Number(raw.seller.id)
            : null;
  const buyerName = String(
    raw.buyer?.name ??
      raw.buyer_name ??
      raw.party?.name ??
      raw.party_name ??
      raw.seller?.name ??
      raw.seller_name ??
      '—',
  ).trim();
  const sellerName = String(
    raw.seller?.name ?? raw.seller_name ?? '',
  ).trim();

  const heads = raw.heads ?? {};
  const calc = raw.calculation ?? {};
  const rem = raw.remarks ?? {};

  const dharamKanta = Number(heads.dharam_kanta ?? raw.dharam_kanta ?? 0) || 0;
  const mudat = Number(heads.mudat ?? raw.mudat ?? 0) || 0;
  const labour = Number(heads.labour ?? raw.labour ?? 0) || 0;
  const claim = Number(heads.claim ?? raw.claim ?? 0) || 0;
  const brokerage = Number(heads.brokerage ?? raw.brokerage ?? 0) || 0;
  const interest = Number(heads.interest ?? raw.interest ?? 0) || 0;
  const warehouseRent =
    Number(heads.warehouse_rent ?? raw.warehouse_rent ?? 0) || 0;
  const tds = Number(heads.tds ?? raw.tds ?? 0) || 0;
  const other = Number(heads.other ?? raw.other ?? 0) || 0;

  const computedTotal = Number(
    (
      dharamKanta +
      mudat +
      labour +
      claim +
      brokerage +
      interest +
      warehouseRent +
      tds +
      other
    ).toFixed(2),
  );
  const totalAdjustments =
    raw.total_adjustments != null
      ? Number(raw.total_adjustments)
      : raw.total_amount != null
        ? Number(raw.total_amount)
        : computedTotal;

  const fallbackQty =
    Number(raw.qty_qtl ?? raw.weight_qtl ?? raw.quantity_qtl ?? 0) || 0;
  const fallbackRate = Number(raw.rate_per_kg ?? raw.rate ?? 0) || 0;

  const dkQtyQtl = Number(calc.dharam_kanta?.qty_qtl ?? fallbackQty) || 0;
  const dkGm =
    calc.dharam_kanta?.gm != null
      ? Number(calc.dharam_kanta.gm)
      : raw.dk_gm != null
        ? Number(raw.dk_gm)
        : 500;
  const dkRate = Number(calc.dharam_kanta?.rate ?? fallbackRate) || 0;

  const mudatQtyQtl = Number(calc.mudat?.qty_qtl ?? fallbackQty) || 0;
  const mudatPercent =
    calc.mudat?.percent != null
      ? Number(calc.mudat.percent)
      : raw.mudat_percent != null
        ? Number(raw.mudat_percent)
        : 5;
  const mudatRate = Number(calc.mudat?.rate ?? fallbackRate) || 0;

  const labourQtyQtl = Number(calc.labour?.qty_qtl ?? fallbackQty) || 0;
  const labourRate =
    calc.labour?.rate != null
      ? Number(calc.labour.rate)
      : raw.labour_rate != null
        ? Number(raw.labour_rate)
        : 12;

  const brokerageQtyQtl = Number(calc.brokerage?.qty_qtl ?? fallbackQty) || 0;
  const brokerageRate =
    calc.brokerage?.rate != null
      ? Number(calc.brokerage.rate)
      : raw.brokerage_rate != null
        ? Number(raw.brokerage_rate)
        : 7;

  const createdBy =
    typeof raw.created_by === 'object' && raw.created_by !== null
      ? raw.created_by.name
      : String(raw.created_by_name ?? raw.created_by ?? 'System');
  const updatedBy =
    typeof raw.updated_by === 'object' && raw.updated_by !== null
      ? raw.updated_by.name
      : raw.updated_by_name ??
        (raw.updated_by ? String(raw.updated_by) : undefined);

  const saudaType = String(
    raw.sauda?.sauda_type ?? raw.sauda_type ?? raw.truck?.entry_type ?? '',
  ).trim();
  const isBrokerage =
    Boolean(raw.is_brokerage) || saudaType.toLowerCase() === 'brokerage';
  const partyScope = raw.party_scope ? String(raw.party_scope).trim() : undefined;

  return {
    id,
    voucherNo: String(
      raw.voucher_no ?? raw.voucher_number ?? (id ? `JV-${id}` : '—'),
    ),
    entryDate: String(raw.entry_date ?? '').slice(0, 10),
    saudaId: raw.sauda_id ?? raw.sauda?.id ?? null,
    saudaNo:
      String(raw.sauda?.sauda_no ?? raw.sauda_no ?? '').trim() || undefined,
    saudaType: saudaType || (isBrokerage ? 'Brokerage' : undefined),
    isBrokerage,
    partyScope,
    truckId: raw.truck_id ?? raw.truck?.id ?? null,
    truckEntryNo: String(raw.truck?.entry_no ?? '').trim() || undefined,
    firmId: raw.firm_id ?? raw.firm?.id ?? null,
    firmName: String(raw.firm?.name ?? '').trim() || undefined,
    buyerId,
    buyerName: buyerName || '—',
    sellerName,
    invoiceNo: String(raw.invoice_no ?? raw.truck?.invoice_no ?? '—'),
    invoiceId: raw.invoice_id != null ? String(raw.invoice_id) : undefined,
    qtyQtl: dkQtyQtl || mudatQtyQtl || labourQtyQtl || brokerageQtyQtl,
    ratePerKg: dkRate || mudatRate || fallbackRate,
    dkQtyQtl,
    dkGm,
    dkRate,
    mudatQtyQtl,
    mudatPercent,
    mudatRate,
    labourQtyQtl,
    labourRate,
    brokerageQtyQtl,
    brokerageRate,
    dharamKanta,
    mudat,
    labour,
    claim,
    claimRemarks: rem.claim ?? raw.claim_remarks ?? undefined,
    brokerage,
    interest,
    interestRemarks: rem.interest ?? undefined,
    warehouseRent,
    warehouseRentRemarks: rem.warehouse_rent ?? undefined,
    tds,
    tdsRemarks: rem.tds ?? undefined,
    other,
    otherDetails: rem.other_details ?? raw.other_details ?? undefined,
    totalAdjustments,
    narration: String(raw.narration ?? ''),
    brokeragePartyValues: raw.party_values ?? undefined,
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
export class JournalEntryService {
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  private buildListParams(params?: JournalEntryListParams): HttpParams {
    let httpParams = new HttpParams();
    if (!params) return httpParams;

    if (params.firm_id !== undefined && params.firm_id !== null && params.firm_id !== '') {
      httpParams = httpParams.set('firm_id', String(params.firm_id));
    }
    if (params.sauda_id !== undefined && params.sauda_id !== null && params.sauda_id !== '') {
      httpParams = httpParams.set('sauda_id', String(params.sauda_id));
    }
    if (params.truck_id !== undefined && params.truck_id !== null && params.truck_id !== '') {
      httpParams = httpParams.set('truck_id', String(params.truck_id));
    }
    if (params.party_id !== undefined && params.party_id !== null && params.party_id !== '') {
      httpParams = httpParams.set('party_id', String(params.party_id));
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

  getJournalEntries(params?: JournalEntryListParams): Observable<ApiEnvelope> {
    return this.apiservice.get('journal-entries', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getInvoiceOptions(
    partyId?: number | string | null,
    search?: string,
  ): Observable<ApiEnvelope> {
    let httpParams = new HttpParams();
    if (partyId !== undefined && partyId !== null && partyId !== '') {
      httpParams = httpParams.set('party_id', String(partyId));
    }
    if (search && search.trim()) {
      httpParams = httpParams.set('search', search.trim());
    }
    return this.apiservice.get('journal-entries/invoice-options', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  createJournalEntry(
    body: JournalEntryCreatePayload | JournalBrokerageCreatePayload,
  ): Observable<ApiEnvelope> {
    return this.apiservice.post('journal-entries', body, {
      headers: this.authHeaders(),
    });
  }

  getJournalEntryById(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`journal-entries/${id}`, {
      headers: this.authHeaders(),
    });
  }

  getJournalEntryRevisions(id: number | string): Observable<ApiEnvelope> {
    return this.apiservice.get(`journal-entries/${id}/revisions`, {
      headers: this.authHeaders(),
    });
  }

  updateJournalEntry(
    id: number | string,
    body: JournalEntryUpdatePayload | JournalBrokerageUpdatePayload,
  ): Observable<ApiEnvelope> {
    return this.apiservice.put(`journal-entries/${id}`, body, {
      headers: this.authHeaders(),
    });
  }

  deleteJournalEntry(
    id: number | string,
    reason: string,
  ): Observable<ApiEnvelope> {
    return this.apiservice.delete(`journal-entries/${id}`, {
      headers: this.authHeaders(),
      body: { reason },
    });
  }
}
