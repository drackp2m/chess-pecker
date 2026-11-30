import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { Request, Response } from 'express';

import { BaseException } from '../exception/base.exception';
import { ConflictException } from '../exception/conflict.exception';

@Catch(HttpException, BaseException, UniqueConstraintViolationException)
export class HttpExceptionFilter implements ExceptionFilter {
	catch(caught: HttpException | UniqueConstraintViolationException, host: ArgumentsHost) {
		const ctx = host.switchToHttp();
		const response = ctx.getResponse<Response>();
		const request = ctx.getRequest<Request>();
		const exception =
			caught instanceof UniqueConstraintViolationException ? new ConflictException() : caught;
		const status = exception.getStatus();
		const exceptionResponse = exception.getResponse();

		if (exception instanceof BaseException) {
			response.status(status).json({
				message: exception.getResponse(),
				error: exception.stack?.substring(
					exception.stack.indexOf(': ') + 2,
					exception.stack.indexOf('\n'),
				),
				statusCode: exception.getStatus(),
				ip: request.ip,
			});
		} else if (exceptionResponse instanceof Object) {
			response.status(status).json({ ...exceptionResponse, ip: request.ip });
		} else {
			response.status(status).json({
				message: exceptionResponse,
				statusCode: status,
				ip: request.ip,
			});
		}
	}
}
