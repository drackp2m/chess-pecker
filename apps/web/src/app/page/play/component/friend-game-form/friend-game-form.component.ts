import { Component, OnInit, computed, inject, model } from '@angular/core';
import { PieceColor } from '@chesspecker/chess';

import { SegmentedControlComponent } from '@app/component/segmented-control/segmented-control.component';
import { SegmentDirective } from '@app/directive/segment/segment.directive';
import { SelectDirective } from '@app/directive/select/select.directive';
import { I18n } from '@app/i18n';
import { FriendChoice } from '@app/page/play/store/friend-choice';
import { TIME_BASES, baseOf, changeBase, withBonusOf } from '@app/page/play/store/time-choice';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { FriendStore } from '@app/store/friend.store';
import { TimeControlText } from '@app/util/time-control-text';

interface SideOption {
	readonly color: PieceColor | null;
	readonly label: string;
}

@Component({
	selector: 'app-friend-game-form',
	templateUrl: './friend-game-form.component.html',
	imports: [SegmentedControlComponent, SegmentDirective, SelectDirective, I18nPipe],
})
export class FriendGameFormComponent implements OnInit {
	protected readonly I18n = I18n;

	readonly choice = model.required<FriendChoice>();

	readonly sides: readonly SideOption[] = [
		{ color: null, label: I18n.match.SIDE_RANDOM },
		{ color: 'white', label: I18n.match.WHITE },
		{ color: 'black', label: I18n.match.BLACK },
	];

	readonly times = TIME_BASES.map((value) => ({ value, text: TimeControlText.time(value) }));

	private readonly friendStore = inject(FriendStore);

	readonly friends = this.friendStore.friends;
	readonly isLoading = computed(() => !this.friendStore.isLoaded());
	readonly hasFailed = computed(() => this.isLoading() && this.friendStore.hasFailed());
	readonly isEmpty = computed(() => !this.isLoading() && 0 === this.friends().length);
	readonly placeholder = computed(() =>
		this.isLoading() ? I18n.common.LOADING : I18n.common.SELECT_PLACEHOLDER,
	);

	readonly base = computed(() => baseOf(this.choice().timeControl));
	readonly bonuses = computed(() =>
		withBonusOf(this.base()).map((value) => ({ value, text: TimeControlText.bonus(value) })),
	);

	ngOnInit(): void {
		void this.friendStore.refresh();
	}

	selectFriend(event: Event): void {
		const uuid = valueOf(event);

		this.patch({ friend: this.friends().find((friend) => friend.uuid === uuid) });
	}

	selectSide(color: PieceColor | null): void {
		this.patch({ color });
	}

	selectTime(event: Event): void {
		this.patch({ timeControl: changeBase(this.choice().timeControl, valueOf(event)) });
	}

	selectBonus(event: Event): void {
		this.patch({ timeControl: valueOf(event) });
	}

	private patch(change: Partial<FriendChoice>): void {
		this.choice.update((choice) => ({ ...choice, ...change }));
	}
}

function valueOf(event: Event): string {
	return (event.target as HTMLSelectElement).value;
}
