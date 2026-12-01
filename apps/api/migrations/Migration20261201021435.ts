import { Migration } from '@mikro-orm/migrations';

export class Migration20261201021435 extends Migration {

  override name = 'Migration20261201021435';

  override up(): void | Promise<void> {
    this.addSql(`alter table "training" add "set" text[] null;`);

    this.addSql(`alter table "training_cycle" add "order" text[] null;`);

    this.addSql(`alter table "puzzle_attempt" add "cycle_uuid" varchar(255) null, add "position" int null;`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_cycle_uuid_foreign" foreign key ("cycle_uuid") references "training_cycle" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_cycle_uuid_position_unique" unique ("cycle_uuid", "position");`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_cycle_uuid_foreign";`);

    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_cycle_uuid_position_unique";`);
    this.addSql(`alter table "puzzle_attempt" drop column "cycle_uuid", drop column "position";`);

    this.addSql(`alter table "training" drop column "set";`);

    this.addSql(`alter table "training_cycle" drop column "order";`);
  }

}
