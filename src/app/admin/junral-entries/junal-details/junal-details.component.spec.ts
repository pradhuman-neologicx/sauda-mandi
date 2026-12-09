import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { JunalDetailsComponent } from './junal-details.component';

describe('JunalDetailsComponent', () => {
  let component: JunalDetailsComponent;
  let fixture: ComponentFixture<JunalDetailsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JunalDetailsComponent],
      providers: [provideRouter([])]
    })
      .compileComponents();

    fixture = TestBed.createComponent(JunalDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
