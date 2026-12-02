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
import { finalize } from 'rxjs/operators';
import {
  CategoryApiItem,
  MastersService,
  SubCategoryApiItem,
} from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

export interface CategoryViewRecord {
  id: number;
  name: string;
  isActive: boolean;
}

export interface SubCategoryViewRecord {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  isActive: boolean;
}

@Component({
  selector: 'app-categories',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, NgxPaginationModule],
  templateUrl: './categories.component.html',
  styleUrl: './categories.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CategoriesComponent implements OnInit {
  private fb = inject(FormBuilder);
  private mastersService = inject(MastersService);
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);

  activeTab: 'Categories' | 'Sub Categories' = 'Categories';

  filteredCategories: CategoryViewRecord[] = [];
  filteredSubCategories: SubCategoryViewRecord[] = [];
  activeCategories: CategoryViewRecord[] = [];

  totalCategories = 0;
  totalSubCategories = 0;

  // Search (on Search button click)
  searchTerm = '';
  appliedSearchTerm = '';
  showReset = false;

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  activeListLength: number = 0;
  itemsPerPageCount: number = 10;
  showingStart: number = 0;
  showingEnd: number = 0;

  // Modals
  isCatModalOpen = false;
  isCatEdit = false;
  selectedCategory: CategoryViewRecord | null = null;
  categoryForm!: FormGroup;

  isSubModalOpen = false;
  isSubEdit = false;
  selectedSubCategory: SubCategoryViewRecord | null = null;
  subCategoryForm!: FormGroup;

  isSubmitting = false;
  formError = '';

  ngOnInit(): void {
    this.categoryForm = this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(100),
          Validators.pattern(/^[^<>]*\S[^<>]*$/),
        ],
      ],
    });
    this.subCategoryForm = this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(100),
          Validators.pattern(/^[^<>]*\S[^<>]*$/),
        ],
      ],
      categoryId: ['', [Validators.required]],
    });

    this.loadCategories();
    this.loadActiveCategories();
  }

  private mapCategory(item: CategoryApiItem): CategoryViewRecord {
    return {
      id: item.id,
      name: item.name,
      isActive: Boolean(item.is_active),
    };
  }

  private mapSubCategory(item: SubCategoryApiItem): SubCategoryViewRecord {
    return {
      id: item.id,
      name: item.name,
      categoryId: item.category_id,
      categoryName: item.category?.name || '—',
      isActive: Boolean(item.is_active),
    };
  }

  loadActiveCategories(): void {
    this.mastersService
      .getLookups('categories')
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const items: Array<{ id: number; name: string }> =
              res.data.categories || [];
            this.activeCategories = items.map((c) => ({
              id: c.id,
              name: c.name,
              isActive: true,
            }));
          }
        },
      });
  }

  loadCategories(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    this.mastersService
      .getCategories({
        search: this.appliedSearchTerm,
        page: this.page,
        per_page: perPage,
      })
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const items: CategoryApiItem[] = res.data.items || [];
            this.filteredCategories = items.map((c) => this.mapCategory(c));
            const pagination = res.data.pagination;
            this.totalCategories =
              pagination?.total ?? this.filteredCategories.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;
            this.updatePaginationCounters();
          }
        },
        error: () => {
          this.filteredCategories = [];
          this.totalCategories = 0;
          this.updatePaginationCounters();
        },
      });
  }

  loadSubCategories(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    this.mastersService
      .getSubCategories({
        search: this.appliedSearchTerm,
        page: this.page,
        per_page: perPage,
      })
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const items: SubCategoryApiItem[] = res.data.items || [];
            this.filteredSubCategories = items.map((sc) =>
              this.mapSubCategory(sc),
            );
            const pagination = res.data.pagination;
            this.totalSubCategories =
              pagination?.total ?? this.filteredSubCategories.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;
            this.updatePaginationCounters();
          }
        },
        error: () => {
          this.filteredSubCategories = [];
          this.totalSubCategories = 0;
          this.updatePaginationCounters();
        },
      });
  }

  private reloadActiveTab(): void {
    if (this.activeTab === 'Categories') {
      this.loadCategories();
    } else {
      this.loadSubCategories();
    }
  }

  setActiveTab(tab: 'Categories' | 'Sub Categories'): void {
    this.activeTab = tab;
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.showReset = false;
    this.page = 1;
    this.reloadActiveTab();
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.showReset = this.appliedSearchTerm.length > 0;
    this.page = 1;
    this.reloadActiveTab();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.showReset = false;
    this.page = 1;
    this.reloadActiveTab();
  }

  updatePaginationCounters(): void {
    const isCat = this.activeTab === 'Categories';
    const currentLen = isCat
      ? this.filteredCategories.length
      : this.filteredSubCategories.length;
    this.activeListLength = isCat
      ? this.totalCategories
      : this.totalSubCategories;

    if (this.activeListLength === 0 || currentLen === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.showingStart + currentLen - 1,
        this.activeListLength,
      );
    }
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.reloadActiveTab();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.reloadActiveTab();
  }

  getCategoryName(sub: SubCategoryViewRecord): string {
    if (sub.categoryName && sub.categoryName !== '—') return sub.categoryName;
    return (
      this.activeCategories.find((c) => c.id === sub.categoryId)?.name || '—'
    );
  }

  // ── Category CRUD ──
  openAddCategoryModal(): void {
    this.isCatEdit = false;
    this.selectedCategory = null;
    this.formError = '';
    this.categoryForm.reset({ name: '' });
    this.isCatModalOpen = true;
  }

  openEditCategoryModal(cat: CategoryViewRecord): void {
    this.isCatEdit = true;
    this.selectedCategory = cat;
    this.formError = '';
    this.categoryForm.reset({ name: cat.name });
    this.isCatModalOpen = true;

    this.mastersService
      .getCategoryById(cat.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const latest = this.mapCategory(res.data);
            this.selectedCategory = latest;
            this.categoryForm.patchValue({ name: latest.name });
          }
        },
      });
  }

  submitCategory(): void {
    this.formError = '';
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      this.formError = 'Please fix the highlighted validation errors.';
      return;
    }

    const name = (this.categoryForm.value.name || '').trim();
    this.isSubmitting = true;
    const request$ =
      this.isCatEdit && this.selectedCategory
        ? this.mastersService.updateCategory(this.selectedCategory.id, { name })
        : this.mastersService.createCategory({ name });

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
                (this.isCatEdit
                  ? 'Category updated successfully'
                  : 'Category created successfully'),
              'success',
              3000,
            );
            this.closeModals();
            this.cdr.detectChanges();
            this.loadCategories();
            this.loadActiveCategories();
          } else {
            this.formError = res?.message || 'Operation failed';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.formError = err?.message || 'Failed to save category';
          this.cdr.detectChanges();
        },
      });
  }

  toggleCategoryStatus(cat: CategoryViewRecord): void {
    const nextStatus = !cat.isActive;
    this.mastersService
      .updateCategoryStatus(cat.id, nextStatus)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'Category status updated',
              'success',
              2500,
            );
            this.loadCategories();
            this.loadActiveCategories();
          }
        },
      });
  }

  // ── Sub-Category CRUD ──
  openAddSubCategoryModal(): void {
    this.isSubEdit = false;
    this.selectedSubCategory = null;
    this.formError = '';
    this.loadActiveCategories();
    this.subCategoryForm.reset({
      name: '',
      categoryId: this.activeCategories[0]?.id || '',
    });
    this.isSubModalOpen = true;
  }

  openEditSubCategoryModal(sub: SubCategoryViewRecord): void {
    this.isSubEdit = true;
    this.selectedSubCategory = sub;
    this.formError = '';
    this.loadActiveCategories();
    this.subCategoryForm.reset({
      name: sub.name,
      categoryId: sub.categoryId,
    });
    this.isSubModalOpen = true;

    this.mastersService
      .getSubCategoryById(sub.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const latest = this.mapSubCategory(res.data);
            this.selectedSubCategory = latest;
            this.subCategoryForm.patchValue({
              name: latest.name,
              categoryId: latest.categoryId,
            });
          }
        },
      });
  }

  submitSubCategory(): void {
    this.formError = '';
    if (this.subCategoryForm.invalid) {
      this.subCategoryForm.markAllAsTouched();
      this.formError = 'Please fix the highlighted validation errors.';
      return;
    }

    const { name, categoryId } = this.subCategoryForm.value;
    const payload = {
      name: (name || '').trim(),
      category_id: Number(categoryId),
    };

    this.isSubmitting = true;
    const request$ =
      this.isSubEdit && this.selectedSubCategory
        ? this.mastersService.updateSubCategory(
            this.selectedSubCategory.id,
            payload,
          )
        : this.mastersService.createSubCategory(payload);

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
                (this.isSubEdit
                  ? 'Sub category updated successfully'
                  : 'Sub category created successfully'),
              'success',
              3000,
            );
            this.closeModals();
            this.cdr.detectChanges();
            this.loadSubCategories();
          } else {
            this.formError = res?.message || 'Operation failed';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.formError = err?.message || 'Failed to save sub category';
          this.cdr.detectChanges();
        },
      });
  }

  toggleSubCategoryStatus(sub: SubCategoryViewRecord): void {
    const nextStatus = !sub.isActive;
    this.mastersService
      .updateSubCategoryStatus(sub.id, nextStatus)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'Sub category status updated',
              'success',
              2500,
            );
            this.loadSubCategories();
          }
        },
      });
  }

  closeModals(): void {
    this.isCatModalOpen = false;
    this.isSubModalOpen = false;
    this.formError = '';
  }
}
