import { Migration } from '@mikro-orm/migrations';

export class Migration20261224004919 extends Migration {

  override name = 'Migration20261224004919';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_termination_check";`);
    this.addSql(`alter table "game" add "draw_offer" jsonb null;`);
    this.addSql(`alter table "game" add constraint "game_termination_check" check ("termination" in ('checkmate', 'stalemate', 'insufficient-material', 'fifty-move', 'threefold-repetition', 'resignation', 'agreement', 'timeout', 'abandonment'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_termination_check";`);
    this.addSql(`alter table "game" drop column "draw_offer";`);
    this.addSql(`alter table "game" add constraint "game_termination_check" check ("termination" in ('checkmate', 'stalemate', 'insufficient-material', 'fifty-move', 'threefold-repetition', 'resignation', 'agreement', 'timeout'));`);
  }

}
