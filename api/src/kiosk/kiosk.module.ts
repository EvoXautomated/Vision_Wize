import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module.js';
import { KioskController } from './kiosk.controller.js';
import { KioskService } from './kiosk.service.js';

@Module({ imports: [ClientsModule], controllers: [KioskController], providers: [KioskService] })
export class KioskModule {}
