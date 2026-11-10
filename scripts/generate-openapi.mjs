import { writeFileSync } from 'node:fs';
import { z } from 'zod';
import * as c from '@plant-manager/contracts';
const schemas = {};
for (const [name, schema] of Object.entries({
  Credentials: c.credentials,
  Registration: c.registration,
  SpaceInput: c.spaceInput,
  SpacePatch: c.spacePatch,
  PlantInput: c.plantInput,
  PlantPatch: c.plantPatch,
  MeasurementInput: c.measurementInput,
  MeasurementTypeInput: c.measurementTypeInput,
  CommentInput: c.commentInput,
  AlertInput: c.alertInput,
  SensorInput: c.sensorInput,
  IntegrationInput: c.integrationInput,
})) {
  const json = z.toJSONSchema(schema, { io: 'input' });
  delete json.$schema;
  schemas[name] = json;
}
const uuid = { type: 'string', format: 'uuid' },
  timestamp = { type: 'string', format: 'date-time' };
const entity = (properties) => ({ type: 'object', properties: { id: uuid, ...properties } });
schemas.Error = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message'],
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        fields: {
          type: 'object',
          additionalProperties: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};
schemas.User = entity({ name: { type: 'string' }, email: { type: 'string', format: 'email' } });
schemas.Space = entity({
  ...schemas.SpaceInput.properties,
  created_at: timestamp,
  updated_at: timestamp,
  plant_count: { type: 'integer' },
  has_alert: { type: 'boolean' },
});
schemas.Plant = entity({
  ...schemas.PlantInput.properties,
  main_photo_id: { oneOf: [uuid, { type: 'null' }] },
  main_photo_url: { type: ['string', 'null'] },
  space_name: { type: 'string' },
  has_alert: { type: 'boolean' },
  created_at: timestamp,
  updated_at: timestamp,
  latest_measurements: { type: 'array', items: { $ref: '#/components/schemas/Measurement' } },
});
schemas.Measurement = entity({
  ...schemas.MeasurementInput.properties,
  plant_id: uuid,
  data_type: { enum: ['numeric', 'boolean', 'event'] },
  source: { enum: ['manual', 'sensor'] },
  label: { type: 'string' },
  unit: { type: 'string' },
  created_at: timestamp,
});
schemas.MeasurementType = entity({
  ...schemas.MeasurementTypeInput.properties,
  is_system: { type: 'boolean' },
  user_id: { oneOf: [uuid, { type: 'null' }] },
});
schemas.Photo = entity({
  plant_id: uuid,
  url: { type: 'string' },
  thumbnail_url: { type: 'string' },
  caption: { type: 'string' },
  taken_at: timestamp,
  created_at: timestamp,
});
schemas.Comment = entity({
  plant_id: uuid,
  content: { type: 'string' },
  created_at: timestamp,
  updated_at: timestamp,
});
schemas.SpaceHistory = entity({
  plant_id: uuid,
  space_id: uuid,
  space_name: { type: 'string' },
  moved_in_at: timestamp,
  moved_out_at: { oneOf: [timestamp, { type: 'null' }] },
});
schemas.Alert = entity({ ...schemas.AlertInput.properties });
schemas.Sensor = entity({
  ...schemas.SensorInput.properties,
  version: uuid,
  latest_reading: { $ref: '#/components/schemas/Reading' },
});
schemas.Reading = entity({
  sensor_id: uuid,
  value: { type: 'number' },
  recorded_at: timestamp,
  target_type: { enum: ['plant', 'space'] },
  target_id: uuid,
  raw_payload: {},
  ingestion_key: { type: 'string' },
});
schemas.AlertEvent = entity({
  alert_id: uuid,
  plant_id: uuid,
  alert_name: { type: 'string' },
  plant_title: { type: 'string' },
  triggered_value: { type: 'number' },
  status: { enum: ['active', 'resolved'] },
  triggered_at: timestamp,
  resolved_at: { oneOf: [timestamp, { type: 'null' }] },
});
schemas.Settings = {
  type: 'object',
  required: ['theme'],
  properties: { theme: { enum: ['light', 'dark', 'system'] } },
};
schemas.ProfileInput = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    email: { type: 'string', format: 'email' },
    current_password: { type: 'string' },
    new_password: { type: 'string', minLength: 10 },
  },
};
schemas.MoveInput = { type: 'object', required: ['space_id'], properties: { space_id: uuid } };
schemas.ChartPoint = {
  type: 'object',
  properties: {
    plant_id: uuid,
    plant_title: { type: 'string' },
    measurement_type_id: uuid,
    label: { type: 'string' },
    unit: { type: 'string' },
    bucket: timestamp,
    average: { type: 'number' },
    minimum: { type: 'number' },
    maximum: { type: 'number' },
    count: { type: 'integer' },
  },
};
schemas.Charts = {
  type: 'object',
  properties: {
    from: timestamp,
    to: timestamp,
    granularity: { enum: ['hour', 'day'] },
    points: { type: 'array', items: { $ref: '#/components/schemas/ChartPoint' } },
    events: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: uuid,
          plant_id: uuid,
          plant_title: { type: 'string' },
          label: { type: 'string' },
          at: timestamp,
        },
      },
    },
  },
};
schemas.Summary = {
  type: 'object',
  properties: {
    plants: { type: 'integer' },
    spaces: { type: 'integer' },
    sensors: { type: 'integer' },
    active_alerts: { type: 'integer' },
    recent_activity: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: uuid,
          plant_id: uuid,
          plant_title: { type: 'string' },
          title: { type: 'string' },
          at: timestamp,
          kind: { enum: ['measurement', 'comment', 'photo'] },
        },
      },
    },
  },
};
schemas.IntegrationStatus = {
  type: 'object',
  properties: {
    connected: { type: 'boolean' },
    region: { type: 'string' },
    connected_at: timestamp,
    last_poll_at: { oneOf: [timestamp, { type: 'null' }] },
    last_success_at: { oneOf: [timestamp, { type: 'null' }] },
    last_error: { type: ['string', 'null'] },
  },
};
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const paths = {};
const param = (name, schema = { type: 'string' }) => ({ name, in: 'query', schema });
function operation(
  path,
  method,
  summary,
  {
    input,
    output,
    status = 200,
    list = false,
    publicRoute = false,
    query = [],
    multipart = false,
  } = {},
) {
  const parameters = [...path.matchAll(/\{(\w+)\}/g)].map((m) => ({
    name: m[1],
    in: 'path',
    required: true,
    schema: m[1] === 'deviceId' ? { type: 'string' } : uuid,
  }));
  if (list)
    parameters.push(
      param('page', { type: 'integer', minimum: 1, default: 1 }),
      param('page_size', { type: 'integer', minimum: 1, maximum: 200, default: 50 }),
    );
  parameters.push(...query);
  let result = output ? ref(output) : { type: 'object' };
  if (list)
    result = {
      type: 'object',
      required: ['items', 'page', 'page_size', 'total'],
      properties: {
        items: { type: 'array', items: result },
        page: { type: 'integer' },
        page_size: { type: 'integer' },
        total: { type: 'integer' },
      },
    };
  const responses = {
    [status]:
      status === 204
        ? { description: 'Removed successfully' }
        : { description: 'Success', content: { 'application/json': { schema: result } } },
  };
  for (const code of [400, 401, 403, 404, 409, 413, 429, 502, 503])
    responses[code] = {
      description: {
        400: 'Validation failure',
        401: 'Sign in required',
        403: 'Registration closed, forbidden origin or invalid CSRF token',
        404: 'Resource not found or not owned',
        409: 'Duplicate record or occupied space',
        413: 'Upload too large',
        429: 'Rate limited',
        502: 'Tuya provider error',
        503: 'Dependency unavailable',
      }[code],
      content: { 'application/json': { schema: ref('Error') } },
    };
  const value = {
    summary,
    operationId: method + '_' + path.replace(/[^a-zA-Z0-9]/g, '_'),
    tags: [path.split('/')[1]],
    parameters,
    responses,
    security: publicRoute
      ? method === 'get'
        ? []
        : [{ csrfToken: [] }]
      : [method === 'get' ? { accessCookie: [] } : { accessCookie: [], csrfToken: [] }],
  };
  if (input)
    value.requestBody = {
      required: true,
      content: {
        [multipart ? 'multipart/form-data' : 'application/json']: {
          schema: typeof input === 'string' ? ref(input) : input,
        },
      },
    };
  paths[path] ??= {};
  paths[path][method] = value;
}
operation('/health', 'get', 'Database health', { publicRoute: true });
operation('/auth/status', 'get', 'Registration availability and CSRF token', { publicRoute: true });
operation('/auth/register', 'post', 'Register first or explicitly permitted account', {
  input: 'Registration',
  output: 'User',
  status: 201,
  publicRoute: true,
});
operation('/auth/login', 'post', 'Sign in and set session cookies', {
  input: 'Credentials',
  output: 'User',
  publicRoute: true,
});
operation('/auth/refresh', 'post', 'Rotate refresh token and renew access cookie', {
  publicRoute: true,
});
paths['/auth/refresh'].post.security = [{ refreshCookie: [], csrfToken: [] }];
operation('/auth/logout', 'post', 'Revoke current session and clear cookies', {
  status: 204,
  publicRoute: true,
});
operation('/users/me', 'get', 'Current account', { output: 'User' });
operation('/users/me', 'patch', 'Update profile or password', {
  input: 'ProfileInput',
  output: 'User',
});
for (const [route, type, input] of [
  ['spaces', 'Space', 'SpaceInput'],
  ['plants', 'Plant', 'PlantInput'],
  ['sensors', 'Sensor', 'SensorInput'],
  ['alerts', 'Alert', 'AlertInput'],
]) {
  operation('/' + route, 'get', 'List owned ' + route, {
    output: type,
    list: true,
    query: route === 'plants' ? [param('space_id', uuid)] : [],
  });
  operation('/' + route, 'post', 'Create ' + type.toLowerCase(), {
    input,
    output: type,
    status: 201,
  });
  operation('/' + route + '/{id}', 'get', 'Get owned ' + type.toLowerCase(), { output: type });
  const patch =
    route === 'plants'
      ? 'PlantPatch'
      : route === 'spaces'
        ? 'SpacePatch'
        : { ...schemas[input], required: [], properties: schemas[input].properties };
  operation('/' + route + '/{id}', 'patch', 'Edit ' + type.toLowerCase(), {
    input: patch,
    output: type,
  });
  operation('/' + route + '/{id}', 'delete', 'Remove ' + type.toLowerCase(), { status: 204 });
}
operation('/spaces/{id}/plants', 'get', 'List current plants in space', {
  output: 'Plant',
  list: true,
});
operation('/plants/{id}/move', 'post', 'Move plant atomically', {
  input: 'MoveInput',
  output: 'Plant',
});
operation('/plants/{id}/space-history', 'get', 'Plant location history', {
  output: 'SpaceHistory',
  list: true,
});
operation('/measurement-types', 'get', 'System and owned custom types', {
  output: 'MeasurementType',
  list: true,
});
operation('/measurement-types', 'post', 'Create custom type', {
  input: 'MeasurementTypeInput',
  output: 'MeasurementType',
  status: 201,
});
operation('/plants/{id}/measurements', 'get', 'Measurement history', {
  output: 'Measurement',
  list: true,
  query: [param('type', uuid), param('from', timestamp), param('to', timestamp)],
});
operation('/plants/{id}/measurements', 'post', 'Record typed manual observation', {
  input: 'MeasurementInput',
  output: 'Measurement',
  status: 201,
});
operation(
  '/plants/{id}/measurements/{measurementId}',
  'delete',
  'Remove observation and reconcile alert state',
  { status: 204 },
);
operation('/plants/{id}/photos', 'get', 'Plant photo gallery', { output: 'Photo', list: true });
operation('/plants/{id}/photos', 'post', 'Decode and upload a photo', {
  input: {
    type: 'object',
    required: ['file'],
    properties: {
      file: { type: 'string', format: 'binary' },
      caption: { type: 'string', maxLength: 2000 },
      taken_at: timestamp,
    },
  },
  output: 'Photo',
  status: 201,
  multipart: true,
});
operation('/plants/{id}/photos/{photoId}', 'delete', 'Remove photo and derivatives', {
  status: 204,
});
operation('/plants/{id}/comments', 'get', 'Plant journal', { output: 'Comment', list: true });
operation('/plants/{id}/comments', 'post', 'Add journal comment', {
  input: 'CommentInput',
  output: 'Comment',
  status: 201,
});
operation('/plants/{id}/comments/{commentId}', 'patch', 'Edit comment', {
  input: 'CommentInput',
  output: 'Comment',
});
operation('/plants/{id}/comments/{commentId}', 'delete', 'Remove comment', { status: 204 });
operation('/sensors/{id}/readings', 'get', 'Raw sensor history', { output: 'Reading', list: true });
operation('/alerts/events', 'get', 'Owned alert event history', {
  output: 'AlertEvent',
  list: true,
  query: [param('status', { enum: ['active', 'resolved'] })],
});
operation('/alerts/events/{id}/resolve', 'patch', 'Manually resolve active occurrence');
operation('/integrations/tuya', 'get', 'Tuya connection and polling health', {
  output: 'IntegrationStatus',
});
operation('/integrations/tuya/connect', 'post', 'Validate and encrypt Tuya project credentials', {
  input: 'IntegrationInput',
  output: 'IntegrationStatus',
});
operation('/integrations/tuya/disconnect', 'delete', 'Delete credentials and stop polling', {
  status: 204,
});
operation('/integrations/tuya/devices', 'get', 'Discover linked-account devices');
operation(
  '/integrations/tuya/devices/{deviceId}/specification',
  'get',
  'Numeric data-point metadata for an authorized device',
);
operation('/monitoring/charts', 'get', 'UTC hour/day aggregates and care/photo markers', {
  output: 'Charts',
  query: [
    param('plant_id', { type: 'string', description: 'Comma-separated UUIDs, maximum 20' }),
    param('space_id', uuid),
    param('measurement_type', uuid),
    param('from', timestamp),
    param('to', timestamp),
    param('granularity', { enum: ['hour', 'day'], default: 'day' }),
  ],
});
operation('/dashboard/summary', 'get', 'Counts and recent activity', { output: 'Summary' });
operation('/settings', 'get', 'Account preferences', { output: 'Settings' });
operation('/settings', 'patch', 'Save account preferences', {
  input: 'Settings',
  output: 'Settings',
});
paths['/static/photos/{id}'] = {
  get: {
    summary: 'Authenticated image or thumbnail',
    parameters: [
      { name: 'id', in: 'path', required: true, schema: uuid },
      param('size', { enum: ['thumbnail'] }),
    ],
    servers: [{ url: '/' }],
    security: [{ accessCookie: [] }],
    responses: {
      200: {
        description: 'Private WebP image',
        content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } },
      },
      401: { description: 'Sign in required' },
      404: { description: 'Image not found or not owned' },
    },
  },
};
const spec = {
  openapi: '3.1.0',
  info: {
    title: 'Plant Manager API',
    version: '1.0.0',
    description:
      'Self-hosted plant care API. Use /auth/status to obtain the signed CSRF cookie/token before mutations. Dates are UTC ISO 8601. Cookie sessions are rotated through /auth/refresh.',
  },
  servers: [{ url: '/api' }],
  paths,
  components: {
    schemas,
    securitySchemes: {
      accessCookie: { type: 'apiKey', in: 'cookie', name: 'pm_access' },
      refreshCookie: { type: 'apiKey', in: 'cookie', name: 'pm_refresh' },
      csrfToken: { type: 'apiKey', in: 'header', name: 'X-CSRF-Token' },
    },
  },
};
writeFileSync(
  new URL('../doccs/openapi.json', import.meta.url),
  JSON.stringify(spec, null, 2) + '\n',
);
console.log(`Documented ${Object.keys(paths).length} API paths.`);
