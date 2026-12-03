import { Component, inject } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { Inventory } from '../inventory';

@Component({
  selector: 'app-audit-log',
  imports: [JsonPipe],
  templateUrl: './audit-log.html',
})
export class AuditLog {
  inv = inject(Inventory);
}