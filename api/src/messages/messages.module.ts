import { Global, Module } from '@nestjs/common';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';
import { ResendController } from './resend.controller.js';
import { TwilioController } from './twilio.controller.js';
import { WeeklySummaryService } from './weekly-summary.service.js';

@Global()
@Module({
  controllers: [MessagesController, TwilioController, ResendController],
  providers: [MessagesService, WeeklySummaryService],
  exports: [MessagesService],
})
export class MessagesModule {}
