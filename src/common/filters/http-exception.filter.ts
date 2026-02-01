import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Response } from "express";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const body = isHttp
      ? exception.getResponse()
      : this.normalizeUnknown(exception);

    if (status >= 500) {
      this.logger.error(exception);
    }

    const payload =
      typeof body === "object" && body !== null
        ? body
        : { statusCode: status, message: String(body) };
    if (status === 500 && process.env.NODE_ENV === "production") {
      (payload as Record<string, unknown>).message = "Internal server error";
    }
    response.status(status).json(payload);
  }

  private normalizeUnknown(exception: unknown): {
    statusCode: number;
    message: string;
  } {
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message:
        exception instanceof Error
          ? exception.message
          : "Internal server error",
    };
  }
}
