/**
 * Checks who can reach what, against a running preview (`npm run preview`, then `npm run test:access`).
 * Uses only the local database copy.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const { hostname } = new URL(BASE);
if (hostname !== "localhost") throw new Error("These tests create accounts and bookings. Run them against localhost only.");

const run = Date.now().toString(36);
const PASSWORD = "correct horse battery";
const person = (name) => ({ email: `${name}-${run}@example.com`, password: PASSWORD, fullName: `Test ${name}`, phone: "+1 202 555 0100", licenseNumber: "T-1" });

function sql(command) {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "ridezuzu", "--local", "--json", "--command", command], { encoding: "utf8" });
  return JSON.parse(out.slice(out.indexOf("[")))[0].results;
}

function client() {
  let cookie = "";
  const send = async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + path, {
      method,
      headers: { "content-type": "application/json", origin: BASE, cookie, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, data: await res.json().catch(() => ({})), setCookie: set };
  };
  send.raw = (method, path, body) => fetch(BASE + path, { method, headers: { "content-type": "text/plain", origin: BASE, cookie }, body });
  return send;
}

async function book(as) {
  const pickup = new Date(Date.now() + 48 * 3_600_000).toISOString();
  const res = await as("POST", "/api/bookings", {
    booking: {
      mode: "book",
      customer: { name: "Guest Person", email: "guest@example.com", phone: "+1 202 555 0111" },
      trip: { serviceType: "to_airport", vehicleSlug: "sedan", airportCode: "DCA", cityZone: "reston", pickupAddress: "1 Main St, Reston, VA", scheduledPickupAt: pickup },
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.booking;
}

test("accounts, approval and ride ownership", async (t) => {
  sql("DELETE FROM rate_limits");
  const guest = client();
  const owner = client();
  const staff = client();
  const ana = client();
  const ben = client();
  const people = { owner: person("owner"), staff: person("staff"), ana: person("ana"), ben: person("ben") };
  const signIn = (as, who, password = PASSWORD) => as("POST", "/api/auth", { email: people[who].email, password });

  await t.test("the old demo passcodes are gone", async () => {
    for (const passcode of ["admin123", "driver123"]) {
      assert.equal((await guest("POST", "/api/auth", { role: "admin", passcode })).status, 400);
    }
  });

  await t.test("a new account can't sign in until approved", async () => {
    for (const [who, role] of [["owner", "staff"], ["staff", "staff"], ["ana", "driver"], ["ben", "driver"]]) {
      assert.equal((await guest("POST", "/api/auth/signup", { ...people[who], role })).status, 202);
      const as = client();
      const res = await signIn(as, who);
      if (role === "staff") {
        assert.equal(res.status, 403);
        assert.equal(res.setCookie, null);
        continue;
      }
      // Waiting drivers can reach their own documents and nothing else.
      assert.deepEqual([res.status, res.data.session.approved], [200, false]);
      assert.equal((await as("GET", "/api/driver/application")).status, 200);
      for (const path of ["/api/driver/rides", "/api/admin/data", "/api/admin/accounts"]) assert.equal((await as("GET", path)).status, 401);
    }
  });

  await t.test("nobody can sign up as owner, or replace an existing account", async () => {
    sql("DELETE FROM rate_limits");
    assert.equal((await guest("POST", "/api/auth/signup", { ...person("x"), role: "owner" })).status, 400);
    assert.equal((await guest("POST", "/api/auth/signup", { ...people.ana, password: "a different password", role: "staff" })).status, 202);
    const [row] = sql(`SELECT role FROM accounts WHERE email = '${people.ana.email}'`);
    assert.equal(row.role, "driver");
    assert.equal((await signIn(client(), "ana", "a different password")).status, 401);
  });

  sql(`UPDATE accounts SET role = 'owner', status = 'approved' WHERE email = '${people.owner.email}'`);
  const login = await signIn(owner, "owner");
  assert.equal(login.status, 200);
  assert.match(login.setCookie, /HttpOnly/i);
  const { accounts } = (await owner("GET", "/api/admin/accounts")).data;
  const id = Object.fromEntries(Object.entries(people).map(([k, p]) => [k, accounts.find((a) => a.email === p.email)?.id]));
  assert.ok(!JSON.stringify(accounts).includes("pbkdf2"), "password hashes must never be returned");

  const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1_300_000, 7)]).toString("base64");
  const PDF = Buffer.from("%PDF-1.4 test").toString("base64");
  const KINDS = ["license_front", "license_back", "insurance", "registration", "car_front", "car_rear", "car_interior"];
  const details = {
    licenseExpires: "2099-01-01", insurer: "Test Insurer", policyNumber: "P-1", insuranceExpires: "2099-01-01", carMakeModel: "Test Sedan",
    carYear: "2024", carColor: "Black", plateNumber: "test 1", seats: "5", registrationExpires: "2099-01-01",
  };
  const upload = (as, kind, body) => as.raw("PUT", `/api/driver/application/documents/${kind}`, body);
  const approve = async (who) => {
    const { applications } = (await owner("GET", "/api/admin/accounts")).data;
    return owner("POST", `/api/admin/accounts/${id[who]}`, { action: "approve", submittedAt: applications[id[who]]?.submittedAt });
  };

  await t.test("a driver can't be approved without documents", async () => {
    await signIn(ana, "ana");
    await signIn(ben, "ben");
    assert.equal((await approve("ana")).status, 409);
    assert.equal((await upload(guest, "insurance", PDF)).status, 401);
    assert.equal((await upload(ana, "insurance", Buffer.from("<script>alert(1)</script>").toString("base64"))).status, 415);
    assert.equal((await upload(ana, "car_front", PDF)).status, 415);
    assert.equal((await upload(ana, "passport", JPEG)).status, 404);
    assert.equal((await upload(ana, "car_front", JPEG + JPEG)).status, 413);
    for (const kind of KINDS.slice(1)) assert.equal((await upload(ana, kind, kind === "insurance" ? PDF : JPEG)).status, 200);
    assert.equal((await ana("POST", "/api/driver/application", details)).status, 409);
    assert.equal((await upload(ana, KINDS[0], JPEG)).status, 200);
    const old = await ana("POST", "/api/driver/application", { ...details, insuranceExpires: "2020-01-01" });
    assert.deepEqual([old.status, Object.keys(old.data.fieldErrors)], [400, ["insuranceExpires"]]);
    assert.equal((await ana("POST", "/api/driver/application", details)).status, 200);
    for (const kind of KINDS) assert.equal((await upload(ben, kind, JPEG)).status, 200);
    assert.equal((await ben("POST", "/api/driver/application", details)).status, 200);
  });

  await t.test("changed documents have to be checked again", async () => {
    const seen = (await owner("GET", "/api/admin/accounts")).data.applications[id.ana].submittedAt;
    await upload(ana, "insurance", PDF);
    assert.equal((await approve("ana")).status, 409);
    await ana("POST", "/api/driver/application", details);
    assert.equal((await owner("POST", `/api/admin/accounts/${id.ana}`, { action: "approve", submittedAt: seen })).status, 409);

    assert.equal((await owner("POST", `/api/admin/accounts/${id.ana}`, { action: "changes", note: "The insurance photo is blurry" })).status, 200);
    assert.equal((await ana("GET", "/api/driver/application")).data.application.reviewNote, "The insurance photo is blurry");
    assert.equal((await approve("ana")).status, 409);
    assert.equal((await ana("POST", "/api/driver/application", details)).status, 200);
  });

  await t.test("the owner approves people", async () => {
    for (const who of ["staff", "ana", "ben"]) {
      assert.equal((await approve(who)).status, 200);
    }
    assert.equal((await signIn(staff, "staff")).status, 200);
    assert.equal((await signIn(ana, "ana")).status, 200);
    assert.equal((await signIn(ben, "ben")).status, 200);
  });

  await t.test("only the driver and the owner can open a driver's files", async () => {
    const path = `/api/admin/accounts/${id.ana}/documents/license_front`;
    for (const as of [guest, ana, ben, staff]) assert.equal((await as("GET", path)).status, 401);
    const file = await owner.raw("GET", path);
    assert.deepEqual([file.status, file.headers.get("content-type"), file.headers.get("cache-control")], [200, "image/jpeg", "private, no-store"]);
    assert.equal(Buffer.from(await file.arrayBuffer()).toString("base64"), JPEG);
    assert.match((await owner.raw("GET", path.replace("license_front", "insurance"))).headers.get("content-disposition"), /^attachment/);
    assert.equal((await ana.raw("GET", "/api/driver/application/documents/license_front")).status, 200);
    assert.equal((await staff("GET", "/api/driver/application")).status, 401);
    assert.ok(!JSON.stringify((await staff("GET", "/api/admin/data")).data).includes("Test Insurer"));
  });

  await t.test("declining a driver deletes their files", async () => {
    sql("DELETE FROM rate_limits");
    const eve = client();
    people.eve = person("eve");
    await guest("POST", "/api/auth/signup", { ...people.eve, role: "driver" });
    await signIn(eve, "eve");
    await upload(eve, "license_front", JPEG);
    const eveId = sql(`SELECT id FROM accounts WHERE email = '${people.eve.email}'`)[0].id;
    assert.equal((await owner("POST", `/api/admin/accounts/${eveId}`, { action: "decline" })).status, 200);
    assert.equal(sql(`SELECT COUNT(*) AS n FROM driver_documents WHERE account_id = '${eveId}'`)[0].n, 0);
    assert.equal((await eve("GET", "/api/driver/application")).status, 401);
  });

  const first = await book(guest);
  const second = await book(guest);

  await t.test("dispatch needs a staff account", async () => {
    for (const as of [guest, ana]) {
      assert.equal((await as("GET", "/api/admin/data")).status, 401);
      assert.equal((await as("PATCH", `/api/admin/bookings/${first.id}`, { driverId: id.ana })).status, 401);
      assert.equal((await as("PUT", "/api/admin/flat-rates", { airportCode: "DCA", cityZone: "reston", vehicleSlug: "sedan", oneWayFare: 1 })).status, 401);
      assert.equal((await as("POST", "/api/admin/vehicles", {})).status, 401);
    }
    assert.equal((await staff("GET", "/api/admin/data")).status, 200);
    assert.equal((await staff("GET", "/api/driver/rides")).status, 401);
  });

  await t.test("only the owner manages accounts", async () => {
    for (const as of [guest, ana, staff]) {
      assert.equal((await as("GET", "/api/admin/accounts")).status, 401);
      assert.equal((await as("POST", `/api/admin/accounts/${id.ana}`, { action: "reset" })).status, 401);
    }
    assert.equal((await owner("POST", `/api/admin/accounts/${id.owner}`, { action: "disable" })).status, 409);
  });

  await t.test("drivers get only their own rides", async () => {
    assert.equal((await staff("PATCH", `/api/admin/bookings/${first.id}`, { driverId: id.ana })).data.booking.status, "assigned");
    assert.equal((await staff("PATCH", `/api/admin/bookings/${second.id}`, { driverId: id.ben })).status, 200);
    assert.equal((await staff("PATCH", `/api/admin/bookings/${second.id}`, { driverId: id.staff })).status, 409);

    const list = (await ana("GET", "/api/driver/rides")).data.rides;
    assert.deepEqual(list.map((r) => r.id), [first.id]);
    for (const hidden of ["customerEmail", "estimatedFare", "finalFare", "paymentStatus", "stripePaymentIntentId"]) assert.ok(!(hidden in list[0]), hidden);

    assert.equal((await ana("GET", `/api/driver/rides/${first.id}`)).status, 200);
    const other = await ana("GET", `/api/driver/rides/${second.id}`);
    const missing = await ana("GET", "/api/driver/rides/00000000-0000-4000-8000-000000000000");
    assert.equal(other.status, 404);
    assert.deepEqual(other.data, missing.data);
    assert.equal((await ana("PATCH", `/api/driver/rides/${second.id}`, { status: "completed" })).status, 404);
    assert.equal((await guest("GET", `/api/driver/rides/${first.id}`)).status, 401);
    assert.equal(sql(`SELECT status FROM bookings WHERE id = '${second.id}'`)[0].status, "assigned");
  });

  await t.test("a reassigned ride disappears for the old driver", async () => {
    await staff("PATCH", `/api/admin/bookings/${second.id}`, { driverId: id.ana });
    assert.equal((await ben("GET", `/api/driver/rides/${second.id}`)).status, 404);
    assert.equal((await ana("GET", `/api/driver/rides/${second.id}`)).status, 200);
  });

  await t.test("drivers can move their own ride forward", async () => {
    assert.equal((await ana("PATCH", `/api/driver/rides/${first.id}`, { status: "completed" })).data.ride.customerPhone, null);
    assert.equal((await ana("PATCH", `/api/driver/rides/${first.id}`, { status: "en_route" })).status, 409);
  });

  await t.test("other websites can't send changes", async () => {
    const res = await staff("PATCH", `/api/admin/bookings/${second.id}`, { status: "cancelled" }, { origin: "https://evil.example" });
    assert.equal(res.status, 403);
  });

  await t.test("an unpaid booking can't be marked paid from the browser", async () => {
    assert.equal((await guest("POST", "/api/stripe/confirm", { bookingRef: second.bookingRef })).status, 409);
    assert.equal(sql(`SELECT payment_status FROM bookings WHERE id = '${second.id}'`)[0].payment_status, "unpaid");
  });

  await t.test("a password link works once and signs out old sessions", async () => {
    const { link } = (await owner("POST", `/api/admin/accounts/${id.ben}`, { action: "reset" })).data;
    const token = link.split("#")[1];
    assert.equal((await guest("POST", "/api/auth/reset", { token, password: "brand new password" })).status, 200);
    assert.equal((await guest("POST", "/api/auth/reset", { token, password: "another new password" })).status, 410);
    assert.equal((await ben("GET", "/api/driver/rides")).status, 401);
    assert.equal((await signIn(ben, "ben", "brand new password")).status, 200);
  });

  await t.test("turning off an account takes effect at once", async () => {
    assert.equal((await owner("POST", `/api/admin/accounts/${id.ana}`, { action: "disable" })).status, 200);
    assert.equal((await ana("GET", "/api/driver/rides")).status, 401);
    assert.equal((await signIn(client(), "ana")).status, 403);
    const [row] = sql(`SELECT driver_id, status FROM bookings WHERE id = '${second.id}'`);
    assert.deepEqual([row.driver_id, row.status], [null, "confirmed"]);
  });

  await t.test("repeated wrong passwords are blocked", async () => {
    sql("DELETE FROM rate_limits");
    const statuses = [];
    for (let i = 0; i < 9; i++) statuses.push((await signIn(client(), "staff", "wrong password")).status);
    assert.deepEqual(statuses, [...Array(8).fill(401), 429]);
  });

  await t.test("signing out ends the session", async () => {
    await staff("DELETE", "/api/auth");
    assert.equal((await staff("GET", "/api/admin/data")).status, 401);
  });
});
