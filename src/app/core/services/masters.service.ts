import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { JwtService } from './jwt.service';

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface FirmApiItem {
  id: number;
  name: string;
  email: string | null;
  whatsapp_number: string | null;
  is_active: boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface FirmPayload {
  name: string;
  email?: string | null;
  whatsapp_number?: string | null;
}

export interface PartyApiItem {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  default_credit_days: number | null;
  is_active: boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface PartyPayload {
  name: string;
  phone: string;
  email?: string | null;
  default_credit_days?: number | null;
}

export interface CategoryApiItem {
  id: number;
  name: string;
  is_active: boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface CategoryPayload {
  name: string;
}

export interface SubCategoryApiItem {
  id: number;
  name: string;
  category_id: number;
  category?: { id: number; name: string } | null;
  is_active: boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface SubCategoryPayload {
  category_id: number;
  name: string;
}

export interface SubCategoryListParams extends MasterListParams {
  category_id?: number | string;
}

export interface UomApiItem {
  id: number;
  name: string;
  bag_quantity?: number | null;
  unit?: string | null;
  is_active: boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface UomPayload {
  name: string;
}

export interface ProductApiItem {
  id: number;
  name: string;
  sub_category_id: number;
  sub_category?: {
    id: number;
    name: string;
    category_id: number;
  } | null;
  weight_uom?: string;
  min_stock_qtl?: number;
  uoms?: Array<{ id: number; name: string }>;
  is_active: boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProductPayload {
  name: string;
  sub_category_id: number;
  uom_ids: number[];
  min_stock_qtl?: number;
}

export interface ProductListParams extends MasterListParams {
  category_id?: number | string;
  sub_category_id?: number | string;
}

export interface WarehouseApiItem {
  id: number;
  name: string;
  party_id: number;
  party?: { id: number; name: string } | null;
  address: string;
  city: string;
  remarks?: string | null;
  description?: string | null;
  is_active: boolean;
  created_by?: number | { id: number; name: string } | null;
  updated_by?: number | { id: number; name: string } | null;
  created_by_name?: string | null;
  updated_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface WarehousePayload {
  party_id: number;
  name: string;
  address: string;
  city: string;
  remarks?: string | null;
}

export interface WarehouseListParams extends MasterListParams {
  party_id?: number | string;
  city?: string;
}

export interface GodownChamberStackApiItem {
  id?: number;
  stack_no: string;
}

export interface GodownChamberApiItem {
  id?: number;
  name: string;
  capacity_qtl?: number | null;
  stacks?: GodownChamberStackApiItem[];
  stack_numbers?: string[];
}

export interface GodownApiItem {
  id: number;
  name: string;
  warehouse_id: number;
  warehouse?: {
    id: number;
    name: string;
    party_id?: number | null;
    city?: string | null;
    address?: string | null;
    party?: { id: number; name: string } | null;
  } | null;
  supervisor?: string | null;
  supervisor_phone?: string | null;
  capacity_qtl?: number | null;
  remarks?: string | null;
  chambers?: GodownChamberApiItem[];
  is_active: boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface GodownChamberPayload {
  id?: number;
  name: string;
  capacity_qtl?: number | null;
  stack_numbers?: string[];
}

export interface GodownPayload {
  warehouse_id: number;
  name: string;
  supervisor?: string | null;
  supervisor_phone?: string | null;
  capacity_qtl?: number | null;
  remarks?: string | null;
  chambers?: GodownChamberPayload[];
}

export interface GodownListParams extends MasterListParams {
  warehouse_id?: number | string;
}

export interface MasterListParams {
  search?: string;
  status?: 'active' | 'inactive' | '';
  page?: number;
  per_page?: number;
}

@Injectable({
  providedIn: 'root',
})
export class MastersService {
  private apiservice = inject(ApiService);
  private jwtService = inject(JwtService);

  private authHeaders(): HttpHeaders {
    const token = this.jwtService.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    });
  }

  private buildListParams(params?: MasterListParams): HttpParams {
    let httpParams = new HttpParams();
    if (!params) return httpParams;

    if (params.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params.status) {
      httpParams = httpParams.set('status', params.status);
    }
    if (params.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.per_page) {
      httpParams = httpParams.set('per_page', String(params.per_page));
    }
    return httpParams;
  }

  // ==================== LOOKUPS API ====================
  /** Fetch active dropdown records: e.g. getLookups(['firms', 'parties', 'categories', 'uoms']) */
  getLookups(include: string | string[]): Observable<any> {
    const includeValue = Array.isArray(include) ? include.join(',') : include;
    return this.apiservice.get('lookups', {
      headers: this.authHeaders(),
      params: new HttpParams().set('include', includeValue),
    });
  }

  // ==================== FIRMS API ====================
  getFirms(params?: MasterListParams): Observable<any> {
    return this.apiservice.get('firms', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getFirmById(id: number | string): Observable<any> {
    return this.apiservice.get(`firms/${id}`, { headers: this.authHeaders() });
  }

  createFirm(body: FirmPayload): Observable<any> {
    return this.apiservice.post('firms', body, { headers: this.authHeaders() });
  }

  updateFirm(id: number | string, body: FirmPayload): Observable<any> {
    return this.apiservice.put(`firms/${id}`, body, { headers: this.authHeaders() });
  }

  updateFirmStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`firms/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== PARTIES API ====================
  getParties(params?: MasterListParams): Observable<any> {
    return this.apiservice.get('parties', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getPartyById(id: number | string): Observable<any> {
    return this.apiservice.get(`parties/${id}`, { headers: this.authHeaders() });
  }

  createParty(body: PartyPayload): Observable<any> {
    return this.apiservice.post('parties', body, { headers: this.authHeaders() });
  }

  updateParty(id: number | string, body: PartyPayload): Observable<any> {
    return this.apiservice.put(`parties/${id}`, body, { headers: this.authHeaders() });
  }

  updatePartyStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`parties/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== CATEGORIES API ====================
  getCategories(params?: MasterListParams): Observable<any> {
    return this.apiservice.get('categories', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getCategoryById(id: number | string): Observable<any> {
    return this.apiservice.get(`categories/${id}`, { headers: this.authHeaders() });
  }

  createCategory(body: CategoryPayload): Observable<any> {
    return this.apiservice.post('categories', body, { headers: this.authHeaders() });
  }

  updateCategory(id: number | string, body: CategoryPayload): Observable<any> {
    return this.apiservice.put(`categories/${id}`, body, { headers: this.authHeaders() });
  }

  updateCategoryStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`categories/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== SUB CATEGORIES API ====================
  getSubCategories(params?: SubCategoryListParams): Observable<any> {
    let httpParams = this.buildListParams(params);
    if (params?.category_id) {
      httpParams = httpParams.set('category_id', String(params.category_id));
    }
    return this.apiservice.get('sub-categories', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getSubCategoryById(id: number | string): Observable<any> {
    return this.apiservice.get(`sub-categories/${id}`, { headers: this.authHeaders() });
  }

  createSubCategory(body: SubCategoryPayload): Observable<any> {
    return this.apiservice.post('sub-categories', body, { headers: this.authHeaders() });
  }

  updateSubCategory(id: number | string, body: SubCategoryPayload): Observable<any> {
    return this.apiservice.put(`sub-categories/${id}`, body, { headers: this.authHeaders() });
  }

  updateSubCategoryStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`sub-categories/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== UOMS API ====================
  getUoms(params?: MasterListParams): Observable<any> {
    return this.apiservice.get('uoms', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getUomById(id: number | string): Observable<any> {
    return this.apiservice.get(`uoms/${id}`, { headers: this.authHeaders() });
  }

  createUom(body: UomPayload): Observable<any> {
    return this.apiservice.post('uoms', body, { headers: this.authHeaders() });
  }

  updateUom(id: number | string, body: UomPayload): Observable<any> {
    return this.apiservice.put(`uoms/${id}`, body, { headers: this.authHeaders() });
  }

  updateUomStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`uoms/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== PRODUCTS API ====================
  getProducts(params?: ProductListParams): Observable<any> {
    let httpParams = this.buildListParams(params);
    if (params?.category_id) {
      httpParams = httpParams.set('category_id', String(params.category_id));
    }
    if (params?.sub_category_id) {
      httpParams = httpParams.set('sub_category_id', String(params.sub_category_id));
    }
    return this.apiservice.get('products', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getProductById(id: number | string): Observable<any> {
    return this.apiservice.get(`products/${id}`, { headers: this.authHeaders() });
  }

  createProduct(body: ProductPayload): Observable<any> {
    return this.apiservice.post('products', body, { headers: this.authHeaders() });
  }

  updateProduct(id: number | string, body: ProductPayload): Observable<any> {
    return this.apiservice.put(`products/${id}`, body, { headers: this.authHeaders() });
  }

  updateProductStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`products/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== WAREHOUSES API ====================

  getWarehouses(params?: WarehouseListParams): Observable<any> {
    let httpParams = this.buildListParams(params);
    if (params?.party_id !== undefined && params.party_id !== null && params.party_id !== '') {
      httpParams = httpParams.set('party_id', String(params.party_id));
    }
    if (params?.city && params.city.trim()) {
      httpParams = httpParams.set('city', params.city.trim());
    }
    return this.apiservice.get('warehouses', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getWarehouseById(id: number | string): Observable<any> {
    return this.apiservice.get(`warehouses/${id}`, { headers: this.authHeaders() });
  }

  createWarehouse(payload: WarehousePayload): Observable<any> {
    return this.apiservice.post('warehouses', payload, { headers: this.authHeaders() });
  }

  updateWarehouse(id: number | string, payload: WarehousePayload): Observable<any> {
    return this.apiservice.put(`warehouses/${id}`, payload, { headers: this.authHeaders() });
  }

  updateWarehouseStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`warehouses/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  canDeactivateWarehouse(id: number | string): Observable<any> {
    return this.apiservice.get(`warehouses/${id}/can-deactivate`, { headers: this.authHeaders() });
  }

  // ==================== GODOWNS API ====================

  getGodowns(params?: GodownListParams): Observable<any> {
    let httpParams = this.buildListParams(params);
    if (params?.warehouse_id !== undefined && params?.warehouse_id !== null && params?.warehouse_id !== '' && params?.warehouse_id !== 'all') {
      httpParams = httpParams.set('warehouse_id', String(params.warehouse_id));
    }
    return this.apiservice.get('godowns', { headers: this.authHeaders(), params: httpParams });
  }

  getGodownById(id: number | string): Observable<any> {
    return this.apiservice.get(`godowns/${id}`, { headers: this.authHeaders() });
  }

  createGodown(payload: GodownPayload): Observable<any> {
    return this.apiservice.post('godowns', payload, { headers: this.authHeaders() });
  }

  updateGodown(id: number | string, payload: GodownPayload): Observable<any> {
    return this.apiservice.put(`godowns/${id}`, payload, { headers: this.authHeaders() });
  }

  updateGodownStatus(id: number | string, is_active: boolean): Observable<any> {
    return this.apiservice.patch(`godowns/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  canDeactivateGodown(id: number | string): Observable<any> {
    return this.apiservice.get(`godowns/${id}/can-deactivate`, { headers: this.authHeaders() });
  }
}
