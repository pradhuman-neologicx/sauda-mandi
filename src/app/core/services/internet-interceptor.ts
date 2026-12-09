import { Injectable } from "@angular/core";
import {
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpInterceptor,
  HttpErrorResponse,
} from "@angular/common/http";
import { Observable, throwError } from "rxjs";


@Injectable()
export class InternetInterceptor implements HttpInterceptor {
  constructor() {}

  intercept(
    request: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    // check to see if there's internet
    if (!window.navigator.onLine) {
        window.alert("Internet is required.");
      // if there is no internet, throw a HttpErrorResponse error
      // since an error is thrown, the function will terminate here
      return throwError(
        new HttpErrorResponse({ error: "Internet is required." })
      
      );
    } else {
      // else return the normal request
      return next.handle(request);
    }
  }
}
