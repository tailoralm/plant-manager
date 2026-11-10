# Requirements and acceptance

## Product

Plant Manager serves people caring for plants at home, primarily on a phone connected to their home server. Each account owns separate data. A **space** is a physical location; a **plant** belongs to one current space. **Measurements** are numeric readings, boolean observations, or events. A **sensor** maps one numeric Tuya data point to a plant or space. An **alert** is a numeric condition; an **alert event** is one occurrence for one plant.

## Delivery checklist

The delivery verification document records the actual checks performed. The following requirements must be implemented across all six phases:

- [x] Core: first-account setup, closed-by-default registration, login, refresh, logout, profile and password changes.
- [x] Core: owned spaces and plants, editing, deletion safeguards, atomic moves and space history.
- [x] Records: built-in and custom measurement types; typed manual measurements and deletion.
- [x] Records: validated local photos, responsive images, main photo selection and gallery viewer.
- [x] Records: comment creation, editing and deletion.
- [x] Monitoring: plant/space/type/date filters, multiple series, hourly/daily aggregation and event markers.
- [x] Alerts: five comparisons, plant/space targeting, toggles, history, deduplication, automatic and manual resolution.
- [x] Sensors: encrypted Tuya configuration, real device discovery and polling, data-point scaling, sensor CRUD and reading history.
- [x] Dashboard: active alerts, counts, recent activity and quick measurement entry.
- [x] Settings: light/dark/system preference and custom measurement management.
- [x] Delivery: responsive and accessible pages, persistent Compose deployment, tests, backup and restoration instructions.

## Business rules

All identifiers are UUIDs. Times are UTC in storage and ISO 8601 in the API; the browser displays local time. History lists are paginated. Plant creation starts its location history. Moving closes the previous half-open interval and opens the next in one transaction. Space reading fan-out uses membership at observation time, never current membership alone.

One reading can create many plant measurements. Polling retries must not create duplicate readings or measurements. Numeric and boolean values are separate database columns; event values are null. Invalid values are rejected. Numeric alerts have one active event per alert/plant. Healthy readings resolve active events; manual resolution permits retriggering on a later unhealthy reading. Older observations do not replace current alert state.

An occupied space cannot be deleted. Removed spaces with historical references are archived. Plant deletion removes dependent journals and schedules photo cleanup. Deleting sensors or alert rules retains their historical records, hidden from the configuration lists.

## Boundaries

No public hosting, webhooks, push/email notification, offline synchronization or email password recovery. Tuya hardware and account validation require user-supplied credentials later. Demo data is opt-in. Unit labels belong to measurement types; automatic unit conversion is outside this release.
