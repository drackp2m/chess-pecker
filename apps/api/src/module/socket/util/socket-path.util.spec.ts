import { socketPath } from './socket-path.util';

describe('socketPath', () => {
	it('hangs off the root when there is no prefix', () => {
		expect(socketPath('/')).toBe('/socket.io');
	});

	it('hangs off the prefix, where the access cookie travels', () => {
		expect(socketPath('/api')).toBe('/api/socket.io');
	});

	it('normalises the slashes of the prefix', () => {
		expect(socketPath('api/v1/')).toBe('/api/v1/socket.io');
	});
});
