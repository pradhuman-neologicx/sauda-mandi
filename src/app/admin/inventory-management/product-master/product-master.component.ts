import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NgxPaginationModule } from 'ngx-pagination';
import { NgSelectModule } from '@ng-select/ng-select';
import { finalize } from 'rxjs/operators';
import {
  MastersService,
  ProductApiItem,
  ProductPayload,
} from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

export interface LookupCategory {
  id: number;
  name: string;
}

export interface LookupSubCategory {
  id: number;
  name: string;
  category_id: number;
}

export interface LookupUom {
  id: number;
  name: string;
}

export interface ProductViewRecord {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  subCategoryId: number;
  subCategoryName: string;
  uoms: Array<{ id: number; name: string }>;
  isActive: boolean;
}

@Component({
  selector: 'app-product-master',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    NgxPaginationModule,
    NgSelectModule,
  ],
  templateUrl: './product-master.component.html',
  styleUrl: './product-master.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ProductMasterComponent implements OnInit {
  private fb = inject(FormBuilder);
  private mastersService = inject(MastersService);
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);

  filteredProducts: ProductViewRecord[] = [];
  totalProducts = 0;

  categories: LookupCategory[] = [];
  subCategories: LookupSubCategory[] = [];
  packagingUoms: LookupUom[] = [];

  // Search & Filters
  searchTerm = '';
  appliedSearchTerm = '';
  selectedCategoryId: 'All' | number = 'All';
  selectedSubCategoryId: 'All' | number = 'All';
  showReset = false;

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  itemsPerPageCount: number = 10;
  showingStart: number = 0;
  showingEnd: number = 0;

  // Modals
  isFormOpen = false;
  isViewOpen = false;
  isEditMode = false;
  isSubmitting = false;
  selectedProduct: ProductViewRecord | null = null;
  productForm!: FormGroup;
  formError = '';

  ngOnInit(): void {
    this.productForm = this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(150),
          Validators.pattern(/^[^<>]*\S[^<>]*$/),
        ],
      ],
      categoryId: ['', [Validators.required]],
      subCategoryId: ['', [Validators.required]],
      uomIds: [[], [Validators.required, Validators.minLength(1)]],
    });

    this.loadLookups();
    this.loadProducts();
  }

  private mapProduct(item: ProductApiItem): ProductViewRecord {
    const categoryId = item.sub_category?.category_id || 0;
    const categoryName =
      this.categories.find((c) => c.id === categoryId)?.name || '—';
    return {
      id: item.id,
      name: item.name,
      categoryId,
      categoryName,
      subCategoryId: item.sub_category_id,
      subCategoryName: item.sub_category?.name || '—',
      uoms: Array.isArray(item.uoms) ? item.uoms : [],
      isActive: Boolean(item.is_active),
    };
  }

  loadLookups(): void {
    this.mastersService
      .getLookups(['categories', 'sub_categories', 'uoms'])
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            this.categories = res.data.categories || [];
            this.subCategories = res.data.sub_categories || [];
            this.packagingUoms = res.data.uoms || [];
            // Refresh categoryName on any already-loaded rows
            this.filteredProducts = this.filteredProducts.map((p) => ({
              ...p,
              categoryName: this.getCategoryName(p.categoryId),
            }));
          }
        },
      });
  }

  loadProducts(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    this.mastersService
      .getProducts({
        search: this.appliedSearchTerm,
        category_id:
          this.selectedCategoryId === 'All' ? '' : this.selectedCategoryId,
        sub_category_id:
          this.selectedSubCategoryId === 'All'
            ? ''
            : this.selectedSubCategoryId,
        page: this.page,
        per_page: perPage,
      })
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const items: ProductApiItem[] = res.data.items || [];
            this.filteredProducts = items.map((p) => this.mapProduct(p));
            const pagination = res.data.pagination;
            this.totalProducts =
              pagination?.total ?? this.filteredProducts.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;
            this.updatePaginationCounters();
          }
        },
        error: () => {
          this.filteredProducts = [];
          this.totalProducts = 0;
          this.updatePaginationCounters();
        },
      });
  }

  get filterSubCategories(): LookupSubCategory[] {
    if (this.selectedCategoryId === 'All') {
      return this.subCategories;
    }
    const catId = Number(this.selectedCategoryId);
    return this.subCategories.filter((sc) => sc.category_id === catId);
  }

  get formSubCategories(): LookupSubCategory[] {
    const catId = Number(this.productForm?.get('categoryId')?.value);
    if (!catId) return [];
    return this.subCategories.filter((sc) => sc.category_id === catId);
  }

  getCategoryName(categoryId: number): string {
    return this.categories.find((c) => c.id === categoryId)?.name || '—';
  }

  onCategoryFilterChange(): void {
    if (this.selectedCategoryId !== 'All') {
      const catId = Number(this.selectedCategoryId);
      const validSub = this.subCategories.some(
        (sc) =>
          sc.id === Number(this.selectedSubCategoryId) &&
          sc.category_id === catId,
      );
      if (!validSub) {
        this.selectedSubCategoryId = 'All';
      }
    }
    this.page = 1;
    this.loadProducts();
  }

  onSubCategoryFilterChange(): void {
    this.page = 1;
    this.loadProducts();
  }

  onFormCategoryChange(): void {
    const currentSubId = Number(this.productForm.get('subCategoryId')?.value);
    const catId = Number(this.productForm.get('categoryId')?.value);
    const stillValid = this.subCategories.some(
      (sc) => sc.id === currentSubId && sc.category_id === catId,
    );
    if (!stillValid) {
      this.productForm.patchValue({ subCategoryId: '' });
    }
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.page = 1;
    this.loadProducts();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.selectedCategoryId = 'All';
    this.selectedSubCategoryId = 'All';
    this.page = 1;
    this.loadProducts();
  }

  updatePaginationCounters(): void {
    this.showReset =
      this.appliedSearchTerm.length > 0 ||
      this.selectedCategoryId !== 'All' ||
      this.selectedSubCategoryId !== 'All';

    if (this.totalProducts === 0 || this.filteredProducts.length === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.showingStart + this.filteredProducts.length - 1,
        this.totalProducts,
      );
    }
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadProducts();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.loadProducts();
  }

  selectAllUoms(): void {
    const allIds = this.packagingUoms.map((u) => u.id);
    this.productForm.get('uomIds')?.setValue(allIds);
    this.productForm.get('uomIds')?.markAsDirty();
  }

  clearAllUoms(): void {
    this.productForm.get('uomIds')?.setValue([]);
    this.productForm.get('uomIds')?.markAsDirty();
  }

  openAddModal(): void {
    this.isEditMode = false;
    this.selectedProduct = null;
    this.formError = '';
    this.loadLookups();
    this.productForm.reset({
      name: '',
      categoryId: '',
      subCategoryId: '',
      uomIds: [],
    });
    this.isFormOpen = true;
  }

  openEditModal(prod: ProductViewRecord): void {
    this.isEditMode = true;
    this.selectedProduct = prod;
    this.formError = '';
    this.loadLookups();

    this.productForm.reset({
      name: prod.name,
      categoryId: prod.categoryId || '',
      subCategoryId: prod.subCategoryId || '',
      uomIds: prod.uoms.map((u) => u.id),
    });
    this.isFormOpen = true;

    this.mastersService
      .getProductById(prod.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const latest = this.mapProduct(res.data);
            this.selectedProduct = latest;
            this.productForm.patchValue({
              name: latest.name,
              categoryId: latest.categoryId || '',
              subCategoryId: latest.subCategoryId || '',
              uomIds: latest.uoms.map((u) => u.id),
            });
          }
        },
      });
  }

  openViewModal(prod: ProductViewRecord): void {
    this.selectedProduct = prod;
    this.isViewOpen = true;

    this.mastersService
      .getProductById(prod.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            this.selectedProduct = this.mapProduct(res.data);
          }
        },
      });
  }

  closeModals(): void {
    this.isFormOpen = false;
    this.isViewOpen = false;
    this.formError = '';
  }

  submitProduct(): void {
    this.formError = '';
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      this.formError = 'Please complete all required fields.';
      return;
    }

    const v = this.productForm.value;
    const uomIds: number[] = Array.isArray(v.uomIds)
      ? v.uomIds.map((id: any) => Number(id)).filter((id: number) => id > 0)
      : [];

    if (uomIds.length === 0) {
      this.productForm.get('uomIds')?.markAsTouched();
      this.formError = 'Please select at least one Packaging UOM.';
      return;
    }

    const payload: ProductPayload = {
      name: (v.name || '').trim(),
      sub_category_id: Number(v.subCategoryId),
      uom_ids: uomIds,
    };

    this.isSubmitting = true;
    const request$ =
      this.isEditMode && this.selectedProduct
        ? this.mastersService.updateProduct(this.selectedProduct.id, payload)
        : this.mastersService.createProduct(payload);

    request$
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (res: any) => {
          this.isSubmitting = false;
          if (res?.status === 200 || res?.status === 201) {
            this.notificationService.show(
              res.message ||
                (this.isEditMode
                  ? 'Product updated successfully'
                  : 'Product created successfully'),
              'success',
              3000,
            );
            this.closeModals();
            this.cdr.detectChanges();
            this.loadProducts();
          } else {
            this.formError = res?.message || 'Operation failed';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.formError = err?.message || 'Failed to save product';
          this.cdr.detectChanges();
        },
      });
  }

  toggleStatus(prod: ProductViewRecord): void {
    const nextStatus = !prod.isActive;
    this.mastersService
      .updateProductStatus(prod.id, nextStatus)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'Product status updated',
              'success',
              2500,
            );
            this.loadProducts();
          }
        },
      });
  }
}
