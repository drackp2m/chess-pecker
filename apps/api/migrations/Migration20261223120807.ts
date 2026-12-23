import { Migration } from '@mikro-orm/migrations';

export class Migration20261223120807 extends Migration {

  override name = 'Migration20261223120807';

  override up(): void | Promise<void> {
    this.addSql(`create index "game_white_uuid_index" on "game" ("white_uuid");`);
    this.addSql(`create index "game_black_uuid_index" on "game" ("black_uuid");`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "game_white_uuid_index";`);
    this.addSql(`drop index "game_black_uuid_index";`);
  }

}
