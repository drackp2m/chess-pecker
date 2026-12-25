import { Migration } from '@mikro-orm/migrations';

export class Migration20261225234332 extends Migration {

  override name = 'Migration20261225234332';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_explorations_only_played_here_check";`);
    this.addSql(`alter table "game" add constraint "game_explorations_only_played_here_check" check (explorations is null or kind in ('engine', 'local', 'friend'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_explorations_only_played_here_check";`);
    this.addSql(`alter table "game" add constraint "game_explorations_only_played_here_check" check (explorations is null or kind in ('engine', 'local'));`);
  }

}
