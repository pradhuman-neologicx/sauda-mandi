import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
    name: 'numberFormat',
    standalone: true,
})
export class NumberFormatPipe implements PipeTransform {

  transform(value: number | string): string {
    const num = Number(value);
    if (num > 999) {
      const formattedValue = num / 1000;
      return `${formattedValue}k`;
    } else {
      return String(value);
    }
  }

}
