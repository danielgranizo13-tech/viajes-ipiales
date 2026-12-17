const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { DatabaseSync } = require('node:sqlite');
const express = require('express');

async function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const app = express();
  app.use(express.json());
  require('./trips.cjs')(app, db, (req, res, next) =>
    req.get('x-test-role') === 'admin' ? next() : res.sendStatus(403));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return async (path = '', body, status = 200, admin = true) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/trips${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', 'x-test-role': admin ? 'admin' : 'guest' },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    assert.equal(response.status, status, text);
    return status === 403 ? null : JSON.parse(text);
  };
}

test('empty private schedule; all endpoints require admin', async t => {
  const call = await setup(t);
  for (const [path, body] of [[''], ['', {}], ['/1'], ['/1/events', {}]])
    await call(path, body, 403, false);
  assert.deepEqual(await call(), []);
});

const input = { plate: 'abc-123', driver: 'Ana Test', route: 'A - B', client: 'Cliente',
  cargo: 'Carga', departureAt: '2027-01-01T08:00:00-05:00' };

test('schedule, list and inspect a trip; prevent active double assignments', async t => {
  const call = await setup(t);
  const trip = await call('', input, 201);
  assert.equal(trip.stage, 'PROGRAMADO');
  assert.equal(trip.plate, 'ABC123');
  assert.equal(trip.departureAt, '2027-01-01T13:00:00.000Z');
  await call('', { ...input, plate: 'ABC123', driver: 'Otro' }, 409);
  await call('', { ...input, plate: 'DEF456', driver: ' ana  TEST ' }, 409);
  assert.deepEqual((await call()).map(row => row.id), [trip.id]);
  const detail = await call('/' + trip.id);
  assert.deepEqual(detail.events.map(event => event.stage), ['PROGRAMADO']);
  await call('/999', undefined, 404);
});

test('only consecutive stages, with history and release on completion', async t => {
  const call = await setup(t);
  const { id } = await call('', input, 201);
  const path = `/${id}/events`;
  const stages = ['CARGANDO','EN_RUTA','DESCARGANDO','RETORNANDO','DESCANSO','DISPONIBLE'];
  await call(path, {stage:'DISPONIBLE', note:'Prueba'}, 409);
  await call(path, {stage:'CARGANDO', note:' '}, 400);
  for (const stage of stages) {
    const updated = await call(path, { stage, note: 'Nota' });
    assert.equal(updated.stage, stage);
    assert.equal(updated.events.at(-1).note, 'Nota');
  }
  await call(path, {stage:'CARGANDO', note:'Prueba'}, 409);
  await call('', input, 201);
  assert.deepEqual((await call('/' + id)).events.map(e => e.stage), ['PROGRAMADO', ...stages]);
});

test('reject missing, malformed or server-controlled fields before insertion', async t => {
  const call = await setup(t);
  for (const invalid of [{plate:'---'}, {driver:' '}, {route:''}, {client:''}, {cargo:''},
    {departureAt:'2027-02-30T08:00:00Z'}, {stage:'DISPONIBLE'}])
    await call('', {...input, ...invalid}, 400);
  assert.deepEqual(await call(), []);
});
