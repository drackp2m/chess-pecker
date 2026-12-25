import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Server, ServerOptions } from 'socket.io';

import { ApiConfig } from '../../shared/module/config/definition/api-config.type';
import { BootstrapHelper } from '../../shared/util/bootstrap.helper';

import { socketPath } from './util/socket-path.util';

const PING_INTERVAL_MS = 5_000;
const PING_TIMEOUT_MS = 5_000;

export class SocketIoAdapter extends IoAdapter {
	constructor(
		app: INestApplicationContext,
		private readonly apiConfig: ApiConfig,
	) {
		super(app);
	}

	override createIOServer(port: number | undefined, options?: ServerOptions): Server {
		const serverOptions: Partial<ServerOptions> = {
			...options,
			path: socketPath(this.apiConfig.prefix),
			serveClient: false,
			pingInterval: PING_INTERVAL_MS,
			pingTimeout: PING_TIMEOUT_MS,
			cors: { origin: BootstrapHelper.corsOrigin(this.apiConfig), credentials: true },
			allowRequest: (request, callback) => {
				callback(null, BootstrapHelper.isAllowedOrigin(this.apiConfig, request.headers.origin));
			},
		};

		return super.createIOServer(port, serverOptions as ServerOptions);
	}
}
