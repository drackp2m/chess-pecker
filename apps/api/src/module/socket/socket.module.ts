import { Module } from '@nestjs/common';

import { ConfigurationModule } from '../../shared/module/config/configuration.module';
import { AuthModule } from '../auth/auth.module';
import { UserModule } from '../user/user.module';

import { SocketGateway } from './socket.gateway';
import { AuthenticateSocketUseCase } from './use-case/authenticate-socket.use-case';

@Module({
	imports: [AuthModule, ConfigurationModule, UserModule],
	providers: [SocketGateway, AuthenticateSocketUseCase],
	exports: [SocketGateway],
})
export class SocketModule {}
