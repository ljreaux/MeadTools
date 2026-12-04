import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const migration = 'apps/web/prisma/migrations/20261202220000_add_bjcp_classification_and_chat/migration.sql';
const activationMigration = 'apps/web/prisma/migrations/20261204053600_enable_bjcp_chat_control_by_default/migration.sql';
const container = `meadtools-bjcp-migrations-${process.pid}`;
function run(cmd, args, input, env = process.env) {
  const r = spawnSync(cmd, args, {cwd: root, input, env, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024});
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(' ')} failed: ${r.stderr}`);
  return r.stdout;
}
const git = (...args) => run('git', args);
const paths = ref => git('ls-tree', '-r', '--name-only', ref, 'apps/web/prisma/migrations').trim().split('\n').filter(x => x.endsWith('/migration.sql')).sort();
const main = paths('origin/main');
const preview = paths('origin/preview');
// A release must not rewrite any migration already present on production's branch.
for (const p of main) {
  assert.ok(preview.includes(p), `Preview removed production migration ${p}`);
  assert.equal(git('show', `origin/main:${p}`), git('show', `origin/preview:${p}`), `Preview rewrites production migration ${p}`);
}
const sql = (db, s) => run('docker', ['exec', '-i', container, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db], s);
const manifest = JSON.parse(await readFile(new URL('../../../packages/bjcp-domain/src/catalog-manifest.json', import.meta.url), 'utf8'));
const quote = s => s === null ? 'NULL' : `'${s.replaceAll("'", "''")}'`;
const rehearsal = await mkdtemp(join(tmpdir(), 'meadtools-bjcp-deploy-'));
async function stage(mode, files, ref) {
  const directory = join(rehearsal, mode);
  await mkdir(join(directory, 'migrations'), {recursive: true});
  await writeFile(join(directory, 'schema.prisma'), await readFile(new URL('../prisma/schema.prisma', import.meta.url), 'utf8'));
  await writeFile(join(directory, 'migrations/migration_lock.toml'), git('show', `${ref}:apps/web/prisma/migrations/migration_lock.toml`));
  for (const path of files) {
    const target = join(directory, path.replace('apps/web/prisma/', ''));
    await mkdir(join(target, '..'), {recursive: true});
    await writeFile(target, git('show', `${ref}:${path}`));
  }
}
function deploy(mode, port) {
  // Override BOTH datasource URLs: Prisma deploy uses directUrl. Never inherit
  // a normal local/hosted database target from the invoking shell or dotenv.
  const url = `postgresql://postgres@127.0.0.1:${port}/${mode}`;
  assert.match(url, /^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/(preview|production_direct|production_upgrade)$/);
  return run(process.execPath, [fileURLToPath(new URL('../../../node_modules/prisma/build/index.js', import.meta.url)), 'migrate', 'deploy', '--schema', join(rehearsal, mode, 'schema.prisma')], undefined, {...process.env, DATABASE_URL: url, DATABASE_DIRECT_URL: url});
}
try {
  run('docker', ['run', '--rm', '-d', '--name', container, '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16']);
  for (let attempt = 0; attempt < 30; attempt++) {
    const ready = spawnSync('docker', ['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']);
    if (ready.status === 0) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  sql('postgres', 'CREATE ROLE anon; CREATE ROLE authenticated;');
  const port=run('docker',['port',container,'5432/tcp']).trim().split(':').at(-1);
  for (const mode of ['preview', 'production_direct', 'production_upgrade']) {
    sql('postgres', `CREATE DATABASE ${mode};`);
    const start = mode === 'preview' ? preview : main;
    const ref = mode === 'preview' ? 'origin/preview' : 'origin/main';
    await stage(mode, start, ref);
    deploy(mode, port);
    if (mode === 'production_upgrade') {
      await stage(mode, preview.filter(x => !main.includes(x)), 'origin/preview');
      deploy(mode, port);
    }
    sql(mode, 'INSERT INTO "bjcp-ingredients" (id,label,value,category) VALUES ' + manifest.map(r => `(${quote(r.id)}::uuid,${quote(r.label)},${quote(r.value)},${quote(r.legacyCategory)})`).join(',') + ';');
    sql(mode, `INSERT INTO "bjcp-ingredients" (id,label,value,category) VALUES ('00000000-0000-4000-8000-000000000001','Unknown fixture','unknown-fixture',NULL);`);
    sql(mode, `UPDATE "bjcp-ingredients" SET label='Renamed fixture' WHERE id=${quote(manifest[0].id)}::uuid;`);
    sql(mode, `INSERT INTO "bjcp-ingredients" (id,label,value,category) VALUES ('00000000-0000-4000-8000-000000000002','Unexpected category fixture','unexpected-fixture','unrecognized legacy category');`);
    sql(mode, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;');
    const before = sql(mode, 'SELECT jsonb_agg(to_jsonb(i) ORDER BY id) FROM "bjcp-ingredients" i;');
    const historicalPricing = sql(mode, `SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM credit_pricing_versions p WHERE model <> 'gpt-6-luna';`);
    const pending = join(rehearsal, mode, migration.replace('apps/web/prisma/', ''));
    await mkdir(join(pending, '..'), {recursive: true});
    await writeFile(pending, await readFile(new URL(`../../../${migration}`, import.meta.url), 'utf8'));
    deploy(mode, port);
    assert.equal(sql(mode, `SELECT count(*) FROM "_prisma_migrations" WHERE migration_name = '20261202220000_add_bjcp_classification_and_chat' AND finished_at IS NOT NULL AND rolled_back_at IS NULL;`).trim(), '1');
    assert.equal(sql(mode, 'SELECT enabled FROM bjcp_chat_control WHERE id = true;').trim(), 'f', 'Original published migration remains default-off');
    const activationPending = join(rehearsal, mode, activationMigration.replace('apps/web/prisma/', ''));
    await mkdir(join(activationPending, '..'), {recursive: true});
    await writeFile(activationPending, await readFile(new URL(`../../../${activationMigration}`, import.meta.url), 'utf8'));
    deploy(mode, port);
    assert.equal(sql(mode, `SELECT count(*) FROM "_prisma_migrations" WHERE migration_name = '20261204053600_enable_bjcp_chat_control_by_default' AND finished_at IS NOT NULL AND rolled_back_at IS NULL;`).trim(), '1');
    assert.equal(sql(mode, 'SELECT enabled FROM bjcp_chat_control WHERE id = true;').trim(), 't', 'Follow-up enables the existing row');
    sql(mode, 'DELETE FROM bjcp_chat_control; INSERT INTO bjcp_chat_control DEFAULT VALUES;');
    assert.equal(sql(mode, 'SELECT enabled FROM bjcp_chat_control WHERE id = true;').trim(), 't', 'New rows default to enabled');
    sql(mode, 'UPDATE bjcp_chat_control SET enabled = false WHERE id = true;');
    assert.match(deploy(mode, port), /No pending migrations to apply/, 'A repeat deployment must not reapply the migration');
    assert.equal(sql(mode, 'SELECT enabled FROM bjcp_chat_control WHERE id = true;').trim(), 'f', 'Repeat deployments preserve an emergency shutoff');
    sql(mode, 'UPDATE bjcp_chat_control SET enabled = true WHERE id = true;');
    assert.equal(sql(mode, 'SELECT jsonb_agg(to_jsonb(i) ORDER BY id) FROM "bjcp-ingredients" i;'), before, 'Legacy catalog changed');
    assert.equal(sql(mode, `SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM credit_pricing_versions p WHERE model <> 'gpt-6-luna';`), historicalPricing, 'Historical model pricing changed');
    assert.deepEqual(JSON.parse(sql(mode, `SELECT json_build_array(uncached_input_picousd_per_million_tokens, cached_input_picousd_per_million_tokens, output_picousd_per_million_tokens) FROM credit_pricing_versions WHERE provider='openai' AND model='gpt-6-luna' AND version='openai-gpt-6-luna-standard-2026-12-03';`)), [100000000000,10000000000,500000000000]);
    assert.equal(sql(mode, 'SELECT count(*) FROM bjcp_ingredient_classifications;').trim(), '484');
    assert.equal(sql(mode, `SELECT count(*) FROM bjcp_ingredient_classifications c JOIN "bjcp-ingredients" i ON c.ingredient_id=i.id WHERE c.edition='2015' AND c.legacy_category IS DISTINCT FROM i.category;`).trim(), '0');
    assert.equal(sql(mode, `SELECT status FROM bjcp_ingredient_classifications WHERE ingredient_id=${quote(manifest[0].id)}::uuid AND edition='2026';`).trim(), 'unknown');
    const actual=JSON.parse(sql(mode,`SELECT jsonb_agg(jsonb_build_object('id',ingredient_id,'status',status,'group',"group",'processKind',process_kind)) FROM bjcp_ingredient_classifications WHERE edition='2026';`));
    const classified=new Map(actual.map(row=>[row.id,row]));
    for(const row of manifest.slice(1)) assert.deepEqual(classified.get(row.id), {id:row.id,status:row.status,group:row.group,processKind:row.processKind}, `Manifest mismatch for ${row.label}`);
    assert.equal(sql(mode, `SELECT count(*) FROM pg_class WHERE relname IN ('bjcp_ingredient_classifications','bjcp_chat_sessions','bjcp_chat_turns','bjcp_rate_buckets','bjcp_chat_control') AND relrowsecurity;`).trim(), '5');
    assert.equal(sql(mode, `SELECT has_table_privilege('anon','bjcp_chat_sessions','SELECT') OR has_table_privilege('authenticated','bjcp_chat_sessions','INSERT');`).trim(), 'f');
    sql(mode, `DO $$ BEGIN
      BEGIN INSERT INTO bjcp_ingredient_classifications (ingredient_id,edition,status,"group",reviewed_at) VALUES ('00000000-0000-4000-8000-000000000001','2026','reviewed','shv',now()); RAISE EXCEPTION 'invalid group accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
      BEGIN INSERT INTO bjcp_ingredient_classifications (ingredient_id,edition,status) VALUES ('00000000-0000-4000-8000-000000000099','2026','unknown'); RAISE EXCEPTION 'invalid FK accepted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
    END $$;`);
    const fixture = spawnSync(process.execPath, ['--conditions=react-server','--import','tsx',fileURLToPath(new URL('./fixtures/bjcp-chat-store.mjs',import.meta.url))], {cwd:root,env:{...process.env,DATABASE_URL:`postgresql://postgres@127.0.0.1:${port}/${mode}`,BJCP_MIGRATION_TEST:'1',TSX_TSCONFIG_PATH:fileURLToPath(new URL('../tsconfig.json',import.meta.url))},encoding:'utf8'});
    if(fixture.status!==0) throw new Error(fixture.stdout+'\n'+fixture.stderr);
    process.stdout.write(fixture.stdout);
    console.log(`${mode}: Prisma deploy/journal/repeat deploy, immutable 2015 rows, 2026 backfill, unknown/renamed rows, constraints and RLS passed.`);
  }
  console.log(`Verified main ${git('rev-parse','--short','origin/main').trim()} and preview ${git('rev-parse','--short','origin/preview').trim()}. Hosted databases were not accessed.`);
} finally {
  spawnSync('docker', ['rm', '-f', container], {stdio: 'ignore'});
  await rm(rehearsal, {recursive: true, force: true});
}
