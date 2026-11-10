# Tuya integration

## Setup

Create a Tuya Cloud Development project, choose its data center, enable token and Smart Home device APIs, and link the Smart Life/Tuya app account containing your sensors. Record the project Access ID, Access Secret, and linked app user UID. Do not use the app password. Enter these in Settings → Sensors and integrations. Region must match the project; the server only uses predefined official regional hosts.

The adapter implements HMAC-SHA256 canonical signing, access-token acquisition and renewal, device discovery by linked UID and device-status reads. Official references: [signing](https://developer.tuya.com/en/docs/iot/new-singnature?id=Kbw0q34cs2e5g), [device APIs](https://developer.tuya.com/en/docs/iot/authentication-user-package?id=Kdjhfzvkrkkm3), and [status payload](https://developer.tuya.com/en/docs/archived-documents/2169b22ef1?id=Kd9d5gflfoav8).

## Sensor mapping

One sensor configuration maps a device status code to one numeric measurement type and either a plant or a space. Multiple codes on one device can have separate mappings. Use discovered device metadata to choose a code; manual IDs/codes are also supported. `scale=1` maps raw 234 to 23.4; scale 0 leaves it unchanged. Confirm unit and scale against the device specification. Non-numeric statuses are not ingested as numeric values.

Polling defaults to five minutes and works without exposing a home-server callback URL. Requests are grouped by device and repeat safely on transient errors. Each observation preserves its observation timestamp and target snapshot. Space fan-out uses location history. Offline devices do not produce invented readings. UI status shows the latest received observation and polling failures; missing credentials are a disconnected state.

Disconnecting deletes credentials and stops future polling while retaining sensor/plant history. Reconnecting does not import historical cloud data. Older queued work is rejected if the integration or sensor assignment no longer matches its captured version.

## Validation boundary

Automated tests use deterministic provider fixtures and verify request signatures, token renewal, discovery, status parsing and scaling. No live account or hardware is bundled. After entering credentials, validate discovery, create a mapping, wait for a successful poll and compare the displayed value with the device/app. Service availability, project permissions, quota and device-specific data points depend on the Tuya account.
