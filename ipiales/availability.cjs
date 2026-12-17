'use strict';
const { randomUUID } = require('node:crypto');
const multer = require('multer');
const { z } = require('zod');

const base = '/api/public/availability';
const reports = `${base}/reports`;
const identity = z.object({
  plate: z.string().trim().min(2).max(30).toUpperCase().regex(/[A-Z0-9]/),
  driverName: z.string().trim().min(2).max(120),
});
const submission = identity.extend({
  loadingWhen: z.enum(['TODAY', 'TOMORROW']),
  loadingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  en_planta: z.enum(['true', 'false']),
  hora_estimada_llegada: z.string().optional(),
});
const initial = z.object({
  location: z.string().trim().min(2).max(160),
  loadStatus: z.enum(['LLENO', 'VACIO']),
  available: z.union([z.boolean(), z.enum(['true', 'false'])]),
});
const key = plate => plate.replace(/[^A-Z0-9]/g, '');
const driverFields = `id, COALESCE(queuePosition, assignedTurnNumber) AS sequence,
  plate, driverName, loadingWhen, loadingDate, enPlanta, horaEstimadaLlegada, status, invoiceNumber`;
const arrivalTimePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function dateInZone(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
function addDays(value, offset) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + offset));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;
}
function asPublicRow(row) {
  return row && {...row, enPlanta: row.enPlanta == null ? null : Boolean(row.enPlanta)};
}
function fail(status, message, code) {
  throw Object.assign(new Error(message), {status, statusCode: status, ...(code ? {code} : {})});
}
function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) fail(400, 'Verifica los datos del formulario.');
  return result.data;
}

module.exports = function registerAvailability(app, db, admin) {
  if (typeof admin !== 'function') throw new TypeError('Se requiere middleware de administración.');
  db.exec(`CREATE TABLE IF NOT EXISTS availability (
    id TEXT PRIMARY KEY, plate TEXT NOT NULL, plateKey TEXT NOT NULL,
    driverName TEXT NOT NULL, location TEXT NOT NULL, loadStatus TEXT NOT NULL,
    loadingWhen TEXT NOT NULL, loadingDate TEXT, enPlanta INTEGER, horaEstimadaLlegada TEXT,
    status TEXT NOT NULL DEFAULT 'WAITING',
    queuePosition INTEGER, assignedTurnNumber INTEGER, invoiceNumber TEXT,
    createdAt TEXT NOT NULL, dispatchedAt TEXT, completedAt TEXT,
    documentId TEXT NOT NULL UNIQUE, mime TEXT NOT NULL, photo BLOB NOT NULL,
    reviewed INTEGER NOT NULL DEFAULT 0
  );
  CREATE UNIQUE INDEX IF NOT EXISTS availability_active ON availability(plateKey)
    WHERE status <> 'COMPLETED';`);
  const existingColumns = new Set(db.prepare('PRAGMA table_info(availability)').all().map(column => column.name));
  if (!existingColumns.has('loadingDate')) db.exec('ALTER TABLE availability ADD COLUMN loadingDate TEXT');
  if (!existingColumns.has('enPlanta')) db.exec('ALTER TABLE availability ADD COLUMN enPlanta INTEGER');
  if (!existingColumns.has('horaEstimadaLlegada')) db.exec('ALTER TABLE availability ADD COLUMN horaEstimadaLlegada TEXT');
  db.exec('BEGIN IMMEDIATE');
  try {
    const legacyRows = db.prepare(`SELECT id, loadingWhen, createdAt FROM availability WHERE loadingDate IS NULL`).all();
    const updateDate = db.prepare('UPDATE availability SET loadingDate = ? WHERE id = ?');
    for (const row of legacyRows) {
      const createdDate = dateInZone(row.createdAt);
      if (!createdDate || !['TODAY','TOMORROW'].includes(row.loadingWhen)) continue;
      updateDate.run(addDays(createdDate, row.loadingWhen === 'TOMORROW' ? 1 : 0), row.id);
    }
    const waiting = db.prepare(`SELECT id, loadingDate FROM availability
      WHERE status = 'WAITING' AND loadingDate IS NOT NULL
      ORDER BY loadingDate, createdAt, rowid`).all();
    const groups = new Map();
    for (const row of waiting) groups.set(row.loadingDate, [...(groups.get(row.loadingDate) || []), row]);
    const setPosition = db.prepare('UPDATE availability SET queuePosition = ? WHERE id = ?');
    for (const rows of groups.values()) {
      rows.forEach((row, index) => setPosition.run(-(index + 1), row.id));
      rows.forEach((row, index) => setPosition.run(index + 1, row.id));
    }
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS availability_daily_queue_unique
    ON availability(loadingDate, queuePosition)
    WHERE status = 'WAITING' AND loadingDate IS NOT NULL AND queuePosition IS NOT NULL;
    CREATE INDEX IF NOT EXISTS availability_daily_queue_lookup
    ON availability(status, loadingDate, queuePosition);`);
  const active = db.prepare(`SELECT ${driverFields} FROM availability WHERE plateKey = ? AND status <> 'COMPLETED'`);
  const byId = db.prepare(`SELECT ${driverFields} FROM availability WHERE id = ?`);
  function status(id) {
    return asPublicRow(byId.get(id)) || fail(404, 'No se encontró el turno de disponibilidad.');
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
  }
  const upload = multer({storage: multer.memoryStorage(), limits: {
    files: 1, fields: 9, fieldSize: 2000, fileSize: 300 * 1024 + 1,
  }}).single('photo');
  app.post(base, (req, res, next) => upload(req, res, error => {
    if (!error) return next();
    res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({message: 'Revisa la foto y el formulario.'});
  }), (req, res) => {
    const {location, loadStatus, available} = parse(initial, req.body);
    if (available === false || available === 'false') return res.json({thankYou: true});
    const {plate, driverName, loadingWhen, loadingDate, en_planta, hora_estimada_llegada} = parse(submission, req.body);
    const expectedDate = addDays(dateInZone(), loadingWhen === 'TOMORROW' ? 1 : 0);
    if (loadingDate !== expectedDate) fail(400, 'La fecha de carga ya cambió. Actualiza el formulario.');
    const enPlanta = en_planta === 'true';
    const horaEstimadaLlegada = hora_estimada_llegada?.trim() || null;
    if (!enPlanta && !horaEstimadaLlegada) fail(400, 'Indica la hora estimada de llegada si el vehículo está fuera de planta.');
    if (horaEstimadaLlegada && !arrivalTimePattern.test(horaEstimadaLlegada)) fail(400, 'Indica una hora de llegada válida.');
    const {buffer, mimetype} = req.file || {};
    if (!buffer?.length) fail(400, 'Toma una foto con la cámara antes de continuar.');
    if (buffer.length > 300 * 1024) fail(413, 'La foto supera 300 KiB.');
    const signature = mimetype === 'image/jpeg' ? 'ffd8ff' : mimetype === 'image/png' ? '89504e470d0a1a0a' : null;
    if (!signature || buffer.toString('hex', 0, signature.length / 2) !== signature) {
      fail(400, 'La evidencia debe ser una imagen JPG o PNG.');
    }
    const id = randomUUID();
    const turnNumber = transaction(() => {
      if (active.get(key(plate))) fail(409, 'Esta placa ya tiene un turno activo.');
      const {position} = db.prepare(`SELECT COALESCE(MAX(queuePosition), 0) + 1 AS position
        FROM availability WHERE status = 'WAITING' AND loadingDate = ?`).get(loadingDate);
      db.prepare(`INSERT INTO availability (id, plate, plateKey, driverName, location, loadStatus,
        loadingWhen, loadingDate, enPlanta, horaEstimadaLlegada, queuePosition, createdAt, documentId, mime, photo)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, plate, key(plate), driverName, location, loadStatus, loadingWhen, loadingDate,
          enPlanta ? 1 : 0, horaEstimadaLlegada, position,
          new Date().toISOString(), randomUUID(), mimetype, buffer);
      return position;
    });
    res.status(201).json({id, turnNumber, plate, driverName,
      loadingWhenDisplay: loadingWhen === 'TODAY' ? 'Hoy' : 'Mañana', loadingDate, enPlanta, horaEstimadaLlegada});
  });
  app.get(`${reports}/:id/status`, (req, res) => res.json(status(req.params.id)));
  const dispatch = z.object({invoiceNumber: z.string().trim().min(1).max(80)});
  app.post(`${reports}/:id/dispatch-details`, (req, res) => {
    const {id} = req.params;
    const {invoiceNumber} = parse(dispatch, req.body);
    res.json(transaction(() => {
      const {loadingDate} = requireStatus(id, 'CALLED');
      if (!loadingDate) fail(409, 'La fecha de carga no está confirmada; no se puede despachar.');
      if (loadingDate > dateInZone()) fail(409, 'No se puede despachar una reserva antes de su fecha de carga.');
      const dispatchedAt = new Date().toISOString();
      db.prepare(`UPDATE availability SET status = 'IN_ROUTE', invoiceNumber = ?, dispatchedAt = ?
        WHERE id = ?`).run(invoiceNumber, dispatchedAt, id);
      return {...status(id), dispatchedAt};
    }));
  });
  app.post(`${reports}/:id/complete`, admin, (req, res) => {
    const {id} = req.params;
    res.json(transaction(() => {
      const {sequence, plate} = requireStatus(id, 'IN_ROUTE');
      const completedAt = new Date().toISOString();
      db.prepare(`UPDATE availability SET status = 'COMPLETED', completedAt = ? WHERE id = ?`).run(completedAt, id);
      return {id, sequence, plate, status: 'COMPLETED', completedAt};
    }));
  });
  function requireStatus(id, expected) {
    const row = status(id);
    if (row.status !== expected) fail(409, 'El estado del turno no permite esta acción.');
    return row;
  }
  app.post(`${reports}/:id/assign`, admin, (req, res) => {
    const {id} = req.params;
    res.json(transaction(() => {
      const {sequence, loadingDate, enPlanta, plate, driverName} = requireStatus(id, 'WAITING');
      if (!loadingDate) fail(409, 'La fecha de carga no está confirmada; no se puede asignar.');
      if (loadingDate > dateInZone()) fail(409, 'No se puede asignar una reserva antes de su fecha de carga.');
      if (enPlanta !== true) {
        fail(400, `No se puede asignar turno. El conductor ${driverName} (unidad ${plate}) figura Fuera de planta. La unidad permanece visible en el mapeo y en cola, pero el turno solo se habilitará cuando registre su ingreso a planta.`, 'UNIDAD_FUERA_DE_PLANTA');
      }
      db.prepare(`UPDATE availability SET status = 'CALLED', assignedTurnNumber = queuePosition,
        queuePosition = NULL WHERE id = ?`).run(id);
      db.prepare(`UPDATE availability SET queuePosition = -queuePosition
        WHERE status = 'WAITING' AND loadingDate = ? AND queuePosition > ?`).run(loadingDate, sequence);
      db.prepare(`UPDATE availability SET queuePosition = -queuePosition - 1
        WHERE status = 'WAITING' AND loadingDate = ? AND queuePosition < 0`).run(loadingDate);
      return {...status(id), trailerPlate: null, destination: null};
    }));
  });
  app.get(reports, admin, (req, res) => {
    const rows = db.prepare(`SELECT ${driverFields}, location, loadStatus, documentId, reviewed,
      createdAt, dispatchedAt, completedAt, NULL AS trailerPlate, NULL AS destination
      FROM availability ORDER BY CASE status WHEN 'WAITING' THEN 0 WHEN 'CALLED' THEN 1
        WHEN 'IN_ROUTE' THEN 2 ELSE 3 END, loadingDate IS NULL, loadingDate,
        CASE WHEN status = 'WAITING' THEN queuePosition ELSE assignedTurnNumber END,
        COALESCE(dispatchedAt, createdAt) DESC, rowid DESC`).all();
    res.json(rows.map(row => ({...asPublicRow(row), reviewed: Boolean(row.reviewed)})));
  });
  app.get('/api/documents/:id/download', admin, (req, res) => {
    const file = db.prepare('SELECT mime, photo FROM availability WHERE documentId = ?').get(req.params.id);
    if (!file) fail(404, 'No se encontró la foto.');
    res.set({'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})
      .type(file.mime).send(Buffer.from(file.photo));
  });
  app.post(`${reports}/:id/review`, admin, (req, res) => {
    const {id} = req.params;
    if (!db.prepare('UPDATE availability SET reviewed = 1 WHERE id = ?').run(id).changes) {
      fail(404, 'No se encontró el informe.');
    }
    res.json({id, reviewed: true});
  });
  app.post(`${reports}/lookup-active`, (req, res) => {
    const {plate, driverName} = parse(identity, req.body);
    const row = active.get(key(plate));
    if (!row) return res.json({active: false});
    const normalize = name => name.trim().replace(/\s+/g, ' ').toLowerCase();
    if (normalize(row.driverName) !== normalize(driverName)) fail(409, 'Verifica el nombre del conductor.');
    res.json({active: true, ...asPublicRow(row)});
  });
};
