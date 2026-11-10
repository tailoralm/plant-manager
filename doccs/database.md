# Database

Knex migrations create PostgreSQL tables with UUID keys, timezone-aware timestamps, indexes and foreign keys. Application queries always include the owning account.

| Entity              | Relationships and purpose                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| users               | Account profile and password hash                                                                             |
| refresh_sessions    | Hashed rotated refresh token, expiry, revocation and user                                                     |
| spaces              | Owned location, optional description and archived timestamp                                                   |
| plants              | Owned plant, required title/description, species, current space and main photo                                |
| plant_space_history | Plant/space half-open intervals; one current interval per plant                                               |
| measurement_types   | Seeded global types or owned custom types; key, label, unit and numeric/boolean/event discriminator           |
| plant_measurements  | Plant/type/value/source/observation time and optional raw reading reference                                   |
| plant_photos        | Plant, generated original and thumbnail paths, caption and taken time                                         |
| plant_comments      | Plant journal text and timestamps                                                                             |
| integrations        | One Tuya connection per owner, encrypted credentials/tokens and polling status                                |
| sensors             | Owned numeric type, device/data-point mapping, scale, exactly one plant/space target and active/deleted state |
| sensor_readings     | Raw payload, mapped value, observation time, target snapshot and unique ingestion key                         |
| alerts              | Owned numeric condition, threshold and exactly one plant/space target                                         |
| alert_events        | Alert/plant occurrence, triggering value, status and resolution time                                          |
| alert_states        | Latest processed observation per alert/plant; prevents historical reads from changing current state           |
| settings            | Account key/value preferences                                                                                 |
| file_cleanup        | Durable file deletion queue for crash-safe cleanup                                                            |

Numeric and boolean measurement columns are mutually exclusive. Events have neither. A stored discriminator and check constraint enforce this independently of API validation. Sensor fan-out uniqueness is `(sensor_reading_id, plant_id)`. Active alert events are unique per rule/plant. Global and per-user measurement keys have separate unique indexes.

Space deletion is archival to preserve location history. Plant deletion cascades plant-owned records after queuing file cleanup. Sensor/rule deletion archives configuration and resolves active rule events; history remains. The source plan's raw-reading relationship is corrected to one-to-many.

## Location boundary

A plant belongs to space S at time T exactly when `moved_in_at <= T AND (moved_out_at IS NULL OR T < moved_out_at)`. At a move timestamp it belongs to the destination. This also governs historical space chart filters and space alert applicability.

Chart buckets are UTC hour/day boundaries; labels are converted by the browser. Numeric aggregates expose average/minimum/maximum/count per plant, type and bucket. Units and boolean/event series are never mixed.
