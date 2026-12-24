import { Migration } from '@mikro-orm/migrations';

export class Migration20261224114321 extends Migration {

  override name = 'Migration20261224114321';

  override up(): void | Promise<void> {
    this.addSql(`alter table "user_notification" drop constraint "user_notification_type_check";`);
    this.addSql(`alter table "user_notification" add "game_uuid" varchar(255) null;`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_game_uuid_foreign" foreign key ("game_uuid") references "game" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_type_check" check ("type" in ('puzzle-share-received', 'puzzle-share-solved', 'game-invitation', 'game-invitation-accepted', 'game-over'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "user_notification" drop constraint "user_notification_game_uuid_foreign";`);

    this.addSql(`alter table "user_notification" drop constraint "user_notification_type_check";`);
    this.addSql(`alter table "user_notification" drop column "game_uuid";`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_type_check" check ("type" in ('puzzle-share-received', 'puzzle-share-solved', 'game-invitation', 'game-invitation-accepted'));`);
  }

}
