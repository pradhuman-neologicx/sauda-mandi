import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
    selector: 'app-loginpages',
    standalone: true,
    templateUrl: './loginpages.component.html',
    styleUrl: './loginpages.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterOutlet]
})
export class LoginpagesComponent {

}
