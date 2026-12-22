import type { ChessEvent, ChessExploration } from '@chesspecker/chess';
import { ChessExplorations, ChessRecord } from '@chesspecker/chess';
import { Migration } from '@mikro-orm/migrations';

interface StoredRuns {
  uuid: string;
  fen: string;
  record: ChessEvent[];
  free_play_runs: ChessExploration[];
}

export class Migration20261221012018_anchor_free_play_runs_by_ply extends Migration {

  override name = 'Migration20261221012018_anchor_free_play_runs_by_ply';

  override async up(): Promise<void> {
    const rows = await this.storedRuns();
    const losses: string[] = [];
    let dropped = 0;

    for (const row of rows) {
      const repair = ChessExplorations.repair(row.fen, row.record, row.free_play_runs);

      await this.writeRuns(row.uuid, repair.explorations);

      if (0 < repair.dropped) {
        dropped += repair.dropped;
        losses.push(`  ${row.uuid}: ${repair.dropped.toString()}`);
      }
    }

    const summary = `Re-anchored the free-play runs of ${rows.length.toString()} attempts, dropped ${dropped.toString()} that fit nowhere`;

    console.log([`${summary}${0 < dropped ? ':' : '.'}`, ...losses].join('\n'));
  }

  override async down(): Promise<void> {
    for (const row of await this.storedRuns()) {
      const runs = row.free_play_runs.map((run) => ({
        at: ChessRecord.cut(row.record, run.at).length,
        events: run.events,
      }));

      await this.writeRuns(row.uuid, runs);
    }
  }

  private async storedRuns(): Promise<StoredRuns[]> {
    const rows = await this.execute(`
      select pa."uuid", p."fen", pa."record", pa."free_play_runs"
        from "puzzle_attempt" pa
        join "puzzle" p on p."uuid" = pa."puzzle_uuid"
       where jsonb_array_length(pa."free_play_runs") > 0
       order by pa."uuid";
    `);

    return rows as unknown as StoredRuns[];
  }

  private async writeRuns(uuid: string, runs: readonly ChessExploration[]): Promise<void> {
    await this.execute(
      `update "puzzle_attempt" set "free_play_runs" = cast(? as jsonb) where "uuid" = ?;`,
      [JSON.stringify(runs), uuid],
    );
  }

}
