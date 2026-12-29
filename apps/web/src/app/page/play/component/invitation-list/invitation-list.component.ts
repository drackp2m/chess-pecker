import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import type { GameInvitation } from '@chesspecker/api-definitions';
import { ChessFen, PieceColor } from '@chesspecker/chess';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { I18n } from '@app/i18n';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { InvitationAnswerService } from '@app/page/play/service/invitation-answer.service';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { GameInvitationStore } from '@app/store/game-invitation.store';

const USUAL_START = ChessFen.serialize(ChessFen.initial());

@Component({
	selector: 'app-invitation-list',
	templateUrl: './invitation-list.component.html',
	styleUrl: './invitation-list.component.scss',
	imports: [
		AvatarComponent,
		PanelComponent,
		ButtonDirective,
		NgTemplateOutlet,
		TimeControlComponent,
		I18nPipe,
	],
})
export class InvitationListComponent implements OnInit {
	protected readonly I18n = I18n;

	readonly store = inject(GameInvitationStore);
	readonly answers = inject(InvitationAnswerService);

	ngOnInit(): void {
		void this.store.refresh();
	}

	sideOf(invitation: GameInvitation, isReceived: boolean): TranslationRef {
		const { inviterColor } = invitation;
		const side = isReceived ? oppositeOf(inviterColor) : inviterColor;

		return { key: I18n.match.INVITATION_SIDE, params: { side: side ?? 'random' } };
	}

	hasOwnStart(invitation: GameInvitation): boolean {
		return USUAL_START !== invitation.startFen;
	}
}

function oppositeOf(color: PieceColor | null): PieceColor | null {
	if (null === color) {
		return null;
	}

	return 'white' === color ? 'black' : 'white';
}
