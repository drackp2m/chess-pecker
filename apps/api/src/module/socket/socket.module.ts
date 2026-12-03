import { Module } from '@nestjs/common';

import { ConfigurationModule } from '../../shared/module/config/configuration.module';
import { AuthModule } from '../auth/auth.module';

import { SocketGateway } from './socket.gateway';
import { AuthenticateSocketUseCase } from './use-case/authenticate-socket.use-case';

@Module({
	imports: [AuthModule, ConfigurationModule],
	providers: [SocketGateway, AuthenticateSocketUseCase],
	exports: [SocketGateway],
})
export class SocketModule {}
