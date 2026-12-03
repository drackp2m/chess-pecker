import { Migration } from '@mikro-orm/migrations';

export class Migration20261203155640 extends Migration {

  override name = 'Migration20261203155640';

  override up(): void | Promise<void> {
    this.addSql(`create table "game" ("uuid" varchar(255) not null, "created_at" timestamptz not null, "updated_at" timestamptz not null, "client_ref" varchar(255) null, "received_at" timestamptz not null default now(), "owner_uuid" varchar(255) not null, "kind" text not null, "white_uuid" varchar(255) null, "black_uuid" varchar(255) null, "white_visibility" text null, "black_visibility" text null, "white_label" varchar(255) null, "black_label" varchar(255) null, "start_fen" varchar(255) not null, "record" jsonb null, "moves" text[] not null, "clocks" jsonb null, "status" text not null, "result" text null, "termination" text null, "time_control_initial_ms" int null, "time_control_increment_ms" int null, "board_seed" int null, "headers" jsonb null, "import_key" varchar(255) null, "opponent_model" text null, "stockfish_elo" int null, primary key ("uuid"));`);
    this.addSql(`alter table "game" add constraint "game_client_ref_unique" unique ("client_ref");`);
    this.addSql(`create index "game_owner_uuid_received_at_uuid_index" on "game" ("owner_uuid", "received_at", "uuid");`);
    this.addSql(`alter table "game" add constraint "game_owner_uuid_import_key_unique" unique ("owner_uuid", "import_key");`);

    this.addSql(`alter table "game" add constraint "game_owner_uuid_foreign" foreign key ("owner_uuid") references "user" ("uuid") on update cascade on delete cascade;`);
    this.addSql(`alter table "game" add constraint "game_white_uuid_foreign" foreign key ("white_uuid") references "user" ("uuid") on update cascade on delete set null;`);
    this.addSql(`alter table "game" add constraint "game_black_uuid_foreign" foreign key ("black_uuid") references "user" ("uuid") on update cascade on delete set null;`);
    this.addSql(`alter table "game" add constraint "game_time_control_complete_check" check ((time_control_initial_ms is null) = (time_control_increment_ms is null));`);
    this.addSql(`alter table "game" add constraint "game_clocks_match_moves_check" check (clocks is null or jsonb_array_length(clocks) = cardinality(moves));`);
    this.addSql(`alter table "game" add constraint "game_black_visibility_needs_user_check" check (black_visibility is null or black_uuid is not null);`);
    this.addSql(`alter table "game" add constraint "game_white_visibility_needs_user_check" check (white_visibility is null or white_uuid is not null);`);
    this.addSql(`alter table "game" add constraint "game_termination_matches_status_check" check ((status = 'playing' and termination is null) or (status = 'over' and (termination is not null or kind = 'imported')));`);
    this.addSql(`alter table "game" add constraint "game_result_matches_status_check" check ((status = 'playing') = (result is null));`);
    this.addSql(`alter table "game" add constraint "game_record_only_played_here_check" check (record is null or kind in ('engine', 'local'));`);
    this.addSql(`alter table "game" add constraint "game_import_key_only_imported_check" check (import_key is null or kind = 'imported');`);
    this.addSql(`alter table "game" add constraint "game_kind_check" check ("kind" in ('engine', 'local', 'friend', 'imported'));`);
    this.addSql(`alter table "game" add constraint "game_white_visibility_check" check ("white_visibility" in ('nobody', 'friends', 'everyone'));`);
    this.addSql(`alter table "game" add constraint "game_black_visibility_check" check ("black_visibility" in ('nobody', 'friends', 'everyone'));`);
    this.addSql(`alter table "game" add constraint "game_status_check" check ("status" in ('playing', 'over'));`);
    this.addSql(`alter table "game" add constraint "game_result_check" check ("result" in ('1-0', '0-1', '1/2-1/2'));`);
    this.addSql(`alter table "game" add constraint "game_termination_check" check ("termination" in ('checkmate', 'stalemate', 'insufficient-material', 'fifty-move', 'threefold-repetition', 'resignation', 'agreement', 'timeout'));`);
    this.addSql(`alter table "game" add constraint "game_opponent_model_check" check ("opponent_model" in ('legacy', 'stockfish'));`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "game" cascade;`);
  }

}
