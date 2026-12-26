import { Injectable, inject } from '@angular/core';

import type { GameView, PositionView } from '@app/definition/lineage.type';
import { I18n, i18nRef } from '@app/i18n';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { timingOf } from '@app/page/play/store/seated-player';
import { I18nService } from '@app/service/i18n.service';
import { NotificationService } from '@app/service/notification.service';
import { GetPositionSourceUseCase } from '@app/use-case/get-position-source.use-case';
import { OpenedGame } from '@app/use-case/open-game.use-case';
import { OpenedPosition } from '@app/use-case/open-position.use-case';
import { LineageMapper } from '@app/util/lineage-mapper';
import { ExportedGame, PgnExport } from '@app/util/pgn-export';
import { TextFile } from '@app/util/text-file';

const PGN_TYPE = 'application/x-chess-pgn';

@Injectable({
	providedIn: 'root',
})
export class PgnExporterService {
	private readonly names = inject(PlayerNameService);
	private readonly i18n = inject(I18nService);
	private readonly notificationService = inject(NotificationService);
	private readonly getPositionSourceUseCase = inject(GetPositionSourceUseCase);

	async copyFen(fen: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(fen);
			this.notificationService.notify(i18nRef(I18n.match.FEN_COPIED));
		} catch {
			this.notificationService.notify(i18nRef(I18n.match.FEN_COPY_ERROR));
		}
	}

	downloadGame(opened: OpenedGame): void {
		this.download(opened.game.uuid, PgnExport.game(this.describe(opened)));
	}

	downloadPosition(position: Pick<PositionView, 'uuid' | 'fen' | 'title'>): void {
		this.download(position.uuid, PgnExport.position(position.fen, position.title));
	}

	async downloadWithGame(opened: OpenedPosition): Promise<void> {
		const source = await this.getPositionSourceUseCase.execute(opened).catch(() => undefined);
		const pgn =
			undefined === source ? undefined : PgnExport.until(this.describe(source.game), source);

		if (undefined === pgn) {
			this.notificationService.notify(i18nRef(I18n.match.EXPORT_ERROR));

			return;
		}

		this.download(opened.position.uuid, pgn);
	}

	private describe(opened: OpenedGame): ExportedGame {
		const { game } = opened;
		const elapsedMs = timingOf(opened)?.elapsedMs;
		const view =
			'own' === opened.kind
				? LineageMapper.ofGameRow(opened.game)
				: LineageMapper.ofGameDetail(opened.game);

		return {
			kind: game.kind,
			startFen: game.startFen,
			record: game.record,
			result: game.result,
			...(undefined === game.headers ? {} : { headers: game.headers }),
			...(undefined === game.timeControl ? {} : { timeControl: game.timeControl }),
			...(undefined === elapsedMs ? {} : { elapsedMs }),
			playedAt: view.createdAt,
			event: this.eventOf(view),
			white: this.names.written(view, 'white'),
			black: this.names.written(view, 'black'),
		};
	}

	private eventOf(game: GameView): string {
		if ('friend' === game.kind) {
			return this.i18n.translate(I18n.match.FRIEND_GAME);
		}

		if ('engine' !== game.kind) {
			return this.i18n.translate(I18n.match.LOCAL_GAME);
		}

		return this.i18n.translate(I18n.match.AGAINST_OPPONENT, {
			opponent:
				'stockfish' === game.opponentModel
					? 'Stockfish 18 Lite'
					: this.i18n.translate(I18n.match.LEGACY_ENGINE),
		});
	}

	private download(uuid: string, pgn: string): void {
		TextFile.download(`chesspecker-${uuid.slice(0, 8)}.pgn`, PGN_TYPE, pgn);
	}
}
