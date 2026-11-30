import { UpgradeRequiredException } from './upgrade-required.exception';

describe('UpgradeRequiredException', () => {
	let subject: UpgradeRequiredException;

	beforeEach(() => {
		subject = new UpgradeRequiredException();
	});

	it('should be defined', () => {
		expect(subject).toBeDefined();
	});

	describe('name', () => {
		it('should have `UpgradeRequiredException`', () => {
			expect(subject.name).toStrictEqual('UpgradeRequiredException');
		});
	});

	describe('message', () => {
		it('should return `Upgrade required`', () => {
			expect(subject.message).toStrictEqual('Upgrade required');
		});
	});

	describe('getStatus', () => {
		it('should return `426`', () => {
			expect(subject.getStatus()).toStrictEqual(426);
		});
	});

	describe('getResponse', () => {
		it('should return `Upgrade required` by default', () => {
			expect(subject.getResponse()).toStrictEqual('Upgrade required');
		});

		it('should return string with specified details', () => {
			subject = new UpgradeRequiredException('is outdated');

			expect(subject.getResponse()).toStrictEqual('is outdated');
		});

		it('should return object with specified origin / details', () => {
			subject = new UpgradeRequiredException('is outdated', 'game');

			expect(subject.getResponse()).toStrictEqual({ game: 'is outdated' });
		});
	});

	describe('stack', () => {
		it('should contain file and line of throw in stack property', () => {
			try {
				throw new UpgradeRequiredException();
			} catch (error) {
				expect(error).toBeInstanceOf(UpgradeRequiredException);
				expect((error as UpgradeRequiredException).stack).toContain(
					'upgrade-required.exception.spec.ts:53',
				);
			}
		});
	});
});
