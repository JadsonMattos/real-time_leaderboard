import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import { ReportsService } from "./reports.service";
import { TopPlayersQueryDto } from "./dto/top-players-query.dto";

@ApiTags("reports")
@Controller("reports")
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get("top-players")
  @ApiOperation({ summary: "Top players for a period (daily/weekly buckets)" })
  async topPlayers(@Query() query: TopPlayersQueryDto) {
    return this.reportsService.getTopPlayers({
      gameId: query.gameId,
      period: query.period,
      date: query.date,
      yearWeek: query.yearWeek,
      limit: query.limit,
    });
  }
}
