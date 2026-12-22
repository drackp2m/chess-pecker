import { Migration } from '@mikro-orm/migrations';

export class Migration20261222183629 extends Migration {

  override name = 'Migration20261222183629';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_clocks_match_moves_check";`);
    this.addSql(`alter table "game" drop constraint "game_record_only_played_here_check";`);
    this.addSql(`alter table "game" drop column "clocks", drop column "moves";`);
    this.addSql(`alter table "game" alter column "record" set not null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" add "clocks" jsonb null, add "moves" text[] not null;`);
    this.addSql(`alter table "game" alter column "record" drop not null;`);
    this.addSql(`alter table "game" add constraint "game_clocks_match_moves_check" check (clocks is null or jsonb_array_length(clocks) = cardinality(moves));`);
    this.addSql(`alter table "game" add constraint "game_record_only_played_here_check" check (record is null or kind in ('engine', 'local'));`);
  }

}
