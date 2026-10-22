import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { integrationStates, type IntegrationState } from './integration-status';

export class IntegrationObservationDto {
  @ApiProperty() code!: string;
  @ApiProperty({ enum: integrationStates }) state!: IntegrationState;
  @ApiProperty({ format: 'date-time' }) observedAt!: string;
}
export class IntegrationProviderStatusDto {
  @ApiProperty({
    enum: [
      'FREE_DICTIONARY',
      'OXFORD',
      'CAMBRIDGE',
      'WIKIMEDIA',
      'GOOGLE_TTS',
      'R2',
    ],
  })
  providerId!: string;
  @ApiProperty() enabled!: boolean;
  @ApiProperty() configured!: boolean;
  @ApiProperty({ type: Boolean, nullable: true }) usable!: boolean | null;
  @ApiProperty({ enum: integrationStates }) state!: IntegrationState;
  @ApiProperty() code!: string;
  @ApiProperty() message!: string;
  @ApiProperty() action!: string;
  @ApiPropertyOptional() lookupAllowed?: boolean;
  @ApiPropertyOptional() applyAllowed?: boolean;
  @ApiPropertyOptional({ type: IntegrationObservationDto, nullable: true })
  observation?: IntegrationObservationDto | null;
}
export class IntegrationStatusDto {
  @ApiProperty({ format: 'date-time' }) checkedAt!: string;
  @ApiProperty({ enum: ['CONFIGURATION_AND_RECENT_DICTIONARY_REQUESTS'] })
  checkKind!: 'CONFIGURATION_AND_RECENT_DICTIONARY_REQUESTS';
  @ApiProperty() networkProbePerformed!: boolean;
  @ApiProperty() observationTtlSeconds!: number;
  @ApiProperty({ type: [IntegrationProviderStatusDto] })
  providers!: IntegrationProviderStatusDto[];
}
