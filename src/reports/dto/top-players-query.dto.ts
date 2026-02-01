import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsOptional,
  IsString,
  IsIn,
  IsInt,
  Min,
  Max,
  Matches,
} from "class-validator";
import { Type } from "class-transformer";

const GAME_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,62}[a-zA-Z0-9]$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_WEEK_PATTERN = /^\d{4}-W\d{2}$/;

export class TopPlayersQueryDto {
  @ApiPropertyOptional({ description: "Filter by game (omit for global)" })
  @IsOptional()
  @IsString()
  @Matches(GAME_ID_PATTERN, {
    message: "gameId must be 1-64 chars, alphanumeric or hyphen",
  })
  gameId?: string;

  @ApiPropertyOptional({ enum: ["daily", "weekly"], default: "daily" })
  @IsOptional()
  @IsIn(["daily", "weekly"])
  period?: "daily" | "weekly" = "daily";

  @ApiPropertyOptional({
    description: "Date for daily bucket (YYYY-MM-DD)",
    example: "2026-02-01",
  })
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN)
  date?: string;

  @ApiPropertyOptional({
    description: "Year-week for weekly bucket (YYYY-Www)",
    example: "2026-W05",
  })
  @IsOptional()
  @IsString()
  @Matches(YEAR_WEEK_PATTERN)
  yearWeek?: string;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}
