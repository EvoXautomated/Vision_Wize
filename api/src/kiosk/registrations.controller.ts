import { Body, Controller, Headers, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, Can, CurrentUser } from '../common/decorators.js';
import { langOf } from '../common/error-i18n.js';
import { ApplyRegistrationDto } from './kiosk.dto.js';
import { RegistrationsService } from './registrations.service.js';

/** Avisos del autorregistro que resuelve el equipo. */
@ApiTags('self-registrations')
@ApiBearerAuth()
@Controller('self-registrations')
export class RegistrationsController {
  constructor(private readonly registrations: RegistrationsService) {}

  @Can('clients.write')
  @Post(':id/apply')
  @HttpCode(HttpStatus.NO_CONTENT)
  apply(
    @Param('id') id: string,
    @Body() dto: ApplyRegistrationDto,
    @CurrentUser() me: AuthUser,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ) {
    return this.registrations.apply(id, dto.force ?? false, me, langOf(acceptLanguage));
  }

  @Can('clients.write')
  @Post(':id/dismiss')
  @HttpCode(HttpStatus.NO_CONTENT)
  dismiss(@Param('id') id: string, @CurrentUser() me: AuthUser) {
    return this.registrations.dismiss(id, me);
  }

  @Can('clients.write')
  @Post(':id/distinct')
  @HttpCode(HttpStatus.NO_CONTENT)
  distinct(@Param('id') id: string, @CurrentUser() me: AuthUser) {
    return this.registrations.distinct(id, me);
  }
}
