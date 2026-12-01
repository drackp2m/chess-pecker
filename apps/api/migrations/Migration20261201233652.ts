import { Migration } from '@mikro-orm/migrations';

export class Migration20261201233652 extends Migration {

  override name = 'Migration20261201233652';

  override up(): void | Promise<void> {
    this.addSql(`
      update "training_calibration_round" r
         set "dealt" = d."lichess_ids"
        from (
          select cp."calibration_round_uuid", array_agg(p."lichess_id" order by cp."position") as "lichess_ids"
            from "training_calibration_puzzle" cp
            join "puzzle" p on p."uuid" = cp."puzzle_uuid"
           group by cp."calibration_round_uuid"
        ) d
       where d."calibration_round_uuid" = r."uuid";
    `);

    this.addSql(`update "training_calibration_round" set "dealt" = '{}' where "dealt" is null;`);

    this.addSql(`
      delete from "puzzle_attempt" pa
       using (
         select "uuid",
                row_number() over (
                  partition by "calibration_round_uuid", "puzzle_uuid"
                  order by "created_at", "updated_at" desc, "received_at" desc, "uuid"
                ) as "rank"
           from "puzzle_attempt"
          where "calibration_round_uuid" is not null
       ) d
       where d."uuid" = pa."uuid" and d."rank" > 1;
    `);

    this.addSql(`
      update "puzzle_attempt" pa
         set "position" = r."position"
        from (
          select "calibration_round_uuid", "puzzle_uuid",
                 (row_number() over (partition by "calibration_round_uuid" order by "position") - 1)::int as "position"
            from "training_calibration_puzzle"
        ) r
       where r."calibration_round_uuid" = pa."calibration_round_uuid"
         and r."puzzle_uuid" = pa."puzzle_uuid";
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`update "puzzle_attempt" set "position" = null where "calibration_round_uuid" is not null;`);

    this.addSql(`update "training_calibration_round" set "dealt" = null;`);
  }

}
