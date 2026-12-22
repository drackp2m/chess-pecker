import { Migration } from '@mikro-orm/migrations';

export class Migration20261222205431 extends Migration {

  override name = 'Migration20261222205431';

  override up(): void | Promise<void> {
    this.addSql(`alter table "user" add "game_visibility" text not null default 'friends', add "position_visibility" text not null default 'friends';`);
    this.addSql(`alter table "user" add constraint "user_game_visibility_check" check ("game_visibility" in ('nobody', 'friends', 'everyone'));`);
    this.addSql(`alter table "user" add constraint "user_position_visibility_check" check ("position_visibility" in ('nobody', 'friends', 'everyone'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "user" drop constraint "user_game_visibility_check";`);
    this.addSql(`alter table "user" drop constraint "user_position_visibility_check";`);
    this.addSql(`alter table "user" drop column "game_visibility", drop column "position_visibility";`);
  }

}
