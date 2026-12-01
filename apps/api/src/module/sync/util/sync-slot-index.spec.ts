import { SyncSlot, SyncSlotIndex } from './sync-slot-index';

describe('SyncSlotIndex', () => {
	describe('claim', () => {
		it('refuses a slot already taken', () => {
			const slots = new SyncSlotIndex([SyncSlot.cycle(1)]);

			expect(slots.claim(SyncSlot.cycle(1))).toBe(false);
		});

		it('takes none of the slots when one of them is already taken', () => {
			const slots = new SyncSlotIndex([SyncSlot.round(1)]);

			expect(slots.claim(SyncSlot.cycle(1), SyncSlot.round(1))).toBe(false);
			expect(slots.claim(SyncSlot.cycle(1))).toBe(true);
		});

		it('takes a free slot, which is no longer free afterwards', () => {
			const slots = new SyncSlotIndex();

			expect(slots.claim(SyncSlot.round(2))).toBe(true);
			expect(slots.claim(SyncSlot.round(2))).toBe(false);
		});

		it('tells apart the same position in two different cycles', () => {
			const slots = new SyncSlotIndex([SyncSlot.cycleAttempt('cycle-1', 0)]);

			expect(slots.claim(SyncSlot.cycleAttempt('cycle-2', 0))).toBe(true);
		});

		it('tells apart the same position in two different rounds', () => {
			const slots = new SyncSlotIndex([SyncSlot.roundAttempt('round-1', 0)]);

			expect(slots.claim(SyncSlot.roundAttempt('round-2', 0))).toBe(true);
		});
	});

	describe('running cycles', () => {
		it('has none when nothing runs', () => {
			expect(new SyncSlotIndex().hasRunningCycle()).toBe(false);
		});

		it('has one while a cycle that started has not stopped', () => {
			const slots = new SyncSlotIndex([], ['cycle-1']);

			slots.startCycle('cycle-2');
			slots.stopCycle('cycle-1');

			expect(slots.hasRunningCycle()).toBe(true);
		});

		it('has none once every running cycle stopped', () => {
			const slots = new SyncSlotIndex([], ['cycle-1']);

			slots.stopCycle('cycle-1');

			expect(slots.hasRunningCycle()).toBe(false);
		});
	});
});
