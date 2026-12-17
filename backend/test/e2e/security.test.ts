import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { generate } from "otplib";
import { apiHarness } from "../fixtures/api-harness";

test("Sesiones persistentes, cambio de contraseña y recuperación local de un solo uso", async () => {
  const h = await apiHarness();
  try {
    const adminLogin = await h.api("/auth/login", "POST", {
      email: "admin@ruta.local",
      password: "RutaDemo2026!",
    });
    const admin = adminLogin.data.token;
    const first = await h.api("/auth/login", "POST", {
      email: "supervisor@ruta.local",
      password: "RutaDemo2026!",
    });
    const second = await h.api("/auth/login", "POST", {
      email: "supervisor@ruta.local",
      password: "RutaDemo2026!",
    });
    assert.equal(first.status, 200);
    let persisted = await readFile(join(h.directory, "store.json"), "utf8");
    for (const raw of [admin, first.data.token, second.data.token])
      assert.ok(!persisted.includes(raw));
    assert.ok(!persisted.includes("RutaDemo2026!"));
    assert.ok(
      JSON.parse(persisted).authSessions.every((entry: any) =>
        /^[a-f0-9]{64}$/.test(entry.tokenHash),
      ),
    );
    await h.restart();
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, first.data.token)).status,
      200,
    );
    const sessions = (
      await h.api("/auth/security", "GET", undefined, first.data.token)
    ).data.sessions;
    assert.equal(sessions.length, 2);
    assert.equal(sessions.filter((entry: any) => entry.current).length, 1);
    assert.doesNotMatch(JSON.stringify(sessions), /tokenHash|passwordHash/);
    assert.equal(
      (
        await h.api(
          `/auth/sessions/${sessions[0].id}`,
          "DELETE",
          undefined,
          admin,
        )
      ).status,
      404,
    );
    const changed = await h.api(
      "/auth/password",
      "POST",
      {
        currentPassword: "RutaDemo2026!",
        newPassword: "NuevaClavePrueba2026!",
      },
      first.data.token,
    );
    assert.equal(changed.status, 200);
    assert.equal(changed.data.reauthenticate, true);
    for (const token of [first.data.token, second.data.token])
      assert.equal(
        (await h.api("/auth/me", "GET", undefined, token)).status,
        401,
      );
    assert.equal(
      (
        await h.api("/auth/login", "POST", {
          email: "supervisor@ruta.local",
          password: "RutaDemo2026!",
        })
      ).status,
      401,
    );
    const newLogin = await h.api("/auth/login", "POST", {
      email: "supervisor@ruta.local",
      password: "NuevaClavePrueba2026!",
    });
    assert.equal(newLogin.status, 200);
    const genericKnown = await h.api("/auth/recovery/request", "POST", {
      email: "supervisor@ruta.local",
    });
    const genericUnknown = await h.api("/auth/recovery/request", "POST", {
      email: "nadie@ruta.local",
    });
    assert.deepEqual(genericKnown, genericUnknown);
    assert.equal(
      (
        await h.api(
          `/users/${first.data.user.id}/recovery`,
          "POST",
          { motivo: "Identidad revisada en persona" },
          newLogin.data.token,
        )
      ).status,
      403,
    );
    const issued = await h.api(
      `/users/${first.data.user.id}/recovery`,
      "POST",
      { motivo: "Identidad revisada en persona" },
      admin,
    );
    assert.equal(issued.status, 201);
    const token = issued.data.recoveryPath.split("#token=")[1];
    persisted = await readFile(join(h.directory, "store.json"), "utf8");
    assert.ok(!persisted.includes(token));
    assert.equal(
      (
        await h.api("/auth/recovery/reset", "POST", {
          token,
          newPassword: "RecuperadaPrueba2026!",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await h.api("/auth/recovery/reset", "POST", {
          token,
          newPassword: "OtraClavePrueba2026!",
        })
      ).status,
      401,
    );
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, newLogin.data.token)).status,
      401,
    );
    const recovered = await h.api("/auth/login", "POST", {
      email: "supervisor@ruta.local",
      password: "RecuperadaPrueba2026!",
    });
    assert.equal(recovered.status, 200);
    const ownSession = (
      await h.api("/auth/security", "GET", undefined, recovered.data.token)
    ).data.sessions[0];
    assert.equal(
      (
        await h.api(
          `/auth/sessions/${ownSession.id}`,
          "DELETE",
          undefined,
          recovered.data.token,
        )
      ).status,
      200,
    );
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, recovered.data.token)).status,
      401,
    );
    await h.restart();
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, recovered.data.token)).status,
      401,
    );
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, admin)).status,
      200,
    );
  } finally {
    await h.close();
  }
});

test("TOTP: configuración en dos fases, secreto cifrado, desafío y bloqueo de reutilización", async (t) => {
  const h = await apiHarness();
  let epoch = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now: epoch });
  const advance = () => {
    epoch += 31000;
    t.mock.timers.setTime(epoch);
  };
  try {
    const credentials = {
      email: "contador@ruta.local",
      password: "RutaDemo2026!",
    };
    let login = await h.api("/auth/login", "POST", credentials);
    const initialToken = login.data.token;
    assert.equal(
      (
        await h.api(
          "/auth/totp/setup",
          "POST",
          { password: "incorrecta" },
          initialToken,
        )
      ).status,
      401,
    );
    const cancelled = await h.api(
      "/auth/totp/setup",
      "POST",
      { password: credentials.password },
      initialToken,
    );
    assert.equal(cancelled.status, 201);
    assert.equal(
      (await h.api("/auth/totp/setup", "DELETE", undefined, initialToken))
        .status,
      200,
    );
    assert.equal(
      (
        await h.api(
          "/auth/totp/confirm",
          "POST",
          { code: await generate({ secret: cancelled.data.secret }) },
          initialToken,
        )
      ).status,
      409,
    );
    const setup = await h.api(
      "/auth/totp/setup",
      "POST",
      { password: credentials.password },
      initialToken,
    );
    const secret = setup.data.secret;
    assert.match(setup.data.uri, /^otpauth:\/\/totp\//);
    assert.equal(
      (await h.api("/auth/security", "GET", undefined, initialToken)).data
        .totpEnabled,
      false,
    );
    assert.equal(
      (
        await h.api(
          "/auth/totp/confirm",
          "POST",
          { code: await generate({ secret }) },
          initialToken,
        )
      ).status,
      200,
    );
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, initialToken)).status,
      401,
    );
    let persisted = await readFile(join(h.directory, "store.json"), "utf8");
    assert.ok(!persisted.includes(secret));
    assert.ok(
      JSON.parse(persisted).userSecurity.some((entry: any) =>
        entry.totpSecretEncrypted?.startsWith("v1."),
      ),
    );
    await h.restart();
    advance();
    login = await h.api("/auth/login", "POST", credentials);
    assert.equal(login.data.requiresTotp, true);
    assert.equal(login.data.token, undefined);
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, login.data.challengeToken))
        .status,
      401,
    );
    const code = await generate({ secret });
    const verified = await h.api("/auth/login/totp", "POST", {
      challengeToken: login.data.challengeToken,
      code,
    });
    assert.equal(verified.status, 200);
    assert.ok(verified.data.token);
    assert.equal(
      (
        await h.api("/auth/login/totp", "POST", {
          challengeToken: login.data.challengeToken,
          code,
        })
      ).status,
      401,
    );
    const replay = await h.api("/auth/login", "POST", credentials);
    assert.equal(
      (
        await h.api("/auth/login/totp", "POST", {
          challengeToken: replay.data.challengeToken,
          code,
        })
      ).status,
      401,
    );
    advance();
    const locked = await h.api("/auth/login", "POST", credentials);
    const valid = await generate({ secret });
    const wrong = valid === "000000" ? "111111" : "000000";
    for (let index = 0; index < 5; index++)
      assert.equal(
        (
          await h.api("/auth/login/totp", "POST", {
            challengeToken: locked.data.challengeToken,
            code: wrong,
          })
        ).status,
        401,
      );
    assert.equal(
      (
        await h.api("/auth/login/totp", "POST", {
          challengeToken: locked.data.challengeToken,
          code: valid,
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await h.api(
          "/auth/totp/disable",
          "POST",
          { password: credentials.password, code: valid },
          verified.data.token,
        )
      ).status,
      200,
    );
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, verified.data.token)).status,
      401,
    );
    login = await h.api("/auth/login", "POST", credentials);
    assert.ok(login.data.token);
    assert.equal(login.data.requiresTotp, undefined);
    persisted = await readFile(join(h.directory, "store.json"), "utf8");
    assert.ok(!persisted.includes(secret));
    assert.ok(!persisted.includes(login.data.token));
  } finally {
    t.mock.timers.reset();
    await h.close();
  }
});

test("Sesiones, configuración TOTP y enlaces de recuperación vencen de forma obligatoria", async (t) => {
  const h = await apiHarness();
  const initialTime = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now: initialTime });
  try {
    const login = await h.api("/auth/login", "POST", {
      email: "admin@ruta.local",
      password: "RutaDemo2026!",
    });
    const token = login.data.token;
    const setup = await h.api(
      "/auth/totp/setup",
      "POST",
      { password: "RutaDemo2026!" },
      token,
    );
    const recovery = await h.api(
      `/users/${login.data.user.id}/recovery`,
      "POST",
      { motivo: "Verificación de vencimiento del enlace local" },
      token,
    );
    t.mock.timers.setTime(initialTime + 11 * 60000);
    assert.equal(
      (
        await h.api(
          "/auth/totp/confirm",
          "POST",
          { code: await generate({ secret: setup.data.secret }) },
          token,
        )
      ).status,
      409,
    );
    t.mock.timers.setTime(initialTime + 31 * 60000);
    assert.equal(
      (
        await h.api("/auth/recovery/reset", "POST", {
          token: recovery.data.recoveryPath.split("#token=")[1],
          newPassword: "ContraseñaNuevaExpirada!",
        })
      ).status,
      401,
    );
    t.mock.timers.setTime(initialTime + 8 * 3600000 + 1000);
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, token)).status,
      401,
    );
  } finally {
    t.mock.timers.reset();
    await h.close();
  }
});

test("Restablecer TOTP exige permiso, contraseña y segundo factor del administrador", async (t) => {
  const h = await apiHarness();
  let epoch = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now: epoch });
  const advance = () => {
    epoch += 31000;
    t.mock.timers.setTime(epoch);
  };
  try {
    const password = "RutaDemo2026!";
    const initialAdmin = await h.api("/auth/login", "POST", {
      email: "admin@ruta.local",
      password,
    });
    const initialTarget = await h.api("/auth/login", "POST", {
      email: "supervisor@ruta.local",
      password,
    });
    const adminSetup = await h.api(
      "/auth/totp/setup",
      "POST",
      { password },
      initialAdmin.data.token,
    );
    const targetSetup = await h.api(
      "/auth/totp/setup",
      "POST",
      { password },
      initialTarget.data.token,
    );
    assert.equal(
      (
        await h.api(
          "/auth/totp/confirm",
          "POST",
          { code: await generate({ secret: adminSetup.data.secret }) },
          initialAdmin.data.token,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await h.api(
          "/auth/totp/confirm",
          "POST",
          { code: await generate({ secret: targetSetup.data.secret }) },
          initialTarget.data.token,
        )
      ).status,
      200,
    );
    advance();
    const adminChallenge = await h.api("/auth/login", "POST", {
      email: "admin@ruta.local",
      password,
    });
    const targetChallenge = await h.api("/auth/login", "POST", {
      email: "supervisor@ruta.local",
      password,
    });
    const admin = (
      await h.api("/auth/login/totp", "POST", {
        challengeToken: adminChallenge.data.challengeToken,
        code: await generate({ secret: adminSetup.data.secret }),
      })
    ).data.token;
    const target = (
      await h.api("/auth/login/totp", "POST", {
        challengeToken: targetChallenge.data.challengeToken,
        code: await generate({ secret: targetSetup.data.secret }),
      })
    ).data.token;
    const endpoint = `/users/${initialTarget.data.user.id}/totp/reset`;
    const body = {
      currentPassword: password,
      motivo: "Identidad confirmada presencialmente; autenticador perdido",
    };
    assert.equal((await h.api(endpoint, "POST", body, target)).status, 403);
    assert.equal(
      (
        await h.api(
          endpoint,
          "POST",
          { ...body, currentPassword: "incorrecta" },
          admin,
        )
      ).status,
      401,
    );
    assert.equal((await h.api(endpoint, "POST", body, admin)).status, 401);
    advance();
    const reset = await h.api(
      endpoint,
      "POST",
      { ...body, code: await generate({ secret: adminSetup.data.secret }) },
      admin,
    );
    assert.equal(reset.status, 201);
    assert.equal(reset.data.token, undefined);
    assert.equal(
      (await h.api("/auth/me", "GET", undefined, target)).status,
      401,
    );
    const next = await h.api("/auth/login", "POST", {
      email: "supervisor@ruta.local",
      password,
    });
    assert.ok(next.data.token);
    assert.equal(
      (await h.api("/auth/security", "GET", undefined, next.data.token)).data
        .totpEnabled,
      false,
    );
    assert.equal(
      (await h.api("/auth/security", "GET", undefined, admin)).data.totpEnabled,
      true,
    );
    const logs = (await h.api("/audit", "GET", undefined, admin)).data;
    assert.ok(logs.some((entry: any) => entry.action === "TOTP_ADMIN_RESET"));
    for (const secret of [
      adminSetup.data.secret,
      targetSetup.data.secret,
      password,
    ])
      assert.ok(!JSON.stringify(logs).includes(secret));
  } finally {
    t.mock.timers.reset();
    await h.close();
  }
});
