import { Controller, Get, MessageEvent, Sse } from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";
import { LeaderboardStreamService } from "./leaderboard-stream.service";

@ApiTags("leaderboard")
@Controller("leaderboard")
export class LeaderboardStreamController {
  constructor(private readonly streamService: LeaderboardStreamService) {}

  @Get("global/stream")
  @Sse()
  @ApiOperation({ summary: "SSE stream of leaderboard updates (real-time)" })
  stream(): Observable<MessageEvent> {
    return this.streamService.getUpdates().pipe(
      map(
        (event) =>
          ({
            data: event,
            type: "leaderboard-update",
          }) as MessageEvent,
      ),
    );
  }
}
