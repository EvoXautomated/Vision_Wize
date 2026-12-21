import { Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module.js';
import { VisitsModule } from '../visits/visits.module.js';
import { KioskController } from './kiosk.controller.js';
import { KioskService } from './kiosk.service.js';
import { RegistrationsController } from './registrations.controller.js';
import { RegistrationsService } from './registrations.service.js';

@Module({
  imports: [ClientsModule, VisitsModule],
  controllers: [KioskController, RegistrationsController],
  providers: [KioskService, RegistrationsService],
  exports: [RegistrationsService],
})
export class KioskModule {}
