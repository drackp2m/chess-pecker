import { NgTemplateOutlet } from '@angular/common';
import {
	Component,
	ElementRef,
	afterRenderEffect,
	computed,
	contentChild,
	inject,
	input,
	viewChild,
} from '@angular/core';

import {
	DEFAULT_STAGE_RESERVE,
	stageBoardSize,
	stageLayout,
} from '@app/component/board-stage/board-stage-layout';
import { StagePanel } from '@app/component/board-stage/stage-panel';
import { ButtonDirective } from '@app/directive/button.directive';
import { StageDismissDirective } from '@app/directive/stage-dismiss.directive';
import { StageExtraDirective } from '@app/directive/stage-extra.directive';
import { I18n } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { elementOffsetHeight, elementOffsetWidth } from '@app/util/element-size';

@Component({
	selector: 'app-board-stage',
	templateUrl: './board-stage.component.html',
	styleUrl: './board-stage.component.scss',
	imports: [NgTemplateOutlet, ButtonDirective, StageDismissDirective, I18nPipe],
	providers: [StagePanel],
	host: {
		'[class.split]': 'layout().isSplit',
		'[class.docked]': 'layout().isDocked',
		'[class.open]': 'isSheetOpen()',
		'[class.asking]': 'isAsking()',
		'[style.--board-size]': 'boardSize()',
		'[style.--stage-fit]': 'stageFit()',
		'(keydown.escape)': 'panel.close()',
	},
})
export class BoardStageComponent {
	protected readonly I18n = I18n;

	readonly reserve = input(DEFAULT_STAGE_RESERVE);
	readonly isAsking = input(false);

	readonly panel = inject(StagePanel);

	protected readonly extra = contentChild(StageExtraDirective);

	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly field = viewChild<ElementRef<HTMLElement>>('field');
	private readonly above = viewChild<ElementRef<HTMLElement>>('above');
	private readonly below = viewChild<ElementRef<HTMLElement>>('below');
	private readonly closeButton = viewChild<string, ElementRef<HTMLElement>>('closeButton', {
		read: ElementRef,
	});

	private readonly hostWidth = elementOffsetWidth(() => this.host);
	private readonly hostHeight = elementOffsetHeight(() => this.host);
	private readonly fieldWidth = elementOffsetWidth(() => this.field());
	private readonly fieldHeight = elementOffsetHeight(() => this.field());
	private readonly aboveHeight = elementOffsetHeight(() => this.above());
	private readonly belowHeight = elementOffsetHeight(() => this.below());

	private readonly taken = computed(() => this.aboveHeight() + this.belowHeight());

	protected readonly layout = computed(() =>
		stageLayout({ width: this.hostWidth(), height: this.hostHeight() }, this.reserve()),
	);

	protected readonly isSheetOpen = computed(() => !this.layout().isDocked && this.panel.isOpen());

	protected readonly boardSize = computed(() =>
		toPixels(
			stageBoardSize({ width: this.fieldWidth(), height: this.fieldHeight() }, this.taken()),
		),
	);

	protected readonly stageFit = computed(() => toPixels(this.hostHeight() - this.taken()));

	constructor() {
		afterRenderEffect(() => {
			if (this.isSheetOpen()) {
				this.closeButton()?.nativeElement.focus();
			}
		});
	}
}

function toPixels(size: number): string | null {
	return 0 < size ? `${size.toString()}px` : null;
}
