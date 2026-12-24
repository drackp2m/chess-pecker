import { Migration } from '@mikro-orm/migrations';

export class Migration20261224110030 extends Migration {

  override name = 'Migration20261224110030';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game" add "pending_undo" varchar(255) null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" drop column "pending_undo";`);
  }

}
