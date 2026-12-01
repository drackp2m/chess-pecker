import { Migration } from '@mikro-orm/migrations';

export class Migration20261201021502 extends Migration {

  override name = 'Migration20261201021502';

  override up(): void | Promise<void> {
    this.addSql(`
      update "training" t
         set "set" = s."lichess_ids"
        from (
          select tp."training_uuid", array_agg(p."lichess_id" order by p."lichess_id") as "lichess_ids"
            from "training_puzzle" tp
            join "puzzle" p on p."uuid" = tp."puzzle_uuid"
           group by tp."training_uuid"
        ) s
       where s."training_uuid" = t."uuid";
    `);

    this.addSql(`
      update "training_cycle" c
         set "order" = o."lichess_ids"
        from (
          select ci."cycle_uuid", array_agg(p."lichess_id" order by ci."position") as "lichess_ids"
            from "training_cycle_item" ci
            join "training_puzzle" tp on tp."uuid" = ci."training_puzzle_uuid"
            join "puzzle" p on p."uuid" = tp."puzzle_uuid"
           group by ci."cycle_uuid"
        ) o
       where o."cycle_uuid" = c."uuid";
    `);

    this.addSql(`update "training_cycle" set "order" = '{}' where "order" is null;`);

    this.addSql(`
      delete from "puzzle_attempt" pa
       using (
         select "uuid",
                row_number() over (
                  partition by "cycle_item_uuid"
                  order by "created_at", "updated_at" desc, "received_at" desc, "uuid"
                ) as "rank"
           from "puzzle_attempt"
          where "cycle_item_uuid" is not null
       ) d
       where d."uuid" = pa."uuid" and d."rank" > 1;
    `);

    this.addSql(`
      update "puzzle_attempt" pa
         set "cycle_uuid" = r."cycle_uuid", "position" = r."position"
        from (
          select "uuid", "cycle_uuid",
                 (row_number() over (partition by "cycle_uuid" order by "position") - 1)::int as "position"
            from "training_cycle_item"
        ) r
       where r."uuid" = pa."cycle_item_uuid";
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`update "puzzle_attempt" set "cycle_uuid" = null, "position" = null;`);

    this.addSql(`update "training_cycle" set "order" = null;`);

    this.addSql(`update "training" set "set" = null;`);
  }

}
