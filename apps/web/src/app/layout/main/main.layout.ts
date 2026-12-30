import { Component } from '@angular/core';

import { ModalOutletComponent } from '@app/component/modal-outlet/modal-outlet.component';
import { NotificationOutletComponent } from '@app/component/notification-outlet/notification-outlet.component';
import { PieceMaterialComponent } from '@app/component/piece-material/piece-material.component';
import { HeaderComponent } from '@app/layout/main/component/header.component';
import { LoadBarComponent } from '@app/layout/main/component/load-bar.component';
import { NavbarComponent } from '@app/layout/main/component/navbar.component';
import { SectionDeckComponent } from '@app/layout/main/component/section-deck.component';

@Component({
	templateUrl: './main.layout.html',
	styleUrl: './main.layout.scss',
	imports: [
		PieceMaterialComponent,
		HeaderComponent,
		LoadBarComponent,
		SectionDeckComponent,
		NavbarComponent,
		ModalOutletComponent,
		NotificationOutletComponent,
	],
})
export class MainLayout {}
