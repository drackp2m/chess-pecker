import { Inject, Injectable } from '@nestjs/common';
import { parseCookie } from 'cookie';
import { signedCookie } from 'cookie-parser';

import { UnauthorizedException } from '../../../shared/exception/unauthorized-exception.exception';
import { ConfigurationService } from '../../../shared/module/config/configuration.service';
import { JwtCookie } from '../../auth/definition/jwt-cookie.enum';
import { CheckJwtTokenUseCase } from '../../auth/use-case/check-jwt-token.use-case';
import { SocketData } from '../definition/socket-data.interface';

@Injectable()
export class AuthenticateSocketUseCase {
	constructor(
		@Inject(CheckJwtTokenUseCase)
		private readonly checkJwtToken: CheckJwtTokenUseCase,
		@Inject(ConfigurationService)
		private readonly configurationService: ConfigurationService,
	) {}

	execute(cookieHeader: string | undefined): SocketData {
		const accessToken = this.readAccessToken(cookieHeader);

		if (null === accessToken) {
			throw new UnauthorizedException('missing access token', 'socket');
		}

		try {
			const jwt = this.checkJwtToken.execute(accessToken, 'access');

			return { userUuid: jwt.sub, expiresAt: jwt.exp * 1000 };
		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : 'unknown error';

			throw new UnauthorizedException(errorMessage, 'socket');
		}
	}

	private readAccessToken(cookieHeader: string | undefined): string | null {
		if (undefined === cookieHeader) {
			return null;
		}

		const signedValue = parseCookie(cookieHeader)[JwtCookie.access];

		if (undefined === signedValue) {
			return null;
		}

		const value = signedCookie(signedValue, this.configurationService.api.cookieSecret);

		return false === value || value === signedValue ? null : value;
	}
}
