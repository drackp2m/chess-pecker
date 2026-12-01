import { Migration } from '@mikro-orm/migrations';

export class Migration20261201233633 extends Migration {

  override name = 'Migration20261201233633';

  override up(): void | Promise<void> {
    this.addSql(`alter table "training_calibration_round" add "dealt" text[] null;`);

    this.addSql(`alter table "puzzle_attempt" add constraint "puzzle_attempt_calibration_round_uuid_position_unique" unique ("calibration_round_uuid", "position");`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "puzzle_attempt" drop constraint "puzzle_attempt_calibration_round_uuid_position_unique";`);

    this.addSql(`alter table "training_calibration_round" drop column "dealt";`);
  }

}
