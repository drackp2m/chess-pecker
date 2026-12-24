import { Migration } from '@mikro-orm/migrations';

export class Migration20261224020421 extends Migration {

  override name = 'Migration20261224020421';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game" add "pending_variant" varchar(255) null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" drop column "pending_variant";`);
  }

}
