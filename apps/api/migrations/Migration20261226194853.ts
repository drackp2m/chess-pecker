import { Migration } from '@mikro-orm/migrations';

export class Migration20261226194853 extends Migration {

  override name = 'Migration20261226194853';

  override up(): void | Promise<void> {
    this.addSql(`alter table "game_invitation" add "start_position_uuid" varchar(255) null, add "rematch_of_uuid" varchar(255) null;`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_start_position_uuid_foreign" foreign key ("start_position_uuid") references "position" ("uuid") on update cascade on delete set null;`);
    this.addSql(`alter table "game_invitation" add constraint "game_invitation_rematch_of_uuid_foreign" foreign key ("rematch_of_uuid") references "game" ("uuid") on update cascade on delete set null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "game_invitation" drop constraint "game_invitation_start_position_uuid_foreign";`);
    this.addSql(`alter table "game_invitation" drop constraint "game_invitation_rematch_of_uuid_foreign";`);

    this.addSql(`alter table "game_invitation" drop column "start_position_uuid", drop column "rematch_of_uuid";`);
  }

}
