import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { type AuthUser, Can, CurrentUser } from '../common/decorators.js';
import { csvRow } from '../common/csv.js';
import { langOf, localize } from '../common/error-i18n.js';
import { shopDate } from '../common/tz.js';
import {
  CreateClientDto,
  DuplicatesQuery,
  ImportDto,
  ListClientsQuery,
  FamilyDto,
  MergeDto,
  NoteDto,
  UpdateClientDto,
} from './clients.dto.js';
import { ClientsService, toClientJson } from './clients.service.js';
import { ImportService } from './import.service.js';

@ApiTags('clients')
@ApiBearerAuth()
@Controller('clients')
export class ClientsController {
  constructor(
    private readonly clients: ClientsService,
    private readonly importer: ImportService,
  ) {}

  @Can('clients.read')
  @Get()
  list(@Query() q: ListClientsQuery, @CurrentUser() me: AuthUser) {
    return this.clients.list(q, me);
  }

  /** Aviso al registrar: ¿ya existe alguien con ese teléfono, correo o nombre? */
  @Can('clients.read')
  @Get('duplicates')
  duplicates(@Query() q: DuplicatesQuery, @CurrentUser() me: AuthUser) {
    return this.clients.duplicates(q, me);
  }

  @Can('clients.export')
  @Get('export.csv')
  async export(@CurrentUser() me: AuthUser, @Res() res: Response) {
    const rows = await this.clients.exportRows(me);
    const head = csvRow([
      'Nombre', 'Apellido', 'Teléfono', 'Correo', 'Nacimiento', 'Dirección',
      'Vendedora', 'Último examen', 'Próxima revisión', 'Etiquetas',
      'Acepta SMS', 'Acepta correo', 'Baja', 'Cómo nos conoció', 'Alta',
    ]);
    const body = rows
      .map((c) =>
        csvRow([
          c.firstName, c.lastName, c.phone ? `+${c.phone}` : '', c.email, c.birthDate,
          c.address, c.seller?.fullName, c.lastExamAt, c.nextExamDue,
          c.tags.map((t) => t.name).join(', '),
          c.smsConsentAt ? 'Sí' : 'No', c.emailConsentAt ? 'Sí' : 'No',
          c.unsubscribedAt ? 'Sí' : 'No', c.source, c.createdAt.toISOString().slice(0, 10),
        ]),
      )
      .join('');
    // BOM para que Excel abra bien los acentos.
    res
      .type('text/csv; charset=utf-8')
      .attachment(`clientes-${shopDate()}.csv`)
      .send(`\uFEFF${head}${body}`);
  }

  /** Importación desde Excel: primero con dryRun para ver el informe. */
  @Can('clients.import')
  @Post('import')
  async import(
    @Body() dto: ImportDto,
    @CurrentUser() me: AuthUser,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ) {
    const result = await this.importer.run(dto.rows, dto.dryRun ?? false, me, dto.includeNotes ?? false);
    // El informe lleva frases por fila («Falta el nombre»): van en el idioma de la app.
    const lang = langOf(acceptLanguage);
    return {
      ...result,
      rows: result.rows.map((r) => ({
        ...r,
        errors: r.errors.map((e) => localize(e, lang)),
        ...(r.duplicateOf ? { duplicateOf: localize(r.duplicateOf, lang) } : {}),
      })),
    };
  }

  /** Textos que se muestran junto a las casillas de consentimiento (se guardan con él). */
  @Can('clients.read')
  @Get('consent-texts')
  consentTexts(@Headers('accept-language') acceptLanguage: string | undefined) {
    return this.clients.consentTexts(langOf(acceptLanguage));
  }

  @Can('clients.read')
  @Get(':id')
  async get(@Param('id') id: string, @CurrentUser() me: AuthUser) {
    return toClientJson(await this.clients.findVisible(id, me));
  }

  @Can('clients.read')
  @Get(':id/timeline')
  timeline(@Param('id') id: string, @CurrentUser() me: AuthUser) {
    return this.clients.timeline(id, me);
  }

  @Can('clients.write')
  @Post()
  create(
    @Body() dto: CreateClientDto,
    @CurrentUser() me: AuthUser,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ) {
    return this.clients.create(dto, me, langOf(acceptLanguage));
  }

  @Can('clients.write')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateClientDto,
    @CurrentUser() me: AuthUser,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ) {
    return this.clients.update(id, dto, me, langOf(acceptLanguage));
  }

  @Can('clients.read')
  @Post(':id/notes')
  note(@Param('id') id: string, @Body() dto: NoteDto, @CurrentUser() me: AuthUser) {
    return this.clients.addNote(id, dto.body, me);
  }

  /** Familiares que este usuario puede ver (y cuántos más hay que no). */
  @Can('clients.read')
  @Get(':id/family')
  family(@Param('id') id: string, @CurrentUser() me: AuthUser) {
    return this.clients.family(id, me);
  }

  @Can('clients.write')
  @Post(':id/family')
  linkFamily(@Param('id') id: string, @Body() dto: FamilyDto, @CurrentUser() me: AuthUser) {
    return this.clients.linkFamily(id, dto.memberId, me);
  }

  @Can('clients.write')
  @Delete(':id/family')
  unlinkFamily(@Param('id') id: string, @CurrentUser() me: AuthUser) {
    return this.clients.unlinkFamily(id, me);
  }

  @Can('clients.merge')
  @Post(':id/merge')
  merge(@Param('id') id: string, @Body() dto: MergeDto, @CurrentUser() me: AuthUser) {
    return this.clients.merge(id, dto.sourceId, me);
  }

  @Can('clients.delete')
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string, @CurrentUser() me: AuthUser) {
    return this.clients.remove(id, me);
  }
}
