'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { once } = require('node:events');
const express = require('express');
const base = '/api/public/availability';
const reports = base + '/reports';
function businessDate(offset = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const get = type => Number(parts.find(part => part.type === type).value);
  const date = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + offset));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;
}
const fields = { location: 'Zona de prueba', loadStatus: 'VACIO', available: 'true',
  loadingWhen: 'TODAY', loadingDate: businessDate(), en_planta: 'true', plate: 'test-01', driverName: 'Prueba Uno' };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
function form(changes = {}, bytes = png, type = 'image/png') {
  const data = new FormData();
  const loadingWhen = changes.loadingWhen ?? fields.loadingWhen;
  for (const [key, value] of Object.entries({...fields, loadingDate: businessDate(loadingWhen === 'TOMORROW' ? 1 : 0), ...changes})) data.set(key, value);
  if (bytes) data.set('photo', new Blob([bytes], {type}), 'test');
  return data;
}
async function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const app = express();
  app.use(express.json());
  require('./availability.cjs')(app, db, (req, res, next) =>
    req.get('x-test-admin') === 'yes' ? next() : res.sendStatus(403));
  app.use((err, req, res, next) => res.status(err.status || 500).json({code: err.code, message: err.message}));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function request(path, body, admin = false, expected = 200) {
    const headers = admin ? {'x-test-admin':'yes'} : {};
    if (body !== undefined && !(body instanceof FormData)) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`,
      {method: body === undefined ? 'GET' : 'POST', headers, body});
    assert.equal(res.status, expected, path);
    return res.headers.get('content-type')?.startsWith('image/')
      ? Buffer.from(await res.arrayBuffer()) : res.text().then(s => {try {return JSON.parse(s);} catch {return s;}});
  }
  return {request, db};
}

test('unavailable, invalid fields and rejected uploads leave no rows', async t => {
  const {request} = await fixture(t);
  assert.deepEqual(await request(base, {location:'Test',loadStatus:'LLENO',available:false}), {thankYou:true});
  for (const changes of [{location:' '},{driverName:' '},{plate:'--'},{available:'yes'},
    {loadStatus:'UNKNOWN'},{loadingWhen:'LATER'}]) await request(base, form(changes), false, 400);
  for (const file of [form({}, null), form({}, png, 'image/jpeg'), form({}, png, 'text/plain'),
    form({}, Buffer.from('not an image'))]) await request(base, file, false, 400);
  const bytes = Buffer.alloc(300 * 1024 + 1);
  png.copy(bytes);
  await request(base, form({}, bytes), false, 413);
  assert.deepEqual(await request(reports, undefined, true), []);
  await request(base, form({}, bytes.subarray(0,-1)), false, 201);
});

test('failed database write rolls back photo and position', async t => {
  const {request, db} = await fixture(t);
  db.exec(`CREATE TRIGGER reject_insert AFTER INSERT ON availability BEGIN SELECT RAISE(FAIL, 'test'); END;`);
  await request(base, form(), false, 500);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM availability').get().n, 0);
  db.exec('DROP TRIGGER reject_insert');
  assert.equal((await request(base, form(), false, 201)).turnNumber, 1);
});

test('only called drivers can submit an invoice; completion frees the plate', async t => {
  const {request} = await fixture(t);
  const {id} = await request(base, form(), false, 201);
  const path = `${reports}/${id}`;
  const dispatch = path + '/dispatch-details';
  const invoice = {invoiceNumber: ' TEST-INV ', destination: 'Ignored'};
  await request(dispatch, invoice, false, 409);
  await request(path + '/assign', {}, true);
  await request(path + '/complete', {}, true, 409);
  await request(dispatch, {invoiceNumber: '  '}, false, 400);
  const trip = await request(dispatch, invoice);
  assert.equal(trip.status, 'IN_ROUTE');
  assert.equal(trip.invoiceNumber, 'TEST-INV');
  assert.ok(Date.parse(trip.dispatchedAt));
  assert.equal((await request(reports, undefined, true))[0].destination, null);
  await request(dispatch, invoice, false, 409);
  await request(base, form(), false, 409);
  await request(path + '/complete', {}, false, 403);
  const done = await request(path + '/complete', {}, true);
  assert.equal(done.status, 'COMPLETED');
  assert.ok(Date.parse(done.completedAt));
  await request(path + '/complete', {}, true, 409);
  assert.deepEqual(await request(reports + '/lookup-active', fields), {active:false});
  assert.equal((await request(base, form({loadingWhen:'TOMORROW'}), false, 201)).loadingWhenDisplay, 'Mañana');
});

test('only admin can assign; removing a middle turn compacts the queue', async t => {
  const {request} = await fixture(t);
  const ids = [];
  for (const plate of ['TEST01','TEST02','TEST03']) ids.push((await request(base, form({plate}), false, 201)).id);
  const assign = `${reports}/${ids[1]}/assign`;
  await request(assign, {}, false, 403);
  const called = await request(assign, {}, true);
  assert.equal(called.status, 'CALLED');
  assert.equal(called.sequence, 2);
  await request(assign, {}, true, 409);
  const rows = await request(reports, undefined, true);
  assert.deepEqual(rows.map(r => [r.id, r.sequence]), [[ids[0],1],[ids[2],2],[ids[1],2]]);
});

test('reports, photo and idempotent review are private', async t => {
  const {request} = await fixture(t);
  const {id} = await request(base, form(), false, 201);
  await request(reports, undefined, false, 403);
  const [row] = await request(reports, undefined, true);
  assert.equal(row.reviewed, false);
  assert.ok(!('photo' in row));
  const photo = `/api/documents/${row.documentId}/download`;
  await request(photo, undefined, false, 403);
  assert.deepEqual(await request(photo, undefined, true), png);
  await request('/api/documents/missing/download', undefined, true, 404);
  const review = `${reports}/${id}/review`;
  await request(review, {}, false, 403);
  for (let i = 0; i < 2; i++) assert.deepEqual(await request(review, {}, true), {id, reviewed:true});
  assert.equal((await request(reports, undefined, true))[0].reviewed, true);
});

test('lookup normalizes plate and name, protects mismatches and blocks duplicates', async t => {
  const {request} = await fixture(t);
  const lookup = reports + '/lookup-active';
  const body = {plate: ' TEST 01 ', driverName: ' prueba   UNO '};
  assert.deepEqual(await request(lookup, body), {active:false});
  const {id} = await request(base, form(), false, 201);
  await request(base, form(body), false, 409);
  await request(lookup, {...body, driverName:'Otro Nombre'}, false, 409);
  assert.deepEqual(await request(lookup, body), {active:true, ...await request(`${reports}/${id}/status`)});
});

test('submission returns a receipt and minimal driver status', async t => {
  const {request} = await fixture(t);
  const receipt = await request(base, form(), false, 201);
  assert.match(receipt.id, /^[a-f0-9-]{36}$/);
  assert.deepEqual(receipt, {id: receipt.id, turnNumber: 1, plate: 'TEST-01', driverName: fields.driverName,
    loadingWhenDisplay: 'Hoy', loadingDate: businessDate(), enPlanta: true, horaEstimadaLlegada: null});
  assert.deepEqual(await request(`${reports}/${receipt.id}/status`), {id: receipt.id, sequence: 1,
    plate: 'TEST-01', driverName: fields.driverName, loadingWhen: 'TODAY', loadingDate: businessDate(),
    enPlanta: true, horaEstimadaLlegada: null, status: 'WAITING', invoiceNumber: null});
});

test('off-plant check-in requires a valid ETA and persists both presence branches', async t => {
  const {request} = await fixture(t);
  await request(base, form({en_planta:'false'}), false, 400);
  await request(base, form({en_planta:'false',hora_estimada_llegada:'25:70'}), false, 400);
  const offsite = await request(base, form({plate:'ETA-01',en_planta:'false',hora_estimada_llegada:'08:00'}), false, 201);
  assert.equal(offsite.enPlanta, false);
  assert.equal(offsite.horaEstimadaLlegada, '08:00');
  const onsite = await request(base, form({plate:'ETA-02'}), false, 201);
  assert.equal(onsite.enPlanta, true);
  assert.equal(onsite.horaEstimadaLlegada, null);
});

test('off-plant check-in stays visible but assignment is rejected with a stable code', async t => {
  const {request, db} = await fixture(t);
  const offsite = await request(base, form({plate:'OFF-01',en_planta:'false',hora_estimada_llegada:'08:00'}), false, 201);
  const rows = await request(reports, undefined, true);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, offsite.id);
  assert.equal(rows[0].status, 'WAITING');
  assert.equal(rows[0].enPlanta, false);
  assert.equal(rows[0].sequence, 1);

  const assigned = await request(`${reports}/${offsite.id}/assign`, {}, true, 400);
  assert.equal(assigned.code, 'UNIDAD_FUERA_DE_PLANTA');
  assert.match(assigned.message, /figura Fuera de planta/);
  assert.match(assigned.message, /permanece visible en el mapeo y en cola/);
  const persisted = db.prepare('SELECT status, queuePosition, assignedTurnNumber FROM availability WHERE id=?').get(offsite.id);
  assert.deepEqual({...persisted}, {status:'WAITING',queuePosition:1,assignedTurnNumber:null});
});

test('today and tomorrow have separate FIFO queues and future turns cannot be assigned early', async t => {
  const {request,db} = await fixture(t);
  const tomorrow1 = await request(base, form({plate:'DAY-01',loadingWhen:'TOMORROW',en_planta:'false',hora_estimada_llegada:'08:00'}), false, 201);
  const today1 = await request(base, form({plate:'DAY-02'}), false, 201);
  const today2 = await request(base, form({plate:'DAY-03'}), false, 201);
  const tomorrow2 = await request(base, form({plate:'DAY-04',loadingWhen:'TOMORROW'}), false, 201);
  assert.deepEqual([tomorrow1.turnNumber,today1.turnNumber,today2.turnNumber,tomorrow2.turnNumber],[1,1,2,2]);
  assert.deepEqual([tomorrow1.loadingDate,today1.loadingDate,today2.loadingDate,tomorrow2.loadingDate],
    [businessDate(1),businessDate(),businessDate(),businessDate(1)]);
  await request(`${reports}/${tomorrow1.id}/assign`, {}, true, 409);
  db.prepare(`UPDATE availability SET status='CALLED',queuePosition=NULL,assignedTurnNumber=1 WHERE id=?`).run(tomorrow1.id);
  await request(`${reports}/${tomorrow1.id}/dispatch-details`, {invoiceNumber:'EARLY-TEST'}, false, 409);
  assert.equal(db.prepare('SELECT status FROM availability WHERE id=?').get(tomorrow1.id).status,'CALLED');
  await request(`${reports}/${today1.id}/assign`, {}, true, 200);
  const rows = await request(reports, undefined, true);
  assert.equal(rows.find(row => row.id === today2.id).sequence, 1);
  assert.equal(rows.find(row => row.id === tomorrow2.id).sequence, 2);
});

test('legacy availability rows are backfilled to their business loading date without inventing presence', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE availability (
    id TEXT PRIMARY KEY, plate TEXT NOT NULL, plateKey TEXT NOT NULL,
    driverName TEXT NOT NULL, location TEXT NOT NULL, loadStatus TEXT NOT NULL,
    loadingWhen TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'WAITING',
    queuePosition INTEGER, assignedTurnNumber INTEGER, invoiceNumber TEXT,
    createdAt TEXT NOT NULL, dispatchedAt TEXT, completedAt TEXT,
    documentId TEXT NOT NULL UNIQUE, mime TEXT NOT NULL, photo BLOB NOT NULL,
    reviewed INTEGER NOT NULL DEFAULT 0
  );`);
  db.prepare(`INSERT INTO availability (id,plate,plateKey,driverName,location,loadStatus,loadingWhen,status,
    queuePosition,createdAt,documentId,mime,photo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run('legacy-1','OLD-01','OLD01','Conductor anterior','Zona anterior','VACIO','TOMORROW','WAITING',3,
      '2026-12-15T16:00:00.000Z','doc-legacy','image/png',png);
  const app = express(); app.use(express.json());
  require('./availability.cjs')(app,db,(req,res,next)=>next());
  const server = app.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(() => new Promise(resolve=>server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}${reports}`, {headers:{'x-test-admin':'yes'}});
  assert.equal(response.status,200);
  const [row] = await response.json();
  assert.equal(row.loadingDate,'2026-12-16');
  assert.equal(row.enPlanta,null);
  assert.equal(row.horaEstimadaLlegada,null);
  assert.equal(row.sequence,1);
});
