import { SOCKET_PATH } from '@chesspecker/api-definitions';

import { JwtEndpoints } from '../../auth/definition/jwt-endpoints.enum';
import { jwtCookiePath } from '../../auth/util/jwt-cookie-path.util';

export const socketPath = (prefix: string): string => {
	const accessCookiePath = jwtCookiePath(prefix, JwtEndpoints.access);

	return `${accessCookiePath.replace(/\/$/u, '')}${SOCKET_PATH}`;
};
