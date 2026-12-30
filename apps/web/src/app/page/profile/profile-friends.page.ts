import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import type { FriendUser } from '@chesspecker/api-definitions';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import type { ReturningPage } from '@app/definition/returning-page.interface';
import { ButtonDirective } from '@app/directive/button.directive';
import { InputDirective } from '@app/directive/input.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { ApiSocketService } from '@app/service/api-socket.service';
import { PageLoadStore } from '@app/store/page-load.store';
import { ProfileStore } from '@app/store/profile.store';

@Component({
	templateUrl: './profile-friends.page.html',
	imports: [
		SkeletonComponent,
		NoticeComponent,
		PanelComponent,
		AvatarComponent,
		ReactiveFormsModule,
		InputDirective,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('profile')],
})
export class ProfileFriendsPage implements OnInit, ReturningPage {
	protected readonly I18n = I18n;

	readonly store = inject(ProfileStore);

	private readonly pageLoad = inject(PageLoadStore);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly destroyRef = inject(DestroyRef);

	readonly form = new FormGroup({
		username: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
	});

	ngOnInit(): void {
		this.store.clearFeedback();
		this.store.clearSearch();
		void this.pageLoad.track(this.store.load());
		this.destroyRef.onDestroy(
			this.apiSocket.on('notification:new', ({ type }) => {
				if ('friend-request' === type || 'friend-request-accepted' === type) {
					void this.store.refresh();
				}
			}),
		);
	}

	onReturn(): void {
		this.store.clearFeedback();
		void this.pageLoad.track(this.store.refresh());
	}

	profileOf(username: string): readonly string[] {
		return ['/profile/users', username];
	}

	submit(): void {
		void this.search();
	}

	sendRequest(username: string): void {
		void this.sendAndReset(username);
	}

	accept(uuid: string): void {
		void this.store.accept(uuid);
	}

	decline(uuid: string): void {
		void this.store.decline(uuid);
	}

	remove(uuid: string): void {
		void this.store.remove(uuid);
	}

	unfriend(friend: FriendUser): void {
		void this.store.unfriend(friend);
	}

	block(username: string): void {
		void this.store.block(username);
	}

	unblock(uuid: string): void {
		void this.store.unblock(uuid);
	}

	private async search(): Promise<void> {
		if (this.form.invalid) {
			this.form.markAllAsTouched();

			return;
		}

		await this.store.search(this.form.getRawValue().username);
	}

	private async sendAndReset(username: string): Promise<void> {
		if (await this.store.sendRequest(username)) {
			this.form.reset();
		}
	}
}
