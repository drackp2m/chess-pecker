import { Migration } from '@mikro-orm/migrations';

export class Migration20261224124047 extends Migration {

  override name = 'Migration20261224124047';

  override up(): void | Promise<void> {
    this.addSql(`alter table "friendship" drop constraint "friendship_status_check";`);
    this.addSql(`alter table "friendship" add constraint "friendship_status_check" check ("status" in ('pending', 'accepted', 'declined', 'cancelled', 'ended'));`);

    this.addSql(`alter table "user_notification" drop constraint "user_notification_type_check";`);
    this.addSql(`alter table "user_notification" add "friendship_uuid" varchar(255) null;`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_friendship_uuid_foreign" foreign key ("friendship_uuid") references "friendship" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_type_check" check ("type" in ('puzzle-share-received', 'puzzle-share-solved', 'game-invitation', 'game-invitation-accepted', 'game-over', 'friend-request', 'friend-request-accepted'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "user_notification" drop constraint "user_notification_friendship_uuid_foreign";`);

    this.addSql(`alter table "friendship" drop constraint "friendship_status_check";`);
    this.addSql(`alter table "friendship" add constraint "friendship_status_check" check ("status" in ('pending', 'accepted', 'declined'));`);

    this.addSql(`alter table "user_notification" drop constraint "user_notification_type_check";`);
    this.addSql(`alter table "user_notification" drop column "friendship_uuid";`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_type_check" check ("type" in ('puzzle-share-received', 'puzzle-share-solved', 'game-invitation', 'game-invitation-accepted', 'game-over'));`);
  }

}
