import { createHmac } from 'node:crypto';

import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { UnauthorizedException } from '../../../shared/exception/unauthorized-exception.exception';
import { ConfigurationService } from '../../../shared/module/config/configuration.service';
import { JsonWebToken } from '../../auth/definition/json-web-token.interface';
import { JwtCookie } from '../../auth/definition/jwt-cookie.enum';
import { CheckJwtTokenUseCase } from '../../auth/use-case/check-jwt-token.use-case';
import { User } from '../../user/user.entity';
import { UserRepository } from '../../user/user.repository';

import { AuthenticateSocketUseCase } from './authenticate-socket.use-case';

const COOKIE_SECRET = 'cookie-secret';

function signed(value: string, secret: string): string {
	const signature = createHmac('sha256', secret).update(value).digest('base64').replaceAll('=', '');

	return `s:${value}.${signature}`;
}

function accessCookie(value: string): string {
	return `other=1; ${JwtCookie.access}=${encodeURIComponent(value)}`;
}

describe('AuthenticateSocketUseCase', () => {
	let useCase: AuthenticateSocketUseCase;

	const checkJwtToken = mock<CheckJwtTokenUseCase>();
	const userRepository = mock<UserRepository>();
	const configurationService = mock<ConfigurationService>({
		api: { cookieSecret: COOKIE_SECRET },
	});
	const jwt: JsonWebToken = {
		sub: 'user-uuid',
		jti: 'chesspecker',
		iss: 'chesspecker',
		aud: 'chesspecker-access-token',
		iat: 1_700_000_000,
		nbf: 1_700_000_000,
		exp: 1_700_086_400,
	};

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				AuthenticateSocketUseCase,
				{ provide: CheckJwtTokenUseCase, useValue: checkJwtToken },
				{ provide: ConfigurationService, useValue: configurationService },
				{ provide: UserRepository, useValue: userRepository },
			],
		}).compile();

		useCase = module.get(AuthenticateSocketUseCase);
	});

	beforeEach(() => {
		mockReset(checkJwtToken);
		mockReset(userRepository);
		checkJwtToken.execute.mockReturnValue(jwt);
		userRepository.getOne.mockResolvedValue(mock<User>());
	});

	it('refuses a handshake without cookies', async () => {
		await expect(useCase.execute(undefined)).rejects.toThrow(UnauthorizedException);
		expect(checkJwtToken.execute).not.toHaveBeenCalled();
	});

	it('refuses a handshake without the access cookie', async () => {
		await expect(useCase.execute('other=1')).rejects.toThrow(UnauthorizedException);
		expect(checkJwtToken.execute).not.toHaveBeenCalled();
	});

	it('refuses an access cookie signed with another secret', async () => {
		await expect(useCase.execute(accessCookie(signed('token', 'another-secret')))).rejects.toThrow(
			UnauthorizedException,
		);
		expect(checkJwtToken.execute).not.toHaveBeenCalled();
	});

	it('refuses an access cookie that was never signed', async () => {
		await expect(useCase.execute(accessCookie('token'))).rejects.toThrow(UnauthorizedException);
		expect(checkJwtToken.execute).not.toHaveBeenCalled();
	});

	it('refuses a token the JWT check rejects', async () => {
		checkJwtToken.execute.mockImplementation(() => {
			throw new Error('jwt expired');
		});

		await expect(useCase.execute(accessCookie(signed('token', COOKIE_SECRET)))).rejects.toThrow(
			UnauthorizedException,
		);
		expect(userRepository.getOne).not.toHaveBeenCalled();
	});

	it('refuses a token whose owner no longer exists', async () => {
		userRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'user'));

		await expect(useCase.execute(accessCookie(signed('token', COOKIE_SECRET)))).rejects.toThrow(
			UnauthorizedException,
		);
	});

	it('checks the unsigned value as an access token', async () => {
		await useCase.execute(accessCookie(signed('token', COOKIE_SECRET)));

		expect(checkJwtToken.execute).toHaveBeenCalledWith('token', 'access');
	});

	it('looks up the owner of the token', async () => {
		await useCase.execute(accessCookie(signed('token', COOKIE_SECRET)));

		expect(userRepository.getOne).toHaveBeenCalledWith({ uuid: 'user-uuid' });
	});

	it('answers with the owner and when the token expires, in milliseconds', async () => {
		const data = await useCase.execute(accessCookie(signed('token', COOKIE_SECRET)));

		expect(data).toEqual({ userUuid: 'user-uuid', expiresAt: 1_700_086_400_000 });
	});
});
