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
  MastersService,
  UomApiItem,
} from 'src/app/core/services/masters.service';
import { NotificationService } from 'src/app/core/services/notificationnew.service';

export interface UomViewRecord {
  id: number;
  name: string;
  isActive: boolean;
}

@Component({
  selector: 'app-uom',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, NgxPaginationModule],
  templateUrl: './uom.component.html',
  styleUrl: './uom.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class UomComponent implements OnInit {
  private fb = inject(FormBuilder);
  private mastersService = inject(MastersService);
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);

  filteredPackagingUoms: UomViewRecord[] = [];
  totalUoms = 0;

  // Search (on Search button click)
  searchTerm = '';
  appliedSearchTerm = '';
  showReset = false;

  // Pagination
  page = 1;
  tableSize: number | 'all' = 10;
  tableSizes: (number | 'all')[] = [10, 25, 50, 'all'];

  itemsPerPageCount: number = 10;
  showingStart: number = 0;
  showingEnd: number = 0;

  // Packaging UOM Modal
  isPkgModalOpen = false;
  isPkgEdit = false;
  isSubmitting = false;
  selectedPkgUom: UomViewRecord | null = null;
  pkgForm!: FormGroup;

  formError = '';

  ngOnInit(): void {
    this.pkgForm = this.fb.group({
      name: [
        '',
        [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(50),
          Validators.pattern(/^[^<>]*\S[^<>]*$/),
        ],
      ],
    });

    this.loadUoms();
  }

  private mapUom(item: UomApiItem): UomViewRecord {
    return {
      id: item.id,
      name: item.name,
      isActive: Boolean(item.is_active),
    };
  }

  loadUoms(): void {
    const perPage = this.tableSize === 'all' ? 100 : Number(this.tableSize);
    this.itemsPerPageCount = perPage;

    this.mastersService
      .getUoms({
        search: this.appliedSearchTerm,
        page: this.page,
        per_page: perPage,
      })
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const items: UomApiItem[] = res.data.items || [];
            this.filteredPackagingUoms = items.map((u) => this.mapUom(u));
            const pagination = res.data.pagination;
            this.totalUoms =
              pagination?.total ?? this.filteredPackagingUoms.length;
            this.page = pagination?.current_page ?? this.page;
            this.itemsPerPageCount = pagination?.per_page ?? perPage;
            this.updatePaginationCounters();
          }
        },
        error: () => {
          this.filteredPackagingUoms = [];
          this.totalUoms = 0;
          this.updatePaginationCounters();
        },
      });
  }

  onSearch(): void {
    this.appliedSearchTerm = this.searchTerm.trim();
    this.showReset = !!this.appliedSearchTerm;
    this.page = 1;
    this.loadUoms();
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.appliedSearchTerm = '';
    this.showReset = false;
    this.page = 1;
    this.loadUoms();
  }

  updatePaginationCounters(): void {
    if (this.totalUoms === 0 || this.filteredPackagingUoms.length === 0) {
      this.showingStart = 0;
      this.showingEnd = 0;
    } else {
      this.showingStart = (this.page - 1) * this.itemsPerPageCount + 1;
      this.showingEnd = Math.min(
        this.showingStart + this.filteredPackagingUoms.length - 1,
        this.totalUoms,
      );
    }
  }

  onTableSizeChange(): void {
    this.page = 1;
    this.loadUoms();
  }

  onTableDataChange(pageNumber: number): void {
    this.page = pageNumber;
    this.loadUoms();
  }

  // ── Packaging UOM Modal Handlers ──

  openAddPackagingModal(): void {
    this.isPkgEdit = false;
    this.selectedPkgUom = null;
    this.formError = '';
    this.pkgForm.reset({ name: '' });
    this.isPkgModalOpen = true;
  }

  openEditPackagingModal(uom: UomViewRecord): void {
    this.isPkgEdit = true;
    this.selectedPkgUom = uom;
    this.formError = '';
    this.pkgForm.reset({ name: uom.name });
    this.isPkgModalOpen = true;

    this.mastersService
      .getUomById(uom.id)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200 && res?.data) {
            const latest = this.mapUom(res.data);
            this.selectedPkgUom = latest;
            this.pkgForm.patchValue({ name: latest.name });
          }
        },
      });
  }

  closePkgModal(): void {
    this.isPkgModalOpen = false;
    this.formError = '';
  }

  submitPackagingUom(): void {
    this.formError = '';
    if (this.pkgForm.invalid) {
      this.pkgForm.markAllAsTouched();
      this.formError = 'Please enter a valid Packaging UOM name.';
      return;
    }

    const name = (this.pkgForm.value.name || '').trim();
    this.isSubmitting = true;
    const request$ =
      this.isPkgEdit && this.selectedPkgUom
        ? this.mastersService.updateUom(this.selectedPkgUom.id, { name })
        : this.mastersService.createUom({ name });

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
                (this.isPkgEdit
                  ? 'UOM updated successfully'
                  : 'UOM created successfully'),
              'success',
              2500,
            );
            this.closePkgModal();
            this.cdr.detectChanges();
            this.loadUoms();
          } else {
            this.formError = res?.message || 'Operation failed';
            this.cdr.detectChanges();
          }
        },
        error: (err: any) => {
          this.isSubmitting = false;
          this.formError = err?.message || 'Failed to save UOM';
          this.cdr.detectChanges();
        },
      });
  }

  togglePkgStatus(uom: UomViewRecord): void {
    const nextStatus = !uom.isActive;
    this.mastersService
      .updateUomStatus(uom.id, nextStatus)
      .pipe(finalize(() => this.cdr.detectChanges()))
      .subscribe({
        next: (res: any) => {
          if (res?.status === 200) {
            this.notificationService.show(
              res.message || 'UOM status updated',
              'success',
              2500,
            );
            this.loadUoms();
          }
        },
      });
  }
}
