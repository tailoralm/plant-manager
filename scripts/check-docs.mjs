import SwaggerParser from '@apidevtools/swagger-parser';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const spec = await SwaggerParser.validate('doccs/openapi.json');
for (const file of [
  'README.md',
  ...readdirSync('doccs')
    .filter((name) => name.endsWith('.md'))
    .map((name) => 'doccs/' + name),
]) {
  for (const match of readFileSync(file, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1].split('#')[0];
    if (!target || /^https?:/.test(target)) continue;
    if (!existsSync(resolve(dirname(file), target)))
      throw new Error(`Broken documentation link in ${file}: ${target}`);
  }
}
console.log(
  `Validated OpenAPI ${spec.openapi}, ${Object.keys(spec.paths).length} paths, and local documentation links.`,
);
