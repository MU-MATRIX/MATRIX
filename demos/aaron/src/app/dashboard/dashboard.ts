import { Component, inject } from '@angular/core';
import { Inventory } from '../inventory';

@Component({
  selector: 'app-dashboard',
  imports: [],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  inv = inject(Inventory);
}