import { Migration } from '@mikro-orm/migrations';

export class Migration20261222170851 extends Migration {

  override name = 'Migration20261222170851';

  override up(): void | Promise<void> {
    this.addSql(`alter table "position" drop constraint "position_source_needs_ply_check";`);
    this.addSql(`alter table "position" drop constraint "position_source_ply_not_negative_check";`);
    this.addSql(`alter table "position" add "source_moves" jsonb null;`);
    this.addSql(`alter table "position" rename column "source_ply" to "source_at";`);
    this.addSql(`alter table "position" add constraint "position_source_moves_needs_at_check" check (source_moves is null or source_at is not null);`);
    this.addSql(`alter table "position" add constraint "position_source_at_not_negative_check" check (source_at is null or source_at >= 0);`);
    this.addSql(`alter table "position" add constraint "position_source_needs_at_check" check (source_game_uuid is null or source_at is not null);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "position" drop constraint "position_source_moves_needs_at_check";`);
    this.addSql(`alter table "position" drop constraint "position_source_at_not_negative_check";`);
    this.addSql(`alter table "position" drop constraint "position_source_needs_at_check";`);
    this.addSql(`alter table "position" drop column "source_moves";`);
    this.addSql(`alter table "position" rename column "source_at" to "source_ply";`);
    this.addSql(`alter table "position" add constraint "position_source_needs_ply_check" check (source_game_uuid is null or source_ply is not null);`);
    this.addSql(`alter table "position" add constraint "position_source_ply_not_negative_check" check (source_ply is null or source_ply >= 0);`);
  }

}
