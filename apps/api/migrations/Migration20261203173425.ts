import { Migration } from '@mikro-orm/migrations';

export class Migration20261203173425 extends Migration {

  override name = 'Migration20261203173425';

  override up(): void | Promise<void> {
    this.addSql(`create table "position" ("uuid" varchar(255) not null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "client_ref" varchar(255) null, "received_at" timestamptz not null default now(), "owner_uuid" varchar(255) not null, "fen" varchar(255) not null, "title" varchar(255) null, "source_game_uuid" varchar(255) null, "source_ply" int null, "visibility" text null, primary key ("uuid"));`);
    this.addSql(`alter table "position" add constraint "position_client_ref_unique" unique ("client_ref");`);
    this.addSql(`create index "position_owner_uuid_received_at_uuid_index" on "position" ("owner_uuid", "received_at", "uuid");`);

    this.addSql(`alter table "game" add "start_position_uuid" varchar(255) null;`);
    this.addSql(`alter table "game" add constraint "game_start_position_uuid_foreign" foreign key ("start_position_uuid") references "position" ("uuid") on update cascade on delete set null;`);

    this.addSql(`alter table "position" add constraint "position_owner_uuid_foreign" foreign key ("owner_uuid") references "user" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "position" add constraint "position_source_game_uuid_foreign" foreign key ("source_game_uuid") references "game" ("uuid") on update cascade on delete set null;`);
    this.addSql(`alter table "position" add constraint "position_source_ply_not_negative_check" check (source_ply is null or source_ply >= 0);`);
    this.addSql(`alter table "position" add constraint "position_source_needs_ply_check" check (source_game_uuid is null or source_ply is not null);`);
    this.addSql(`alter table "position" add constraint "position_visibility_check" check ("visibility" in ('nobody', 'friends', 'everyone'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game" drop constraint "game_start_position_uuid_foreign";`);

    this.addSql(`drop table if exists "position" cascade;`);

    this.addSql(`alter table "game" drop column "start_position_uuid";`);
  }

}
