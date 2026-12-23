import { Migration } from '@mikro-orm/migrations';

export class Migration20261223235821 extends Migration {

  override name = 'Migration20261223235821';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game" add "elapsed_ms" jsonb null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" drop column "elapsed_ms";`);
  }

}
