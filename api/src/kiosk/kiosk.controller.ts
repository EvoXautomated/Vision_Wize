import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators.js';
import { langOf } from '../common/error-i18n.js';
import { KioskRegistrationDto } from './kiosk.dto.js';
import { KioskService } from './kiosk.service.js';

/** Modo registro del iPad: sin sesión, con el dispositivo autorizado como puerta. */
@ApiTags('kiosk')
@Controller('kiosk')
export class KioskController {
  constructor(private readonly kiosk: KioskService) {}

  @Public()
  @Get('config')
  config(
    @Headers('x-device-token') device: string | undefined,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ) {
    return this.kiosk.config(device, langOf(acceptLanguage));
  }

  /** Responde siempre lo mismo con datos válidos: no revela si el cliente ya existía. */
  @Public()
  @Post('registrations')
  @HttpCode(HttpStatus.CREATED)
  register(
    @Body() dto: KioskRegistrationDto,
    @Headers('x-device-token') device: string | undefined,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ) {
    return this.kiosk.register(dto, device, langOf(acceptLanguage));
  }
}
