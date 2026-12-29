import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const YMD = /^\d{4}-\d{2}-\d{2}$/;
/** Dígitos y los signos con que se suele escribir un teléfono; nada de letras. */
const PHONE = /^[\d\s()+.-]*$/;

/** Lo que el cliente escribe en el iPad. Sin graduación, diagnóstico ni seguro (cláusula 10.4). */
export class KioskRegistrationDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) firstName: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) lastName: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) @Matches(PHONE, { message: 'Teléfono no válido' }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail({}, { message: 'Correo no válido' }) @MaxLength(200) email?: string;
  @ApiPropertyOptional({ example: '1985-04-12' })
  @IsOptional() @Matches(YMD, { message: 'Fecha con formato aaaa-mm-dd' })
  birthDate?: string;
  /** Cómo nos conoció. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) source?: string;
  /** Casillas marcadas. Sin marcar no retira un consentimiento anterior. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() smsConsent?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() smsPromoConsent?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() emailConsent?: boolean;
  /**
   * Texto legal que la pantalla mostraba junto a cada casilla marcada. La API
   * solo lo compara con el vigente (409 si no coincide); guarda siempre el suyo.
   */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) smsConsentText?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) smsPromoConsentText?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) emailConsentText?: string;
}

export class ApplyRegistrationDto {
  /** Aplicar aunque el teléfono o el correo ya sea de otro cliente («Aplicar de todos modos»). */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() force?: boolean;
}
