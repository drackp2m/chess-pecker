import { NgTemplateOutlet } from '@angular/common';
import {
	Component,
	ElementRef,
	HostListener,
	TemplateRef,
	afterRenderEffect,
	computed,
	effect,
	inject,
	input,
	linkedSignal,
	output,
	signal,
	untracked,
	viewChild,
} from '@angular/core';

import { SvgComponent } from '@app/component/svg/svg.component';
import { SelectChipViewModel, toSelectChip } from '@app/directive/select/component/select-chips';
import { SelectDropdownMotion } from '@app/directive/select/component/select-dropdown-motion';
import { SelectDropdownScroller } from '@app/directive/select/component/select-dropdown-scroller';
import { SelectOptionMarker } from '@app/directive/select/component/select-option-marker';
import { SelectShellGestures } from '@app/directive/select/component/select-shell-gestures';
import { SelectShellLayout } from '@app/directive/select/component/select-shell-layout';
import { SelectOptionViewModel, SelectStore } from '@app/directive/select/select.store';
import { I18n } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { I18nService } from '@app/service/i18n.service';
import { ViewportService } from '@app/service/viewport.service';
import { elementOffsetHeight, elementOffsetWidth } from '@app/util/element-size';
import { redrawCaret } from '@app/util/redraw-caret';

/**
 * Themed shell rendered around the projected native `<select>`, which only carries the form
 * value: focus, keyboard and text belong to the shell's own combobox search input.
 */
@Component({
	selector: 'app-select-shell',
	templateUrl: './select-shell.component.html',
	imports: [SvgComponent, NgTemplateOutlet, I18nPipe],
})
export class SelectShellComponent {
	protected readonly I18n = I18n;

	readonly label = input.required<string>();
	readonly selectId = input.required<string>();
	readonly placeholder = input.required<string>();
	readonly maxVisibleOptions = input(9);
	readonly chips = input(false);
	readonly multiline = input(false);
	readonly optionTemplate = input<TemplateRef<{ $implicit: SelectOptionViewModel }>>();

	readonly optionSelected = output<string>();
	readonly optionRemoved = output<string>();
	readonly toggleRequested = output();
	readonly closeRequested = output();
	readonly searchKeydown = output<KeyboardEvent>();

	protected readonly store = inject(SelectStore);
	private readonly i18n = inject(I18nService);
	protected readonly positionTop = signal(false);
	protected readonly searchInputId = computed<string>(() => `${this.selectId()}-search`);
	protected readonly listboxId = computed<string>(() => `${this.selectId()}-listbox`);

	protected readonly showsSearch = computed<boolean>(
		() => this.store.isOpen() && this.store.searchable(),
	);

	protected readonly showsValues = computed<boolean>(
		() => this.store.multiple() && !this.showsSearch(),
	);

	protected readonly showsChips = computed<boolean>(() => this.store.multiple() && this.chips());

	protected readonly hasValues = computed<boolean>(() => this.showsValues() && this.store.filled());

	protected readonly wraps = computed<boolean>(
		() => this.store.multiple() && (this.chips() || this.multiline()),
	);

	protected readonly chipList = computed<SelectChipViewModel[]>(() =>
		this.store.selectedOptions().map(toSelectChip),
	);

	/**
	 * The field's single visible text: the live search while open, the selected option once
	 * closed, or nothing so the placeholder shows through. A multiple select paints its own
	 * selection next to the input, so there the input only ever carries the search.
	 */
	protected readonly displayText = computed<string>(() => {
		if (this.showsSearch()) {
			return this.store.searchText();
		}

		if (this.store.multiple()) {
			return '';
		}

		return this.store.filled() ? this.store.selectedText() : '';
	});

	protected readonly unfolded = linkedSignal<boolean, boolean>({
		source: () => this.store.isOpen(),
		computation: (isOpen, previous) => isOpen || (previous?.value ?? false),
	});

	protected readonly listedOptions = linkedSignal<
		{ isOpen: boolean; options: SelectOptionViewModel[] },
		SelectOptionViewModel[]
	>({
		source: () => ({ isOpen: this.store.isOpen(), options: this.store.visibleOptions() }),
		computation: ({ isOpen, options }, previous) =>
			isOpen ? options : (previous?.value ?? options),
	});

	protected readonly templatedOption = computed<SelectOptionViewModel | undefined>(() =>
		undefined === this.optionTemplate() || this.store.multiple()
			? undefined
			: this.store.selectedOptions()[0],
	);

	/**
	 * The custom listbox is hidden from the accessibility tree, so highlight movements are
	 * voiced through a polite live region instead.
	 */
	protected readonly announcement = computed<string>(() => {
		if (!this.store.isOpen()) {
			return '';
		}

		const options = this.store.visibleOptions();
		const highlightedIndex = options.findIndex((option) => option.highlighted);
		const highlighted = options[highlightedIndex];

		if (0 === options.length) {
			return this.i18n.translate(I18n.common.SELECT_NO_MATCHES);
		}

		if (undefined === highlighted) {
			return '';
		}

		return this.i18n.translate(I18n.common.SELECT_OPTION_POSITION, {
			option: highlighted.label,
			position: highlightedIndex + 1,
			total: options.length,
		});
	});

	private readonly viewportService = inject(ViewportService);
	private readonly wrapper = viewChild<ElementRef<HTMLElement>>('wrapper');
	private readonly labelText = viewChild<ElementRef<HTMLElement>>('labelText');
	private readonly searchInput = viewChild<ElementRef<HTMLElement>>('searchInput');
	private readonly dropdown = viewChild<ElementRef<HTMLElement>>('dropdown');
	private readonly optionsScroller = viewChild<ElementRef<HTMLElement>>('optionsScroller');
	private readonly optionMarker = viewChild<ElementRef<HTMLElement>>('optionMarker');

	private readonly gestures = new SelectShellGestures(this.store, {
		hasTextSelection: () => this.hasTextSelection(),
		requestToggle: () => {
			this.toggleRequested.emit();
		},
	});

	private readonly layout = new SelectShellLayout(this.store, {
		wrapper: () => this.wrapper()?.nativeElement,
	});

	private readonly labelWidth = elementOffsetWidth(this.labelText);
	private readonly wrapperHeight = elementOffsetHeight(this.wrapper);

	private readonly dropdownScroller = new SelectDropdownScroller(
		() => this.optionsScroller()?.nativeElement,
	);

	private readonly dropdownMotion = new SelectDropdownMotion({
		wrapper: () => this.wrapper()?.nativeElement,
		panel: () => this.dropdown()?.nativeElement,
		scroller: () => this.optionsScroller()?.nativeElement,
	});

	private readonly marker = new SelectOptionMarker({
		scroller: () => this.optionsScroller()?.nativeElement,
		marker: () => this.optionMarker()?.nativeElement,
	});

	constructor() {
		afterRenderEffect({
			write: () => {
				this.layout.applySizeVariables(this.labelWidth(), this.wrapperHeight());
			},
		});

		this.followSide();
		this.followOpening();
		this.followSize();
	}

	@HostListener('pointerdown', ['$event'])
	onWrapperPointerDown(event: PointerEvent): void {
		this.gestures.handlePointerDown(event);
	}

	@HostListener('pointercancel')
	onWrapperPointerCancel(): void {
		this.gestures.handlePointerCancel();
	}

	@HostListener('click', ['$event'])
	onWrapperClick(event: MouseEvent): void {
		this.gestures.handleClick(event);
	}

	focusSearchInput(): void {
		this.searchInput()?.nativeElement.focus();
	}

	selectOption(option: SelectOptionViewModel, index: number): void {
		if (option.disabled) {
			return;
		}

		this.store.highlightAt(index);
		this.listedOptions();
		this.optionSelected.emit(option.value);
	}

	removeChip(chip: SelectChipViewModel): void {
		this.optionRemoved.emit(chip.value);
	}

	hoverOption(option: SelectOptionViewModel, index: number): void {
		// Hovers are ignored while the keyboard owns the highlight: a pointer that really
		// moved has already released the flag through `SelectOutsideDismissal`.
		if (this.store.keyboardNavigating() || option.disabled) {
			return;
		}

		this.store.highlightAt(index);
	}

	/**
	 * The keydown is handled synchronously during `emit`, so the store already points at the
	 * new highlight. Skipped when the arrow just opened the dropdown.
	 */
	protected onSearchKeydown(event: KeyboardEvent): void {
		const wasOpen = this.store.isOpen();
		const previousHighlight = this.store.highlightedIndex();

		this.searchKeydown.emit(event);

		if (!wasOpen) {
			return;
		}

		if ('ArrowDown' === event.code) {
			this.dropdownScroller.followHighlight(this.store.highlightedIndex(), 1);
		} else if ('ArrowUp' === event.code) {
			this.dropdownScroller.followHighlight(this.store.highlightedIndex(), -1);
		} else if (this.store.highlightedIndex() !== previousHighlight) {
			// Type-ahead (and Tab) jumps can land anywhere in the list.
			this.dropdownScroller.ensureHighlightVisible(this.store.highlightedIndex());
		}
	}

	protected onSearchFocus(): void {
		this.store.setFocused(true);
	}

	protected onSearchBlur(): void {
		this.store.setFocused(false);
		this.closeRequested.emit();
	}

	protected onSearchInput(event: Event): void {
		const value = (event.target as HTMLInputElement).value;

		// Editing can start while closed (paste, IME), and opening clears the previous search,
		// so it has to happen before the new text lands in the store.
		if (!this.store.isOpen()) {
			this.toggleRequested.emit();
		}

		this.store.setSearchText(value);
	}

	private followSide(): void {
		effect(() => {
			if (this.store.isOpen()) {
				this.viewportService.routerOutletScroll();
				this.viewportService.windowResized();
				this.turnTo(this.layout.isPositionedTop());
			}
		});
	}

	private followOpening(): void {
		afterRenderEffect(() => {
			const isOpen = this.store.isOpen();

			untracked(() => {
				if (isOpen) {
					this.unfoldDropdown();
				} else if (this.unfolded()) {
					this.foldDropdown();
				}
			});
		});
	}

	private followSize(): void {
		afterRenderEffect(() => {
			this.listedOptions();
			this.positionTop();

			if (this.store.isOpen()) {
				untracked(() => {
					this.measureDropdown();
				});
			}
		});
	}

	private settleCaret(): void {
		void this.dropdownMotion.whenGrown().then(() => {
			if (this.store.isOpen() && '' === this.store.searchText()) {
				redrawCaret(this.searchInput()?.nativeElement);
			}
		});
	}

	private unfoldDropdown(): void {
		this.marker.forget();
		this.dropdownScroller.applyRowHeight(this.firstRealOptionIndex());
		this.dropdownScroller.centerHighlighted();
		this.dropdownScroller.trackDrift();
		this.settleCaret();
	}

	private foldDropdown(): void {
		this.measureDropdown();

		void this.dropdownMotion.whenGrown().then(() => {
			if (!this.store.isOpen()) {
				this.unfolded.set(false);
			}
		});
	}

	private measureDropdown(): void {
		this.dropdownMotion.measure(this.positionTop() ? 'above' : 'below');
		this.marker.place();
	}

	private turnTo(isTop: boolean): void {
		if (isTop !== untracked(this.positionTop)) {
			this.dropdownMotion.leaveGhost();
			this.positionTop.set(isTop);
		}
	}

	private firstRealOptionIndex(): number {
		return this.store.visibleOptions().findIndex((option) => '' !== option.value);
	}

	private hasTextSelection(): boolean {
		const element = this.searchInput()?.nativeElement;

		return element instanceof HTMLInputElement && element.selectionStart !== element.selectionEnd;
	}
}
