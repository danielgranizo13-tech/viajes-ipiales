'use strict';

const { z } = require('zod');
const stages = ['PROGRAMADO','CARGANDO','EN_RUTA','DESCARGANDO','RETORNANDO','DESCANSO','DISPONIBLE'];
const text = max => z.string().trim().min(1).max(max);
const event = z.strictObject({stage: z.enum(stages), note: text(1000)});
const schedule = z.strictObject({
  plate: text(24).transform(s => s.toUpperCase().replace(/[ -]/g, ''))
    .pipe(z.string().regex(/^[A-Z0-9]{3,12}$/)),
  driver: text(150).transform(s => s.normalize().replace(/\s+/g, ' ')),
  route: text(250), client: text(150), cargo: text(500),
  departureAt: z.iso.datetime({ offset: true }).refine(s => Number.isFinite(Date.parse(s))),
});

module.exports = function registerTrips(app, db, admin) {
  app.use('/api/trips', admin);
  db.exec(`CREATE TABLE IF NOT EXISTS trips (
    id INTEGER PRIMARY KEY, plate TEXT NOT NULL, driver TEXT NOT NULL, driverKey TEXT NOT NULL,
    route TEXT NOT NULL, client TEXT NOT NULL, cargo TEXT NOT NULL,
    departureAt TEXT NOT NULL, stage TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS active_trip_plate ON trips(plate) WHERE stage <> 'DISPONIBLE';
  CREATE UNIQUE INDEX IF NOT EXISTS active_trip_driver ON trips(driverKey) WHERE stage <> 'DISPONIBLE';
  CREATE TABLE IF NOT EXISTS trip_events (
    id INTEGER PRIMARY KEY, tripId INTEGER NOT NULL REFERENCES trips(id),
    stage TEXT NOT NULL, note TEXT NOT NULL, at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS trip_history ON trip_events(tripId, id);`);

  const select = `SELECT id, 'V-' || id AS code, plate, driver, route, client, cargo, departureAt, stage FROM trips`;
  const find = db.prepare(`${select} WHERE id = ?`);
  const history = db.prepare('SELECT stage, note, at FROM trip_events WHERE tripId = ? ORDER BY id');
  const log = db.prepare('INSERT INTO trip_events(tripId, stage, note, at) VALUES (?, ?, ?, ?)');
  function detail(id) {
    const trip = find.get(id);
    return trip && { ...trip, events: history.all(id) };
  }
  function transaction(change) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = change();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const missing = res => res.status(404).json({ message: 'Viaje no encontrado.' });
  app.get('/api/trips', (req, res) => {
    res.json(db.prepare(`${select} ORDER BY departureAt DESC, id DESC`).all());
  });
  app.get('/api/trips/:id', (req, res) => {
    const trip = detail(req.params.id);
    return trip ? res.json(trip) : missing(res);
  });
  app.post('/api/trips', (req, res) => {
    const parsed = schedule.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Revisa la placa, la salida y los campos obligatorios.' });
    const { plate, driver, route, client, cargo, departureAt } = parsed.data;
    const trip = transaction(() => {
      const result = db.prepare(`INSERT INTO trips(plate, driver, driverKey, route, client, cargo, departureAt, stage)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'PROGRAMADO') ON CONFLICT DO NOTHING`)
        .run(plate, driver, driver.toUpperCase(), route, client, cargo, new Date(departureAt).toISOString());
      if (!result.changes) return null;
      log.run(result.lastInsertRowid, 'PROGRAMADO', 'Viaje programado', new Date().toISOString());
      return detail(result.lastInsertRowid);
    });
    if (!trip) return res.status(409).json({ message: 'La placa o el conductor ya tiene un viaje activo.' });
    res.status(201).json(trip);
  });
  app.post('/api/trips/:id/events', (req, res) => {
    const parsed = event.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({message: 'Indica una etapa y una nota válidas.'});
    const {stage, note} = parsed.data;
    const id = req.params.id;
    const trip = transaction(() => {
      const current = find.get(id);
      if (!current) return undefined;
      if (stages[stages.indexOf(current.stage) + 1] !== stage) return null;
      db.prepare('UPDATE trips SET stage = ? WHERE id = ?').run(stage, id);
      log.run(id, stage, note, new Date().toISOString());
      return detail(id);
    });
    if (trip === undefined) return missing(res);
    if (!trip) return res.status(409).json({message: 'El viaje finalizó o la etapa no corresponde. Actualiza el detalle.'});
    res.json(trip);
  });
};
