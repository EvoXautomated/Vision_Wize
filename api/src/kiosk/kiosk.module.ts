import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module.js';
import { KioskController } from './kiosk.controller.js';
import { KioskService } from './kiosk.service.js';
import { RegistrationsController } from './registrations.controller.js';
import { RegistrationsService } from './registrations.service.js';

@Module({
  imports: [ClientsModule],
  controllers: [KioskController, RegistrationsController],
  providers: [KioskService, RegistrationsService],
  exports: [RegistrationsService],
})
export class KioskModule {}
