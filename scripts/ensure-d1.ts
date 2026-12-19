/**
 * Makes sure the dev D1 database exists, and prints its id (#357 AC1, #391).
 *
 *     node scripts/ensure-d1.ts <database-name> <location>
 *
 * The deploy finds the database by name and binds it by the id printed here,
 * so no id is ever copied in by hand and a recreated database is found again.
 */
import { execFileSync } from 'node:child_process';

/** Runs `cf <args>` and returns what it printed on stdout: JSON alone. */
export type Cf = (args: readonly string[]) => string;

/** The real `cf`. A failure throws, its own error already on stderr. */
const cfCli: Cf = (args) =>
  execFileSync('npx', ['--no', 'cf', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });

/** The primary locations D1 accepts as a hint (`cf d1 create --help`). */
const LOCATIONS = ['weur', 'eeur', 'apac', 'oc', 'wnam', 'enam'] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function fromJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** A field of a JSON object, or undefined. */
const field = (value: unknown, name: string): unknown =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[name]
    : undefined;

/** The id of the one database named exactly `name`; undefined when none is. */
function findDatabase(name: string, cf: Cf): string | undefined {
  // `--name` searches, so a longer name can come back with the one asked for.
  const output = cf(['d1', 'list', '--name', name, '--per-page', '100']);
  const listed = fromJson(output);
  if (!Array.isArray(listed))
    throw new Error(`cf d1 list printed no JSON list: ${output}`);
  const ids = listed
    .filter((entry: unknown) => field(entry, 'name') === name)
    .map((entry: unknown) => field(entry, 'uuid'));
  if (ids.length > 1)
    throw new Error(
      `${String(ids.length)} D1 databases are named ${name} (${ids.map(String).join(', ')}): delete the one not in use`,
    );
  if (ids.length === 0) return undefined;
  const [id] = ids;
  if (typeof id !== 'string' || !UUID.test(id))
    throw new Error(`cf d1 list printed ${name} with no id`);
  return id;
}

/**
 * The id of the database `name`, created at `location` when it is missing. A
 * location is only a hint and a database never moves, so a create succeeds
 * only when Cloudflare reports the region asked for. A database that already
 * exists is taken as found.
 */
export function ensureDatabase(name: string, location: string, cf: Cf): string {
  if (!(LOCATIONS as readonly string[]).includes(location))
    throw new Error(
      `${location} is not a D1 location (${LOCATIONS.join(', ')})`,
    );
  const found = findDatabase(name, cf);
  if (found !== undefined) return found;
  const create = ['d1', 'create', '--name', name];
  const made = cf([...create, '--primary-location-hint', location]);
  const region = field(fromJson(made), 'created_in_region');
  const wanted = location.toUpperCase();
  if (region !== wanted)
    throw new Error(
      `cf d1 create placed ${name} in region ${String(region)}, not ${wanted}: delete it and deploy again`,
    );
  const id = findDatabase(name, cf);
  if (id === undefined)
    throw new Error(
      `cf d1 create returned, but the list still does not hold ${name}`,
    );
  return id;
}

if (import.meta.main) {
  const [name, location] = process.argv.slice(2);
  if (name === undefined || location === undefined)
    throw new Error(
      'usage: node scripts/ensure-d1.ts <database-name> <location>',
    );
  console.log(ensureDatabase(name, location, cfCli));
}
