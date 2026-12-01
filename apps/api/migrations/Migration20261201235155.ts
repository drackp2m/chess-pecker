import { Migration } from '@mikro-orm/migrations';

export class Migration20261201235155 extends Migration {

  override name = 'Migration20261201235155';

  override up(): void | Promise<void> {
    this.addSql(`drop table if exists "training_calibration_puzzle" cascade;`);

    this.addSql(`alter table "training_calibration_round" alter column "dealt" set not null;`);

    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_kind_parent_check";`);
    this.addSql(`alter table "puzzle_attempt" alter column "position" set not null;`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_kind_parent_check" check ((kind = 'calibration' and calibration_round_uuid is not null and cycle_uuid is null) or (kind = 'cycle' and cycle_uuid is not null and calibration_round_uuid is null));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`create table "training_calibration_puzzle" ("calibration_round_uuid" varchar(255) not null, "client_ref" varchar(255) null, "created_at" timestamptz(6) not null, "position" int not null, "puzzle_uuid" varchar(255) not null, "received_at" timestamptz(6) not null default now(), "updated_at" timestamptz(6) not null, "uuid" varchar(255) not null, primary key ("uuid"));`);
    this.addSql(`alter table "training_calibration_puzzle" add constraint "training_calibration_puzzle_calibration_round_uui_e9549_unique" unique ("calibration_round_uuid", "position");`);
    this.addSql(`alter table "training_calibration_puzzle" add constraint "training_calibration_puzzle_calibration_round_uui_ec26c_unique" unique ("calibration_round_uuid", "puzzle_uuid");`);
    this.addSql(`alter table "training_calibration_puzzle" add constraint "training_calibration_puzzle_client_ref_unique" unique ("client_ref");`);

    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_kind_parent_check";`);
    this.addSql(`alter table "puzzle_attempt" alter column "position" drop not null;`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_kind_parent_check" check ((kind = 'calibration' and calibration_round_uuid is not null and cycle_uuid is null) or (kind = 'cycle' and cycle_uuid is not null and position is not null and calibration_round_uuid is null));`);

    this.addSql(`alter table "training_calibration_round" alter column "dealt" drop not null;`);

    this.addSql(`alter table "training_calibration_puzzle" add constraint "training_calibration_puzzle_calibration_round_uuid_foreign" foreign key ("calibration_round_uuid") references "training_calibration_round" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "training_calibration_puzzle" add constraint "training_calibration_puzzle_puzzle_uuid_foreign" foreign key ("puzzle_uuid") references "puzzle" ("uuid") on update cascade;`);
  }

}
