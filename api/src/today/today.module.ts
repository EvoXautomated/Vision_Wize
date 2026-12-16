import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { ClientsModule } from '../clients/clients.module.js';
import { KioskModule } from '../kiosk/kiosk.module.js';
import { VisitsModule } from '../visits/visits.module.js';
import { TodayController } from './today.controller.js';

@Module({ imports: [ClientsModule, VisitsModule, AppointmentsModule, KioskModule], controllers: [TodayController] })
export class TodayModule {}
