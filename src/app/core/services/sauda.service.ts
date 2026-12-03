import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { JwtService } from './jwt.service';

export type SaudaApiType = 'Purchase' | 'Sales' | 'Brokerage' | 'Forward';

export interface SaudaCreateItemPayload {
  product_id: number;
  weight_qtl: number;
  rate_per_kg: number;
}

export interface SaudaCreatePayload {
  sauda_type: SaudaApiType;
  sauda_date: string;
  due_date?: string | null;
  firm_id: number;
  seller_id?: number | null;
  buyer_id?: number | null;
  is_unsold?: boolean;
  items: SaudaCreateItemPayload[];
  conditions: string[];
  remarks: string | null;
}

export interface SaudaUpdatePayload extends SaudaCreatePayload {
  reason: string;
}

export interface SaudaVoidPayload {
  reason: string;
  confirm: boolean;
}

export interface SaudaListParams {
  search?: string;
  sauda_type?: string;
  status?: string;
  amendment_status?: string;
  firm_id?: number | string;
  party_id?: number | string;
  product_id?: number | string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface SaudaApiLineItem {
  id?: number;
  product_id?: number;
  product?: { id: number; name: string } | null;
  product_name?: string | null;
  commodity?: string | null;
  weight_qtl?: number | string;
  rate_per_kg?: number | string;
  line_total?: number | string;
  total_amount?: number | string;
  amount?: number | string;
}

export interface SaudaApiItem {
  id: number;
  sauda_no?: string;
  sauda_number?: string;
  sauda_date?: string;
  due_date?: string | null;
  sauda_type: SaudaApiType | string;
  firm_id?: number | null;
  firm?: { id: number; name: string } | null;
  firm_name?: string | null;
  seller_id?: number | null;
  seller?: { id: number; name: string } | null;
  seller_name?: string | null;
  buyer_id?: number | null;
  buyer?: { id: number; name: string } | null;
  buyer_name?: string | null;
  party_label?: string | null;
  party_name?: string | null;
  is_unsold?: boolean;
  status?: string;
  amendment_status?: string | null;
  pending_amendment_id?: number | null;
  pending_amendment?: any;
  remarks?: string | null;
  conditions?: string[] | null;
  commodities?: string | null;
  items?: SaudaApiLineItem[];
  quantity_qtl?: number | string | null;
  total_weight_qtl?: number | string | null;
  total_weight_mt?: number | string | null;
  held_qty_qtl?: number | string | null;
  sold_qty_qtl?: number | string | null;
  dispatched_qty_qtl?: number | string | null;
  remaining_qty_qtl?: number | string | null;
  active_truck_count?: number | null;
  total_amount?: number | string | null;
  total_amount_inr?: number | string | null;
  total_value?: number | string | null;
  version?: number;
  current_version?: number;
  void?: {
    reason?: string;
    voided_at?: string;
    voided_by?: string | { id: number; name: string };
  } | null;
  created_by?: number | string | { id: number; name: string } | null;
  created_at?: string;
  updated_at?: string;
}

@Injectable({
  providedIn: 'root',
})
export class SaudaService {
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  private buildListParams(params?: SaudaListParams): HttpParams {
    let httpParams = new HttpParams();
    if (!params) return httpParams;

    if (params.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params.sauda_type) {
      httpParams = httpParams.set('sauda_type', params.sauda_type);
    }
    if (params.status) {
      httpParams = httpParams.set('status', params.status);
    }
    if (params.amendment_status) {
      httpParams = httpParams.set('amendment_status', params.amendment_status);
    }
    if (params.firm_id !== undefined && params.firm_id !== null && params.firm_id !== '') {
      httpParams = httpParams.set('firm_id', String(params.firm_id));
    }
    if (params.party_id !== undefined && params.party_id !== null && params.party_id !== '') {
      httpParams = httpParams.set('party_id', String(params.party_id));
    }
    if (params.product_id !== undefined && params.product_id !== null && params.product_id !== '') {
      httpParams = httpParams.set('product_id', String(params.product_id));
    }
    if (params.from) {
      httpParams = httpParams.set('from', params.from);
    }
    if (params.to) {
      httpParams = httpParams.set('to', params.to);
    }
    if (params.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.per_page) {
      httpParams = httpParams.set('per_page', String(params.per_page));
    }
    return httpParams;
  }

  getSaudas(params?: SaudaListParams): Observable<any> {
    return this.apiservice.get('saudas', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  createSauda(body: SaudaCreatePayload): Observable<any> {
    return this.apiservice.post('saudas', body, {
      headers: this.authHeaders(),
    });
  }

  getSaudaById(id: number | string): Observable<any> {
    return this.apiservice.get(`saudas/${id}`, {
      headers: this.authHeaders(),
    });
  }

  updateSauda(id: number | string, body: SaudaUpdatePayload): Observable<any> {
    return this.apiservice.put(`saudas/${id}`, body, {
      headers: this.authHeaders(),
    });
  }

  requestAmendment(
    id: number | string,
    body: SaudaUpdatePayload,
  ): Observable<any> {
    return this.apiservice.post(`saudas/${id}/amendments`, body, {
      headers: this.authHeaders(),
    });
  }

  getSaudaRevisions(id: number | string): Observable<any> {
    return this.apiservice.get(`saudas/${id}/revisions`, {
      headers: this.authHeaders(),
    });
  }

  getSaudaAmendments(id: number | string): Observable<any> {
    return this.apiservice.get(`saudas/${id}/amendments`, {
      headers: this.authHeaders(),
    });
  }

  getAmendmentById(amendmentId: number | string): Observable<any> {
    return this.apiservice.get(`amendments/${amendmentId}`, {
      headers: this.authHeaders(),
    });
  }

  approveAmendment(amendmentId: number | string): Observable<any> {
    return this.apiservice.post(
      `amendments/${amendmentId}/approve`,
      {},
      {
        headers: this.authHeaders(),
      },
    );
  }

  rejectAmendment(
    amendmentId: number | string,
    reason: string,
  ): Observable<any> {
    return this.apiservice.post(
      `amendments/${amendmentId}/reject`,
      { reason },
      {
        headers: this.authHeaders(),
      },
    );
  }

  executeForwardSauda(id: number | string): Observable<any> {
    return this.apiservice.post(
      `saudas/${id}/execute-forward`,
      {},
      {
        headers: this.authHeaders(),
      },
    );
  }

  voidSauda(id: number | string, body: SaudaVoidPayload): Observable<any> {
    return this.apiservice.post(`saudas/${id}/void`, body, {
      headers: this.authHeaders(),
    });
  }
}
