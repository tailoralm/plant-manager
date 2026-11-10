import { z } from 'zod';
export const id = z.uuid();
export const text = z.string().trim().min(1).max(200);
export const date = z.iso.datetime({ offset: true });
export const dataType = z.enum(['numeric', 'boolean', 'event']);
export const target = { target_type: z.enum(['plant', 'space']), target_id: id };
export const credentials = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  password: z.string().min(10).max(200),
});
export const registration = credentials.extend({ name: text });
export const spaceInput = z.object({ name: text, description: z.string().max(5000).default('') });
export const plantInput = z.object({
  title: text,
  description: z.string().trim().min(1).max(10000),
  species: z.string().max(200).default(''),
  space_id: id,
});
export const plantPatch = plantInput
  .omit({ space_id: true })
  .partial()
  .extend({ species: z.string().max(200).optional(), main_photo_id: id.nullable().optional() });
export const spacePatch = z.object({
  name: text.optional(),
  description: z.string().max(5000).optional(),
});
export const measurementInput = z.object({
  measurement_type_id: id,
  value: z.union([z.number().finite(), z.boolean(), z.null()]),
  recorded_at: date.optional(),
});
export const measurementTypeInput = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,49}$/),
  label: text,
  unit: z.string().max(30).default(''),
  data_type: dataType,
});
export const commentInput = z.object({ content: z.string().trim().min(1).max(10000) });
export const alertInput = z.object({
  name: text,
  measurement_type_id: id,
  ...target,
  condition: z.enum(['lt', 'lte', 'gt', 'gte', 'eq']),
  threshold_value: z.number().finite(),
  is_active: z.boolean().default(true),
});
export const sensorInput = z.object({
  name: text,
  external_id: z.string().trim().min(1).max(200),
  measurement_type_id: id,
  ...target,
  status_code: z
    .string()
    .regex(/^[a-zA-Z0-9_]+$/)
    .max(100),
  scale: z.number().int().min(0).max(9).default(0),
  is_active: z.boolean().default(true),
});
export const integrationInput = z.object({
  region: z.enum(['eu', 'eu-west', 'us', 'us-east', 'cn', 'in']),
  client_id: text,
  client_secret: z.string().min(1).max(500),
  uid: text,
});
export type MeasurementValue = number | boolean | null;
export type Target = z.infer<z.ZodObject<typeof target>>;
export type PlantInput = z.infer<typeof plantInput>;
export type AlertInput = z.infer<typeof alertInput>;
export interface Page<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
}
export interface ApiError {
  error: { code: string; message: string; fields?: Record<string, string[]> };
}
export interface User {
  id: string;
  name: string;
  email: string;
}
