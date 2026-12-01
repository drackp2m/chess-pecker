import { Migration } from '@mikro-orm/migrations';

export class Migration20261201022803 extends Migration {

  override name = 'Migration20261201022803';

  override up(): void | Promise<void> {
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_cycle_item_uuid_foreign";`);
    this.addSql(`alter table "training_cycle_item" drop constraint "training_cycle_item_training_puzzle_uuid_foreign";`);

    this.addSql(`drop table if exists "training_cycle_item" cascade;`);
    this.addSql(`drop table if exists "training_puzzle" cascade;`);

    this.addSql(`alter table "training_cycle" drop column "item_count";`);
    this.addSql(`alter table "training_cycle" alter column "order" set not null;`);

    this.addSql(`drop index "puzzle_attempt_cycle_item_uuid_index";`);
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_kind_parent_check";`);
    this.addSql(`alter table "puzzle_attempt" drop column "cycle_item_uuid";`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_kind_parent_check" check ((kind = 'calibration' and calibration_round_uuid is not null and cycle_uuid is null) or (kind = 'cycle' and cycle_uuid is not null and position is not null and calibration_round_uuid is null));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`create table "training_cycle_item" ("client_ref" varchar(255) null, "created_at" timestamptz(6) not null, "cycle_uuid" varchar(255) not null, "position" int not null, "received_at" timestamptz(6) not null default now(), "training_puzzle_uuid" varchar(255) not null, "updated_at" timestamptz(6) not null, "uuid" varchar(255) not null, primary key ("uuid"));`);
    this.addSql(`alter table "training_cycle_item" add constraint "training_cycle_item_client_ref_unique" unique ("client_ref");`);
    this.addSql(`alter table "training_cycle_item" add constraint "training_cycle_item_cycle_uuid_position_unique" unique ("cycle_uuid", "position");`);
    this.addSql(`alter table "training_cycle_item" add constraint "training_cycle_item_cycle_uuid_training_puzzle_uuid_unique" unique ("cycle_uuid", "training_puzzle_uuid");`);

    this.addSql(`create table "training_puzzle" ("client_ref" varchar(255) null, "created_at" timestamptz(6) not null, "puzzle_uuid" varchar(255) not null, "received_at" timestamptz(6) not null default now(), "training_uuid" varchar(255) not null, "updated_at" timestamptz(6) not null, "uuid" varchar(255) not null, primary key ("uuid"));`);
    this.addSql(`alter table "training_puzzle" add constraint "training_puzzle_client_ref_unique" unique ("client_ref");`);
    this.addSql(`create index "training_puzzle_training_uuid_index" on "training_puzzle" ("training_uuid");`);
    this.addSql(`alter table "training_puzzle" add constraint "training_puzzle_training_uuid_puzzle_uuid_unique" unique ("training_uuid", "puzzle_uuid");`);

    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_kind_parent_check";`);
    this.addSql(`alter table "puzzle_attempt" add "cycle_item_uuid" varchar(255) null;`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_cycle_item_uuid_foreign" foreign key ("cycle_item_uuid") references "training_cycle_item" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`create index "puzzle_attempt_cycle_item_uuid_index" on "puzzle_attempt" ("cycle_item_uuid");`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_kind_parent_check" check ((kind = 'calibration' and calibration_round_uuid is not null and cycle_item_uuid is null) or (kind = 'cycle' and cycle_item_uuid is not null and calibration_round_uuid is null));`);

    this.addSql(`alter table "training_cycle" add "item_count" int not null;`);
    this.addSql(`alter table "training_cycle" alter column "order" drop not null;`);

    this.addSql(`alter table "training_cycle_item" add constraint "training_cycle_item_cycle_uuid_foreign" foreign key ("cycle_uuid") references "training_cycle" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "training_cycle_item" add constraint "training_cycle_item_training_puzzle_uuid_foreign" foreign key ("training_puzzle_uuid") references "training_puzzle" ("uuid") on update cascade on delete cascade;`);

    this.addSql(`alter table "training_puzzle" add constraint "training_puzzle_puzzle_uuid_foreign" foreign key ("puzzle_uuid") references "puzzle" ("uuid") on update cascade;`);
    this.addSql(`alter table "training_puzzle" add constraint "training_puzzle_training_uuid_foreign" foreign key ("training_uuid") references "training" ("uuid") on update cascade on delete cascade;`);
  }

}
