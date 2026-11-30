import { ConflictException } from './conflict.exception';

describe('ConflictException', () => {
	let subject: ConflictException;

	beforeEach(() => {
		subject = new ConflictException();
	});

	it('should be defined', () => {
		expect(subject).toBeDefined();
	});

	describe('name', () => {
		it('should have `ConflictException`', () => {
			expect(subject.name).toStrictEqual('ConflictException');
		});
	});

	describe('message', () => {
		it('should return `Conflict`', () => {
			expect(subject.message).toStrictEqual('Conflict');
		});
	});

	describe('getStatus', () => {
		it('should return `409`', () => {
			expect(subject.getStatus()).toStrictEqual(409);
		});
	});

	describe('getResponse', () => {
		it('should return `Conflict` by default', () => {
			expect(subject.getResponse()).toStrictEqual('Conflict');
		});

		it('should return string with specified details', () => {
			subject = new ConflictException('already taken');

			expect(subject.getResponse()).toStrictEqual('already taken');
		});

		it('should return object with specified origin / details', () => {
			subject = new ConflictException('already taken', 'game');

			expect(subject.getResponse()).toStrictEqual({ game: 'already taken' });
		});
	});

	describe('stack', () => {
		it('should contain file and line of throw in stack property', () => {
			try {
				throw new ConflictException();
			} catch (error) {
				expect(error).toBeInstanceOf(ConflictException);
				expect((error as ConflictException).stack).toContain('conflict.exception.spec.ts:53');
			}
		});
	});
});
