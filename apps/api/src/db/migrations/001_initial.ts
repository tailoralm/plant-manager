import type { Knex } from 'knex';
export async function up(db: Knex) {
  await db.raw(`
CREATE TABLE users (
 id uuid PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE refresh_sessions (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,token_hash text NOT NULL,
 expires_at timestamptz NOT NULL,revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE spaces (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,name text NOT NULL,
 description text NOT NULL DEFAULT '',deleted_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX spaces_owner ON spaces(user_id);
CREATE TABLE plants (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,space_id uuid NOT NULL REFERENCES spaces,
 title text NOT NULL,description text NOT NULL,species text NOT NULL DEFAULT '',main_photo_id uuid,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plants_owner_space ON plants(user_id,space_id);
CREATE TABLE plant_space_history (
 id uuid PRIMARY KEY,plant_id uuid NOT NULL REFERENCES plants ON DELETE CASCADE,space_id uuid NOT NULL REFERENCES spaces,
 moved_in_at timestamptz NOT NULL,moved_out_at timestamptz,CHECK(moved_out_at IS NULL OR moved_out_at >= moved_in_at)
);
CREATE UNIQUE INDEX one_current_space ON plant_space_history(plant_id) WHERE moved_out_at IS NULL;
CREATE INDEX history_at_time ON plant_space_history(space_id,moved_in_at,moved_out_at);
CREATE TABLE measurement_types (
 id uuid PRIMARY KEY,user_id uuid REFERENCES users ON DELETE CASCADE,key text NOT NULL,label text NOT NULL,unit text NOT NULL DEFAULT '',
 data_type text NOT NULL CHECK(data_type IN ('numeric','boolean','event')),is_system boolean NOT NULL DEFAULT false,
 CHECK((is_system AND user_id IS NULL) OR (NOT is_system AND user_id IS NOT NULL)),UNIQUE(id,data_type)
);
CREATE UNIQUE INDEX system_type_key ON measurement_types(key) WHERE user_id IS NULL;
CREATE UNIQUE INDEX owner_type_key ON measurement_types(user_id,key) WHERE user_id IS NOT NULL;
CREATE TABLE integrations (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,provider text NOT NULL DEFAULT 'tuya',region text NOT NULL,
 credentials_encrypted text NOT NULL,version uuid NOT NULL,last_poll_at timestamptz,last_success_at timestamptz,last_error text,
 connected_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,provider)
);
CREATE TABLE sensors (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,name text NOT NULL,provider text NOT NULL DEFAULT 'tuya',external_id text NOT NULL,
 measurement_type_id uuid NOT NULL REFERENCES measurement_types,status_code text NOT NULL,scale integer NOT NULL DEFAULT 0 CHECK(scale BETWEEN 0 AND 9),
 plant_id uuid REFERENCES plants ON DELETE CASCADE,space_id uuid REFERENCES spaces,is_active boolean NOT NULL DEFAULT true,
 version uuid NOT NULL,deleted_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((plant_id IS NOT NULL)::integer + (space_id IS NOT NULL)::integer = 1)
);
CREATE INDEX sensors_owner ON sensors(user_id);
CREATE TABLE sensor_readings (
 id uuid PRIMARY KEY,sensor_id uuid NOT NULL REFERENCES sensors ON DELETE CASCADE,value double precision NOT NULL,raw_payload jsonb NOT NULL,
 recorded_at timestamptz NOT NULL,target_type text NOT NULL,target_id uuid NOT NULL,ingestion_key text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(sensor_id,ingestion_key)
);
CREATE TABLE plant_measurements (
 id uuid PRIMARY KEY,plant_id uuid NOT NULL REFERENCES plants ON DELETE CASCADE,measurement_type_id uuid NOT NULL,
 data_type text NOT NULL,numeric_value double precision,boolean_value boolean,source text NOT NULL CHECK(source IN ('manual','sensor')),
 sensor_reading_id uuid REFERENCES sensor_readings ON DELETE SET NULL,recorded_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(measurement_type_id,data_type) REFERENCES measurement_types(id,data_type),
 CHECK((data_type='numeric' AND numeric_value IS NOT NULL AND boolean_value IS NULL) OR
 (data_type='boolean' AND boolean_value IS NOT NULL AND numeric_value IS NULL) OR
 (data_type='event' AND numeric_value IS NULL AND boolean_value IS NULL)),UNIQUE(sensor_reading_id,plant_id)
);
CREATE INDEX measurements_history ON plant_measurements(plant_id,measurement_type_id,recorded_at DESC);
CREATE TABLE plant_photos (
 id uuid PRIMARY KEY,plant_id uuid NOT NULL REFERENCES plants ON DELETE CASCADE,path text NOT NULL,thumbnail_path text NOT NULL,
 caption text NOT NULL DEFAULT '',taken_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE plants ADD CONSTRAINT main_photo_reference FOREIGN KEY(main_photo_id) REFERENCES plant_photos ON DELETE SET NULL;
CREATE TABLE plant_comments (
 id uuid PRIMARY KEY,plant_id uuid NOT NULL REFERENCES plants ON DELETE CASCADE,content text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE alerts (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,name text NOT NULL,measurement_type_id uuid NOT NULL REFERENCES measurement_types,
 plant_id uuid REFERENCES plants ON DELETE CASCADE,space_id uuid REFERENCES spaces,condition text NOT NULL CHECK(condition IN ('lt','lte','gt','gte','eq')),
 threshold_value double precision NOT NULL,is_active boolean NOT NULL DEFAULT true,deleted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((plant_id IS NOT NULL)::integer + (space_id IS NOT NULL)::integer = 1)
);
CREATE TABLE alert_events (
 id uuid PRIMARY KEY,alert_id uuid NOT NULL REFERENCES alerts ON DELETE CASCADE,plant_id uuid NOT NULL REFERENCES plants ON DELETE CASCADE,
 triggered_value double precision NOT NULL,status text NOT NULL CHECK(status IN ('active','resolved')),
 triggered_at timestamptz NOT NULL,resolved_at timestamptz,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_active_alert ON alert_events(alert_id,plant_id) WHERE status='active';
CREATE TABLE alert_states (
 alert_id uuid NOT NULL REFERENCES alerts ON DELETE CASCADE,plant_id uuid NOT NULL REFERENCES plants ON DELETE CASCADE,
 recorded_at timestamptz NOT NULL,measurement_id uuid NOT NULL,PRIMARY KEY(alert_id,plant_id)
);
CREATE TABLE settings (user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,value jsonb NOT NULL DEFAULT '{}');
CREATE TABLE file_cleanup (path text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now());
`);
  const types = [
    ['watering', 'Watering', '', 'event'],
    ['weight', 'Weight', 'g', 'numeric'],
    ['height', 'Height', 'cm', 'numeric'],
    ['soil_humidity', 'Soil humidity', '%', 'numeric'],
    ['air_humidity', 'Air humidity', '%', 'numeric'],
    ['temperature', 'Temperature', '°C', 'numeric'],
    ['light', 'Light', 'lux', 'numeric'],
  ];
  await db('measurement_types').insert(
    types.map(([key, label, unit, data_type]) => ({
      id: crypto.randomUUID(),
      key,
      label,
      unit,
      data_type,
      is_system: true,
    })),
  );
}
export async function down(db: Knex) {
  await db.raw(
    'DROP TABLE IF EXISTS file_cleanup,settings,alert_states,alert_events,alerts,plant_comments,plant_photos,plant_measurements,sensor_readings,sensors,integrations,measurement_types,plant_space_history,plants,spaces,refresh_sessions,users CASCADE',
  );
}
