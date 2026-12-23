import { Migration } from '@mikro-orm/migrations';

export class Migration20261223172139 extends Migration {

  override name = 'Migration20261223172139';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_time_control_complete_check";`);
    this.addSql(`alter table "game" drop column "time_control_increment_ms", drop column "time_control_initial_ms";`);
    this.addSql(`alter table "game" add "time_control" varchar(255) null;`);
    this.addSql(`alter table "game" add constraint "game_time_control_format_check" check (time_control is null or time_control ~ '^([1-9][0-9]{0,6}|(0|[1-9][0-9]{0,6})[+~][1-9][0-9]{0,6}|1/[1-9][0-9]{0,6})\$');`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_time_control_format_check";`);
    this.addSql(`alter table "game" drop column "time_control";`);
    this.addSql(`alter table "game" add "time_control_increment_ms" int null, add "time_control_initial_ms" int null;`);
    this.addSql(`alter table "game" add constraint "game_time_control_complete_check" check ((time_control_initial_ms is null) = (time_control_increment_ms is null));`);
  }

}
