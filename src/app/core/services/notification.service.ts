import { HttpClient } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { ApiService } from "./api.service";
import { JwtService } from "./jwt.service";

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  constructor(
    private http: HttpClient,
    private apiservice: ApiService,
    private jwtService: JwtService
  ) {}

  Getnotification(sudentId: string | number) {
    return this.apiservice.get('notifications/' + sudentId + '/student');
  }
  deletenotification(sudentId: string | number) {
    return this.apiservice.delete('notifications/' + sudentId + '/student');
  }
}


