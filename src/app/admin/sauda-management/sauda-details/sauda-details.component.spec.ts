import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SaudaDetailsComponent } from './sauda-details.component';

describe('SaudaDetailsComponent', () => {
  let component: SaudaDetailsComponent;
  let fixture: ComponentFixture<SaudaDetailsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SaudaDetailsComponent]
    })
      .compileComponents();

    fixture = TestBed.createComponent(SaudaDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
