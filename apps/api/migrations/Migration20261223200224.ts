import { Migration } from '@mikro-orm/migrations';

export class Migration20261223200224 extends Migration {

  override name = 'Migration20261223200224';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game_invitation" add "ready_at" timestamptz null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game_invitation" drop column "ready_at";`);
  }

}
