import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ContactPref } from '../generated/prisma/client.js';

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export class CreateClientDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) firstName: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) lastName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail({}, { message: 'Correo no válido' }) @MaxLength(200) email?: string;
  @ApiPropertyOptional({ example: '1985-04-12' })
  @IsOptional() @Matches(YMD, { message: 'Fecha con formato aaaa-mm-dd' })
  birthDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) address?: string;
  @ApiPropertyOptional({ enum: ContactPref }) @IsOptional() @IsEnum(ContactPref) contactPref?: ContactPref;
  /** true: el cliente acepta SMS ahora (se guarda la fecha). false: lo retira. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() smsConsent?: boolean;
  /** Promociones por SMS: consentimiento aparte del de avisos de la óptica. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() smsPromoConsent?: boolean;
  /** Idioma de los mensajes al cliente. */
  @ApiPropertyOptional({ enum: ['es', 'en'] }) @IsOptional() @IsIn(['es', 'en']) lang?: 'es' | 'en';
  @ApiPropertyOptional() @IsOptional() @IsBoolean() emailConsent?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() unsubscribed?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() sellerId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) source?: string;
  @ApiPropertyOptional({ type: [String], description: 'Nombres de etiqueta' })
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(40, { each: true }) tags?: string[];
  @ApiPropertyOptional() @IsOptional() @IsObject() extra?: Record<string, unknown>;
  /** Fecha de un examen anterior al sistema (cliente que ya venía). null la borra. */
  @ApiPropertyOptional() @IsOptional() @Matches(YMD) priorExamAt?: string | null;
  /** Crear aunque haya posibles duplicados. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() force?: boolean;
}

export class UpdateClientDto extends PartialType(CreateClientDto) {}

export class ListClientsQuery {
  @ApiPropertyOptional({ description: 'Nombre, teléfono, correo o etiqueta' })
  @IsOptional() @IsString() q?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() tag?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() sellerId?: string;
  @ApiPropertyOptional({ enum: ['overdue', 'due_soon'] })
  @IsOptional() @IsString() exam?: 'overdue' | 'due_soon';
  /** `1`: solo las fichas con un aviso del autorregistro abierto. */
  @ApiPropertyOptional() @IsOptional() @IsString() review?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset?: number;
}

export class DuplicatesQuery {
  @ApiPropertyOptional() @IsOptional() @IsString() firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() birthDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() excludeId?: string;
}

export class MergeDto {
  /** Ficha que desaparece: su historial pasa a la ficha de la URL. */
  @ApiProperty() @IsString() sourceId: string;
}

export class FamilyDto {
  /** Cliente que se vincula a la familia de la ficha de la URL. */
  @ApiProperty() @IsString() memberId: string;
}

export class NoteDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(2000) body: string;
}

export class ImportDto {
  /** Filas ya leídas del Excel/CSV: [{ firstName, lastName, phone, … }] */
  @ApiProperty() @IsArray() rows: Record<string, unknown>[];
  /** true: solo valida y devuelve el informe, sin guardar. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() dryRun?: boolean;
  /**
   * Importar también la columna «Notas». Por defecto no: en los Excel antiguos
   * suele llevar graduaciones o diagnósticos, que no se guardan (cláusula 10.4).
   */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() includeNotes?: boolean;
}
