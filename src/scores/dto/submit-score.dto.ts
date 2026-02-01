import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsString,
  IsNumber,
  Min,
  Max,
  Matches,
  IsOptional,
} from "class-validator";

const GAME_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,62}[a-zA-Z0-9]$/;

export class SubmitScoreDto {
  @ApiProperty({
    example: "space-invaders",
    description: "Game identifier (alphanumeric + hyphen)",
  })
  @IsString()
  @Matches(GAME_ID_PATTERN, {
    message:
      "gameId must be 1-64 chars, alphanumeric or hyphen, no leading/trailing hyphen",
  })
  gameId: string;

  @ApiProperty({ example: 15000, minimum: 0 })
  @IsNumber()
  @Min(0)
  @Max(999999, { message: "Score must not exceed 999999" })
  score: number;

  @ApiPropertyOptional({
    description:
      "Idempotency key to avoid duplicate submissions (e.g. client-generated UUID)",
  })
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
