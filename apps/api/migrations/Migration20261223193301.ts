import { Migration } from '@mikro-orm/migrations';

export class Migration20261223193301 extends Migration {

  override name = 'Migration20261223193301';

  override up(): void | Promise<void> {
    this.addSql(`create table "game_invitation" ("uuid" varchar(255) not null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "inviter_uuid" varchar(255) not null, "invitee_uuid" varchar(255) not null, "inviter_color" text null, "time_control" varchar(255) not null, "start_fen" varchar(255) not null, "status" text not null default 'pending', "game_uuid" varchar(255) null, primary key ("uuid"));`);
    this.addSql(`create index "game_invitation_inviter_uuid_index" on "game_invitation" ("inviter_uuid");`);
    this.addSql(`create index "game_invitation_invitee_uuid_index" on "game_invitation" ("invitee_uuid");`);
    this.addSql(`create unique index "game_invitation_pending_pair_unique" on "game_invitation" ("inviter_uuid", "invitee_uuid") where "status" = 'pending';`);

    this.addSql(`alter table "user_notification" drop constraint "user_notification_type_check";`);
    this.addSql(`alter table "user_notification" add "invitation_uuid" varchar(255) null;`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_invitation_uuid_foreign" foreign key ("invitation_uuid") references "game_invitation" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_type_check" check ("type" in ('puzzle-share-received', 'puzzle-share-solved', 'game-invitation', 'game-invitation-accepted'));`);

    this.addSql(`alter table "game_invitation" add constraint "game_invitation_inviter_uuid_foreign" foreign key ("inviter_uuid") references "user" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_invitee_uuid_foreign" foreign key ("invitee_uuid") references "user" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_game_uuid_foreign" foreign key ("game_uuid") references "game" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_game_only_accepted_check" check (game_uuid is null or status = 'accepted');`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_time_control_format_check" check (time_control ~ '^([1-9][0-9]{0,6}|(0|[1-9][0-9]{0,6})[+~][1-9][0-9]{0,6}|1/[1-9][0-9]{0,6})\$');`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_two_people_check" check (inviter_uuid <> invitee_uuid);`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_inviter_color_check" check ("inviter_color" in ('white', 'black'));`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_status_check" check ("status" in ('pending', 'accepted', 'declined'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "user_notification" drop constraint "user_notification_invitation_uuid_foreign";`);

    this.addSql(`drop table if exists "game_invitation" cascade;`);

    this.addSql(`alter table "user_notification" drop constraint "user_notification_type_check";`);
    this.addSql(`alter table "user_notification" drop column "invitation_uuid";`);
    this.addSql(`alter table "user_notification" add constraint "user_notification_type_check" check ("type" in ('puzzle-share-received', 'puzzle-share-solved'));`);
  }

}
