import { HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiEnvelope, ApiService } from './api.service';
import { JwtService } from './jwt.service';

interface MasterPagination {
  current_page?: number;
  per_page?: number;
  total?: number;
  last_page?: number;
}

interface MasterListResponse<T> {
  status?: number;
  message?: string;
  data?: {
    items?: T[];
    data?: T[];
    pagination?: MasterPagination;
    meta?: MasterPagination;
  };
  meta?: MasterPagination;
  total?: number;
}

interface MasterItemResponse<T> {
  status?: number;
  message?: string;
  data?: T;
}

interface LookupsData {
  firms?: Array<{ id: number; name: string; is_active?: boolean }>;
  parties?: Array<{ id: number; name: string; phone?: string; is_active?: boolean }>;
  categories?: CategoryApiItem[];
  sub_categories?: SubCategoryApiItem[];
  uoms?: UomApiItem[];
  products?: ProductApiItem[];
  warehouses?: Array<{
    id: number;
    name: string;
    city?: string | null;
    address?: string | null;
    party_id?: number | null;
    party?: { id: number; name: string } | null;
    is_active?: boolean;
  }>;
  godowns?: GodownApiItem[];
}

interface LookupsResponse extends LookupsData {
  status?: number;
  message?: string;
  data?: LookupsData;
}

interface CanDeactivateResponse {
  status?: number;
  message?: string;
  allowed?: boolean;
  can_deactivate?: boolean;
  reasons?: string[];
  blockers?: string[];
  data?: {
    allowed?: boolean;
    can_deactivate?: boolean;
    reasons?: string[];
    blockers?: string[];
    message?: string;
  };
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

interface CategoryPayload {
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

interface SubCategoryPayload {
  category_id: number;
  name: string;
}

interface SubCategoryListParams extends MasterListParams {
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

interface UomPayload {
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
  category?: {
    id: number;
    name: string;
  } | null;
  category_name?: string | null;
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

interface ProductListParams extends MasterListParams {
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

interface GodownListParams extends MasterListParams {
  warehouse_id?: number | string;
}

interface MasterListParams {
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
  getLookups(include: string | string[]): Observable<LookupsResponse> {
    const includeValue = Array.isArray(include) ? include.join(',') : include;
    return this.apiservice.get<LookupsResponse>('lookups', {
      headers: this.authHeaders(),
      params: new HttpParams().set('include', includeValue),
    });
  }

  // ==================== FIRMS API ====================
  getFirms(params?: MasterListParams): Observable<MasterListResponse<FirmApiItem>> {
    return this.apiservice.get<MasterListResponse<FirmApiItem>>('firms', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getFirmById(id: number | string): Observable<MasterItemResponse<FirmApiItem>> {
    return this.apiservice.get<MasterItemResponse<FirmApiItem>>(`firms/${id}`, { headers: this.authHeaders() });
  }

  createFirm(body: FirmPayload): Observable<MasterItemResponse<FirmApiItem>> {
    return this.apiservice.post<MasterItemResponse<FirmApiItem>>('firms', body, { headers: this.authHeaders() });
  }

  updateFirm(id: number | string, body: FirmPayload): Observable<MasterItemResponse<FirmApiItem>> {
    return this.apiservice.put<MasterItemResponse<FirmApiItem>>(`firms/${id}`, body, { headers: this.authHeaders() });
  }

  updateFirmStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`firms/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== PARTIES API ====================
  getParties(params?: MasterListParams): Observable<MasterListResponse<PartyApiItem>> {
    return this.apiservice.get<MasterListResponse<PartyApiItem>>('parties', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getPartyById(id: number | string): Observable<MasterItemResponse<PartyApiItem>> {
    return this.apiservice.get<MasterItemResponse<PartyApiItem>>(`parties/${id}`, { headers: this.authHeaders() });
  }

  createParty(body: PartyPayload): Observable<MasterItemResponse<PartyApiItem>> {
    return this.apiservice.post<MasterItemResponse<PartyApiItem>>('parties', body, { headers: this.authHeaders() });
  }

  updateParty(id: number | string, body: PartyPayload): Observable<MasterItemResponse<PartyApiItem>> {
    return this.apiservice.put<MasterItemResponse<PartyApiItem>>(`parties/${id}`, body, { headers: this.authHeaders() });
  }

  updatePartyStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`parties/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== CATEGORIES API ====================
  getCategories(params?: MasterListParams): Observable<MasterListResponse<CategoryApiItem>> {
    return this.apiservice.get<MasterListResponse<CategoryApiItem>>('categories', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getCategoryById(id: number | string): Observable<MasterItemResponse<CategoryApiItem>> {
    return this.apiservice.get<MasterItemResponse<CategoryApiItem>>(`categories/${id}`, { headers: this.authHeaders() });
  }

  createCategory(body: CategoryPayload): Observable<MasterItemResponse<CategoryApiItem>> {
    return this.apiservice.post<MasterItemResponse<CategoryApiItem>>('categories', body, { headers: this.authHeaders() });
  }

  updateCategory(id: number | string, body: CategoryPayload): Observable<MasterItemResponse<CategoryApiItem>> {
    return this.apiservice.put<MasterItemResponse<CategoryApiItem>>(`categories/${id}`, body, { headers: this.authHeaders() });
  }

  updateCategoryStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`categories/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== SUB CATEGORIES API ====================
  getSubCategories(params?: SubCategoryListParams): Observable<MasterListResponse<SubCategoryApiItem>> {
    let httpParams = this.buildListParams(params);
    if (params?.category_id) {
      httpParams = httpParams.set('category_id', String(params.category_id));
    }
    return this.apiservice.get<MasterListResponse<SubCategoryApiItem>>('sub-categories', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getSubCategoryById(id: number | string): Observable<MasterItemResponse<SubCategoryApiItem>> {
    return this.apiservice.get<MasterItemResponse<SubCategoryApiItem>>(`sub-categories/${id}`, { headers: this.authHeaders() });
  }

  createSubCategory(body: SubCategoryPayload): Observable<MasterItemResponse<SubCategoryApiItem>> {
    return this.apiservice.post<MasterItemResponse<SubCategoryApiItem>>('sub-categories', body, { headers: this.authHeaders() });
  }

  updateSubCategory(id: number | string, body: SubCategoryPayload): Observable<MasterItemResponse<SubCategoryApiItem>> {
    return this.apiservice.put<MasterItemResponse<SubCategoryApiItem>>(`sub-categories/${id}`, body, { headers: this.authHeaders() });
  }

  updateSubCategoryStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`sub-categories/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== UOMS API ====================
  getUoms(params?: MasterListParams): Observable<MasterListResponse<UomApiItem>> {
    return this.apiservice.get<MasterListResponse<UomApiItem>>('uoms', {
      headers: this.authHeaders(),
      params: this.buildListParams(params),
    });
  }

  getUomById(id: number | string): Observable<MasterItemResponse<UomApiItem>> {
    return this.apiservice.get<MasterItemResponse<UomApiItem>>(`uoms/${id}`, { headers: this.authHeaders() });
  }

  createUom(body: UomPayload): Observable<MasterItemResponse<UomApiItem>> {
    return this.apiservice.post<MasterItemResponse<UomApiItem>>('uoms', body, { headers: this.authHeaders() });
  }

  updateUom(id: number | string, body: UomPayload): Observable<MasterItemResponse<UomApiItem>> {
    return this.apiservice.put<MasterItemResponse<UomApiItem>>(`uoms/${id}`, body, { headers: this.authHeaders() });
  }

  updateUomStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`uoms/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== PRODUCTS API ====================
  getProducts(params?: ProductListParams): Observable<MasterListResponse<ProductApiItem>> {
    let httpParams = this.buildListParams(params);
    if (params?.category_id) {
      httpParams = httpParams.set('category_id', String(params.category_id));
    }
    if (params?.sub_category_id) {
      httpParams = httpParams.set('sub_category_id', String(params.sub_category_id));
    }
    return this.apiservice.get<MasterListResponse<ProductApiItem>>('products', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getProductById(id: number | string): Observable<MasterItemResponse<ProductApiItem>> {
    return this.apiservice.get<MasterItemResponse<ProductApiItem>>(`products/${id}`, { headers: this.authHeaders() });
  }

  createProduct(body: ProductPayload): Observable<MasterItemResponse<ProductApiItem>> {
    return this.apiservice.post<MasterItemResponse<ProductApiItem>>('products', body, { headers: this.authHeaders() });
  }

  updateProduct(id: number | string, body: ProductPayload): Observable<MasterItemResponse<ProductApiItem>> {
    return this.apiservice.put<MasterItemResponse<ProductApiItem>>(`products/${id}`, body, { headers: this.authHeaders() });
  }

  updateProductStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`products/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  // ==================== WAREHOUSES API ====================

  getWarehouses(params?: WarehouseListParams): Observable<MasterListResponse<WarehouseApiItem>> {
    let httpParams = this.buildListParams(params);
    if (params?.party_id !== undefined && params.party_id !== null && params.party_id !== '') {
      httpParams = httpParams.set('party_id', String(params.party_id));
    }
    if (params?.city && params.city.trim()) {
      httpParams = httpParams.set('city', params.city.trim());
    }
    return this.apiservice.get<MasterListResponse<WarehouseApiItem>>('warehouses', {
      headers: this.authHeaders(),
      params: httpParams,
    });
  }

  getWarehouseById(id: number | string): Observable<MasterItemResponse<WarehouseApiItem>> {
    return this.apiservice.get<MasterItemResponse<WarehouseApiItem>>(`warehouses/${id}`, { headers: this.authHeaders() });
  }

  createWarehouse(payload: WarehousePayload): Observable<MasterItemResponse<WarehouseApiItem>> {
    return this.apiservice.post<MasterItemResponse<WarehouseApiItem>>('warehouses', payload, { headers: this.authHeaders() });
  }

  updateWarehouse(id: number | string, payload: WarehousePayload): Observable<MasterItemResponse<WarehouseApiItem>> {
    return this.apiservice.put<MasterItemResponse<WarehouseApiItem>>(`warehouses/${id}`, payload, { headers: this.authHeaders() });
  }

  updateWarehouseStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`warehouses/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  canDeactivateWarehouse(id: number | string): Observable<CanDeactivateResponse> {
    return this.apiservice.get<CanDeactivateResponse>(`warehouses/${id}/can-deactivate`, { headers: this.authHeaders() });
  }

  // ==================== GODOWNS API ====================

  getGodowns(params?: GodownListParams): Observable<MasterListResponse<GodownApiItem>> {
    let httpParams = this.buildListParams(params);
    if (params?.warehouse_id !== undefined && params?.warehouse_id !== null && params?.warehouse_id !== '' && params?.warehouse_id !== 'all') {
      httpParams = httpParams.set('warehouse_id', String(params.warehouse_id));
    }
    return this.apiservice.get<MasterListResponse<GodownApiItem>>('godowns', { headers: this.authHeaders(), params: httpParams });
  }

  getGodownById(id: number | string): Observable<MasterItemResponse<GodownApiItem>> {
    return this.apiservice.get<MasterItemResponse<GodownApiItem>>(`godowns/${id}`, { headers: this.authHeaders() });
  }

  createGodown(payload: GodownPayload): Observable<MasterItemResponse<GodownApiItem>> {
    return this.apiservice.post<MasterItemResponse<GodownApiItem>>('godowns', payload, { headers: this.authHeaders() });
  }

  updateGodown(id: number | string, payload: GodownPayload): Observable<MasterItemResponse<GodownApiItem>> {
    return this.apiservice.put<MasterItemResponse<GodownApiItem>>(`godowns/${id}`, payload, { headers: this.authHeaders() });
  }

  updateGodownStatus(id: number | string, is_active: boolean): Observable<ApiEnvelope> {
    return this.apiservice.patch(`godowns/${id}/status`, { is_active }, { headers: this.authHeaders() });
  }

  canDeactivateGodown(id: number | string): Observable<CanDeactivateResponse> {
    return this.apiservice.get<CanDeactivateResponse>(`godowns/${id}/can-deactivate`, { headers: this.authHeaders() });
  }
}
