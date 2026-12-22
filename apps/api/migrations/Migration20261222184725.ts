import { Migration } from '@mikro-orm/migrations';

export class Migration20261222184725 extends Migration {

  override name = 'Migration20261222184725';

  override up(): void | Promise<void> {
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_calibration_round_uuid_position_unique";`);
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_cycle_uuid_position_unique";`);
    this.addSql(`alter table "puzzle_attempt" rename column "position" to "ordinal";`);
    this.addSql(`alter table "puzzle_attempt" rename column "free_play_runs" to "explorations";`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_calibration_round_uuid_ordinal_unique" unique ("calibration_round_uuid", "ordinal");`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_cycle_uuid_ordinal_unique" unique ("cycle_uuid", "ordinal");`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_calibration_round_uuid_ordinal_unique";`);
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_cycle_uuid_ordinal_unique";`);
    this.addSql(`alter table "puzzle_attempt" rename column "explorations" to "free_play_runs";`);
    this.addSql(`alter table "puzzle_attempt" rename column "ordinal" to "position";`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_calibration_round_uuid_position_unique" unique ("calibration_round_uuid", "position");`);
    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_cycle_uuid_position_unique" unique ("cycle_uuid", "position");`);
  }

}
