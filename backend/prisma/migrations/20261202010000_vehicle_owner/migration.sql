ALTER TABLE "Vehicle" ADD COLUMN "ownerDriverId" TEXT
    REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The former joint registration wrote exactly two audit records in one transaction.
-- Recover only unique, identifiable pairs. Separate registrations require confirmation.
WITH joint_registration AS (
    SELECT MAX(detail) FILTER (WHERE action = 'VEHICULO_CREADO') AS plate,
           MAX(detail) FILTER (WHERE action = 'CONDUCTOR_CREADO') AS name
    FROM "Audit"
    WHERE xmin::text NOT IN ('0', '1', '2')
    GROUP BY xmin::text
    HAVING COUNT(*) = 2 AND COUNT(DISTINCT "userName") = 1
       AND MAX(at) - MIN(at) < INTERVAL '5 seconds'
       AND COUNT(*) FILTER (WHERE action = 'VEHICULO_CREADO') = 1
       AND COUNT(*) FILTER (WHERE action = 'CONDUCTOR_CREADO') = 1
), candidates AS (
    SELECT v.id, MIN(d.id) AS driver_id
    FROM joint_registration j
    JOIN "Vehicle" v ON v.plate = j.plate
    JOIN "Driver" d ON d.name = j.name AND d."companyId" = v."companyId"
    WHERE (SELECT COUNT(*) FROM "Audit" a WHERE a.action = 'VEHICULO_CREADO' AND a.detail = j.plate) = 1
      AND (SELECT COUNT(*) FROM "Audit" a WHERE a.action = 'CONDUCTOR_CREADO' AND a.detail = j.name) = 1
    GROUP BY v.id
    HAVING COUNT(*) = 1
)
UPDATE "Vehicle" v SET "ownerDriverId" = c.driver_id
FROM candidates c WHERE v.id = c.id;
