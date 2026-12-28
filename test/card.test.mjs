import assert from "node:assert/strict";
import { test } from "node:test";
import { devices, entities, logbook, states } from "../scripts/mock-states.mjs";
import { load } from "./load.mjs";

const sl = load();

const makeHass = (st = states, extra = {}) => {
  const calls = [];
  return { calls, entities, devices, states: st, language: "en", callService: (...a) => calls.push(a), ...extra };
};

const newCard = (hass, config = {}, Cls = sl.SmartLockCard) => {
  const card = new Cls();
  card.setConfig({ entity: "lock.porte_entree", ...config });
  card.hass = hass;
  return card;
};

// A click on an element of the card, as composedPath() would report it.
const click = (card, dataset, extra = []) => {
  const el = { dataset };
  card._onClick({ composedPath: () => [el, ...extra], stopPropagation() {} });
  return el;
};

const plain = (v) => JSON.parse(JSON.stringify(v));

test("setConfig refuses an entity that is not a lock", () => {
  assert.throws(() => new sl.SmartLockCard().setConfig({ entity: "switch.x" }), /lock entity/);
});

test("the full card shows state, battery, door, integration and the Open button", () => {
  const html = newCard(makeHass()).shadowRoot.innerHTML;
  assert.match(html, /class="chip clickable ok[^"]*"[^>]*><span class="dot"><\/span><span class="t">Locked</);
  assert.match(html, /78 %/);
  // Locked: the state is in the header pill only, the hero's big line is the door sensor.
  assert.match(html, /class="state door clickable "[^>]*>Door closed</);
  assert.doesNotMatch(html, /class="state clickable ok"/);
  assert.match(html, />Nuki</);
  assert.match(html, /data-action="open"/);
  assert.match(html, /class="btn primary" data-action="unlock"/);
});

test("an unrelated state change does not rebuild the card", () => {
  const hass = makeHass();
  const card = newCard(hass);
  let renders = 0;
  const render = card._render.bind(card);
  card._render = () => {
    renders++;
    return render();
  };
  card.hass = { ...hass, states: { ...states, "light.elsewhere": { entity_id: "light.elsewhere", state: "on", attributes: {} } } };
  assert.equal(renders, 0);
  const batt = "sensor.porte_entree_batterie";
  card.hass = { ...hass, states: { ...states, [batt]: { ...states[batt], state: "77" } } };
  assert.equal(renders, 1);
  assert.match(card.shadowRoot.innerHTML, /77 %/);
});

test("the first lock (no entity configured) is cached but follows a new or renamed lock", () => {
  const hass = makeHass();
  assert.equal(sl.findLock(hass, {}).id, "lock.porte_entree");
  assert.equal(sl.findLock(hass, {}).id, "lock.porte_entree"); // same hass: served from the cache
  const added = { ...states, "lock.autre": { entity_id: "lock.autre", state: "locked", attributes: { friendly_name: "A gate" } } };
  assert.equal(sl.findLock(makeHass(added), {}).id, "lock.autre");
  const renamed = { ...states, "lock.garage": { ...states["lock.garage"], attributes: { ...states["lock.garage"].attributes, friendly_name: "A garage" } } };
  assert.equal(sl.findLock(makeHass(renamed), {}).id, "lock.garage");
});

test("the first lock: a new states object with the same registry keeps the lock list, a removed lock is seen", () => {
  const hass = makeHass();
  assert.equal(sl.findLock(hass, {}).id, "lock.porte_entree");
  // Every push brings a new states object: same registry, same count, a lock renamed → sorted again.
  const renamed = { ...states, "lock.garage": { ...states["lock.garage"], attributes: { ...states["lock.garage"].attributes, friendly_name: "A garage" } } };
  assert.equal(sl.findLock({ ...hass, states: renamed }, {}).id, "lock.garage");
  // A lock gone (fewer states): scanned again.
  const { "lock.garage": _gone, ...without } = renamed;
  assert.equal(sl.findLock({ ...hass, states: without }, {}).id, "lock.porte_entree");
});

test("a code format too long to be a sane pattern is not run as a regular expression", () => {
  const hass = makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked", attributes: { ...states["lock.porte_entree"].attributes, code_format: `(a+)+${"x".repeat(300)}` } } });
  const card = newCard(hass);
  let sent = null;
  card._confirm = { code: `(a+)+${"x".repeat(300)}`, text: "", run: (code) => (sent = code) };
  card._code = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!";
  card._confirmOk();
  assert.equal(sent, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!");
  assert.notEqual(card._codeError, true);
});

test("Lock runs right away; the requested state shows until the lock changes", () => {
  const hass = makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked" } });
  const card = newCard(hass);
  click(card, { action: "lock" });
  assert.deepEqual(plain(hass.calls), [["lock", "lock", { entity_id: "lock.porte_entree" }]]);
  assert.match(card.shadowRoot.innerHTML, />Locking</);
  card.hass = { ...hass, states: { ...hass.states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "locked" } } };
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Locking</);
  clearTimeout(card._pendingTimer);
});

test("Unlock asks for confirmation in the card, Cancel does nothing", () => {
  const hass = makeHass();
  const card = newCard(hass);
  click(card, { action: "unlock" });
  assert.equal(hass.calls.length, 0);
  assert.match(card.shadowRoot.innerHTML, /class="dialog-open"/);
  assert.match(card.shadowRoot.innerHTML, /Unlock Front door\?/);
  click(card, { action: "confirm_cancel" });
  assert.equal(hass.calls.length, 0);
  assert.doesNotMatch(card.shadowRoot.innerHTML, /dialog-open/);
});

test("confirming Open pulls the latch once", () => {
  const hass = makeHass();
  const card = newCard(hass);
  click(card, { action: "open" });
  // Clicks elsewhere in the card do nothing while the popup is open.
  click(card, { action: "lock" });
  assert.equal(hass.calls.length, 0);
  click(card, { action: "confirm_ok" });
  assert.deepEqual(plain(hass.calls), [["lock", "open", { entity_id: "lock.porte_entree" }]]);
  click(card, { action: "confirm_ok" });
  assert.equal(hass.calls.length, 1);
  clearTimeout(card._pendingTimer);
});

test("confirm: [] runs every action without asking", () => {
  const hass = makeHass();
  const card = newCard(hass, { confirm: [] });
  click(card, { action: "unlock" });
  assert.deepEqual(plain(hass.calls), [["lock", "unlock", { entity_id: "lock.porte_entree" }]]);
  clearTimeout(card._pendingTimer);
});

test("a lock with a code format asks for the code and checks it", () => {
  const hass = makeHass();
  const card = newCard(hass, { entity: "lock.garage" });
  click(card, { action: "lock" });
  assert.match(card.shadowRoot.innerHTML, /name="code"[^>]*inputmode="numeric"/);
  // The code is never written into the HTML.
  card._code = "12";
  click(card, { action: "confirm_ok" });
  assert.equal(hass.calls.length, 0);
  assert.match(card.shadowRoot.innerHTML, /Invalid code/);
  assert.doesNotMatch(card.shadowRoot.innerHTML, /value="12"/);
  card._code = "1234";
  click(card, { action: "confirm_ok" });
  assert.deepEqual(plain(hass.calls), [["lock", "lock", { entity_id: "lock.garage", code: "1234" }]]);
  clearTimeout(card._pendingTimer);
});

test("a failed call drops the requested state and leaves no unhandled rejection", async () => {
  const hass = makeHass(states, { callService: () => Promise.reject(new Error("wrong code")) });
  const card = newCard(hass, { confirm: [] });
  click(card, { action: "unlock" });
  assert.match(card.shadowRoot.innerHTML, />Unlocking</);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(card._pending, null);
  assert.match(card.shadowRoot.innerHTML, /class="chip clickable ok[^"]*"[^>]*><span class="dot"><\/span><span class="t">Locked</);
  clearTimeout(card._pendingTimer);
});

test("Lock on a locked lock is sent without showing Locking", () => {
  const hass = makeHass();
  const card = newCard(hass);
  click(card, { action: "lock" });
  assert.deepEqual(plain(hass.calls), [["lock", "lock", { entity_id: "lock.porte_entree" }]]);
  assert.equal(card._pending, undefined);
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Locking</);
});

test("while a request runs the buttons are disabled and a second click sends nothing", () => {
  const hass = makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked" } });
  const card = newCard(hass);
  click(card, { action: "lock" });
  assert.match(card.shadowRoot.innerHTML, /data-action="lock" disabled/);
  click(card, { action: "lock" });
  click(card, { action: "unlock" });
  assert.equal(hass.calls.length, 1);
  clearTimeout(card._pendingTimer);
});

test("a lock stuck in locking / unlocking / opening by its integration keeps its buttons usable", () => {
  for (const stuck of ["locking", "unlocking", "opening"]) {
    const hass = makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: stuck } });
    for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
      const html = newCard(hass, { confirm: [] }, Cls).shadowRoot.innerHTML;
      assert.match(html, /data-action="(un)?lock"/, `${stuck} ${Cls.name}`);
      assert.doesNotMatch(html, / disabled/, `${stuck} ${Cls.name}`);
      assert.match(html, /class="btn[^"]* busy"/, `${stuck} ${Cls.name}`);
    }
    // The command can be sent again from the card.
    const card = newCard(hass, { confirm: [] });
    click(card, { action: "lock" });
    assert.equal(hass.calls.length, 1, stuck);
    clearTimeout(card._pendingTimer);
  }
});

test("the buttons are enabled again once the card's request has run out", () => {
  const hass = makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked" } });
  const card = newCard(hass);
  click(card, { action: "lock" });
  assert.match(card.shadowRoot.innerHTML, /data-action="lock" disabled/);
  clearTimeout(card._pendingTimer);
  card._pending.until = Date.now() - 1;
  card._update();
  assert.doesNotMatch(card.shadowRoot.innerHTML, / disabled/);
  click(card, { action: "lock" });
  assert.equal(hass.calls.length, 2);
  clearTimeout(card._pendingTimer);
});

test("a card reattached while its request runs still drops Locking once the request runs out", async () => {
  const hass = makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked" } });
  const card = newCard(hass);
  card.connectedCallback();
  click(card, { action: "lock" });
  assert.match(card.shadowRoot.innerHTML, /data-action="lock" disabled/);
  // View switch: detached, then attached again before the request runs out. The lock never moves, hass is the same.
  card.disconnectedCallback();
  card._pending.until = Date.now() + 50;
  card.connectedCallback();
  await new Promise((r) => setTimeout(r, 300));
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Locking</);
  assert.doesNotMatch(card.shadowRoot.innerHTML, / disabled/);
  card.disconnectedCallback();
});

test("a request that ran out while the card was detached is dropped right after reattaching", async () => {
  const hass = makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked" } });
  const card = newCard(hass);
  card.connectedCallback();
  click(card, { action: "lock" });
  card.disconnectedCallback();
  card._pending.until = Date.now() - 1000;
  card.connectedCallback();
  card.connectedCallback(); // attached twice (editor preview): a single timer
  await new Promise((r) => setTimeout(r, 300));
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Locking</);
  card.disconnectedCallback();
});

test("reattaching a card with no request running arms no request timer", () => {
  const card = newCard(makeHass());
  card.connectedCallback();
  assert.equal(card._pendingTimer, undefined);
  card.disconnectedCallback();
});

test("Open on a lock that never reports opening drops Opening shortly after the call", async () => {
  const hass = makeHass(states, { callService: () => Promise.resolve() });
  const card = newCard(hass, { confirm: [] });
  click(card, { action: "open" });
  assert.match(card.shadowRoot.innerHTML, />Opening</);
  await new Promise((r) => setTimeout(r, 4200));
  assert.equal(card._pending, null);
  assert.match(card.shadowRoot.innerHTML, /class="chip clickable ok[^"]*"[^>]*><span class="dot"><\/span><span class="t">Locked</);
  clearTimeout(card._pendingTimer);
});

test("the battery bar stays within 0-100 % and the header badge is a keyboard button", () => {
  const batt = "sensor.porte_entree_batterie";
  const html = newCard(makeHass({ ...states, [batt]: { ...states[batt], state: "104" } })).shadowRoot.innerHTML;
  assert.match(html, /style="width:100%"/);
  assert.match(html, /class="badge clickable ok"[^>]*role="button" tabindex="0"/);
});

test("Enter confirms the code, except with the focus on Cancel", () => {
  const hass = makeHass();
  const card = newCard(hass, { entity: "lock.garage" });
  click(card, { action: "lock" });
  card._code = "1234";
  // Tab put the focus on Cancel: Enter must not send the code.
  card.shadowRoot.activeElement = { dataset: { action: "confirm_cancel" } };
  sl.window.fire("keydown", { key: "Enter", preventDefault() {} });
  assert.equal(hass.calls.length, 0);
  assert.notEqual(card._confirm, null);
  card.shadowRoot.activeElement = { dataset: {} };
  sl.window.fire("keydown", { key: "Enter", preventDefault() {} });
  assert.deepEqual(plain(hass.calls), [["lock", "lock", { entity_id: "lock.garage", code: "1234" }]]);
  clearTimeout(card._pendingTimer);
});

test("Escape closes the popup", () => {
  const card = newCard(makeHass());
  click(card, { action: "unlock" });
  sl.window.fire("keydown", { key: "Escape", stopPropagation() {} });
  assert.equal(card._confirm, null);
});

test("settings: switches toggle, buttons ask first", () => {
  const hass = makeHass();
  const card = newCard(hass, { collapsed: [] });
  assert.match(card.shadowRoot.innerHTML, /class="btn on" data-action="toggle" data-entity="switch.porte_entree_verrouillage_auto"/);
  assert.match(card.shadowRoot.innerHTML, />Auto lock</);
  click(card, { action: "toggle", entity: "switch.porte_entree_mode_nuit" });
  assert.deepEqual(plain(hass.calls), [["homeassistant", "toggle", { entity_id: "switch.porte_entree_mode_nuit" }]]);
});

test("sections fold back on a click outside, not inside the more-info dialog", () => {
  const card = newCard(makeHass());
  card.connectedCallback();
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Auto lock</);
  click(card, { action: "toggle_section", section: "settings" });
  assert.match(card.shadowRoot.innerHTML, />Auto lock</);
  card._outside.tap({ composedPath: () => [{ tagName: "DIV" }, { tagName: "HA-MORE-INFO-DIALOG" }] });
  assert.equal(card._toggled.size, 1);
  card._outside.tap({ composedPath: () => [{ tagName: "DIV" }] });
  assert.equal(card._toggled.size, 0);
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Auto lock</);
});

test("activity reads the logbook when unfolded", async () => {
  const asked = [];
  const callWS = async (msg) => {
    asked.push(msg);
    return logbook;
  };
  const hass = makeHass(states, { callWS });
  const card = newCard(hass);
  assert.equal(asked.length, 0);
  click(card, { action: "toggle_section", section: "activity" });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(asked[0].type, "logbook/get_events");
  assert.deepEqual([...asked[0].entity_ids], ["lock.porte_entree"]);
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /Leaving home/);
  assert.match(html, /from Home Assistant/);
  assert.equal((html.match(/class="act /g) || []).length, logbook.length);
});

test("jammed lock: red state and alert", () => {
  const st = { ...states, "lock.garage": { ...states["lock.garage"], state: "jammed" } };
  const html = newCard(makeHass(st), { entity: "lock.garage", illustration: false }).shadowRoot.innerHTML;
  assert.match(html, /chip clickable crit/);
  assert.match(html, /The lock is jammed/);
  // Illustrated header: the icon and the state word in red, the alert icon.
  const banner = newCard(makeHass(st), { entity: "lock.garage" }).shadowRoot.innerHTML;
  assert.match(banner, /class="badge clickable crit"[^>]*><svg class="icon "[^>]*><path d="M13 14H11V9H13/);
  assert.match(banner, /class="chip clickable crit"[^>]*title="Jammed"/);
});

test("door open while the lock is unlocked: warning on the full and mini cards", () => {
  const set = (lock, door) => ({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: lock }, "binary_sensor.porte_entree_porte": { ...states["binary_sensor.porte_entree_porte"], state: door } });
  const full = (st) => newCard(makeHass(st)).shadowRoot.innerHTML;
  const mini = (st) => newCard(makeHass(st), {}, sl.SmartLockMiniCard).shadowRoot.innerHTML;
  for (const lock of ["unlocked", "open"]) {
    const html = full(set(lock, "on"));
    assert.match(html, /class="alert-line warn clickable" data-entity="binary_sensor\.porte_entree_porte"/, lock);
    assert.match(html, /The door is open while the lock is unlocked\./, lock);
    // Not by color only: the warning is also in words, for screen readers.
    assert.match(mini(set(lock, "on")), /class="more warn" title="The door is open while the lock is unlocked\.">Door open<span class="sr"> · The door is open while the lock is unlocked\.<\/span>/, lock);
  }
  // Locked with the door open, or unlocked with the door closed: no warning.
  for (const [lock, door] of [["locked", "on"], ["unlocked", "off"]]) {
    assert.doesNotMatch(full(set(lock, door)), /class="alert-line/, `${lock}/${door}`);
    assert.doesNotMatch(mini(set(lock, door)), /more warn/, `${lock}/${door}`);
  }
  // A jammed lock keeps its own alert.
  assert.match(full(set("jammed", "on")), /class="alert-line crit[\s\S]*The lock is jammed/);
  // No door sensor: nothing to warn about.
  const noDoor = { ...set("unlocked", "on") };
  delete noDoor["binary_sensor.porte_entree_porte"];
  assert.doesNotMatch(full(noDoor), /class="alert-line/);
});

test("a lock in an unknown state keeps its Lock / Unlock buttons; an unavailable one has none", () => {
  const set = (state) => ({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state } });
  const full = (st) => newCard(makeHass(st)).shadowRoot.innerHTML;
  const mini = (st) => newCard(makeHass(st), {}, sl.SmartLockMiniCard).shadowRoot.innerHTML;
  assert.match(full(set("unknown")), /data-action="lock"[\s\S]*data-action="unlock"/);
  assert.match(mini(set("unknown")), /btn round primary" data-action="lock"/);
  assert.doesNotMatch(full(set("unavailable")), /data-action="(lock|unlock|open)"/);
  assert.doesNotMatch(mini(set("unavailable")), /data-action="(lock|unlock|open)"/);
});

test("unlocked_alert: warning once the lock has stayed unlocked longer than the delay", () => {
  const at = (state, min) => ({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state, last_changed: new Date(Date.now() - min * 60e3).toISOString() } });
  // No door sensor: the door warning does not take the place of this one.
  const noDoor = (st) => {
    const out = { ...st };
    delete out["binary_sensor.porte_entree_porte"];
    return out;
  };
  // Each card is detached once read, which stops the timer it armed for the end of the delay.
  const html = (st, config, Cls) => {
    const card = newCard(makeHass(noDoor(st)), config, Cls);
    card.disconnectedCallback();
    return card.shadowRoot.innerHTML;
  };
  const full = (st, config) => html(st, config);
  const mini = (st, config) => html(st, config, sl.SmartLockMiniCard);
  const config = { unlocked_alert: 10 };
  for (const state of ["unlocked", "open"]) {
    assert.match(full(at(state, 12), config), /class="alert-line warn clickable" data-entity="lock\.porte_entree"[^>]*>[\s\S]*Unlocked for more than 10 min\./, state);
    assert.match(mini(at(state, 12), config), /class="more warn" title="Unlocked for more than 10 min\.">[^<]*<span class="sr"> · Unlocked for more than 10 min\.<\/span>/, state);
  }
  // Not yet, locked, or the option is off: nothing.
  for (const [st, cfg] of [
    [at("unlocked", 5), config],
    [at("locked", 60), config],
    [at("unlocked", 60), {}],
  ]) {
    assert.doesNotMatch(full(st, cfg), /class="alert-line/);
    assert.doesNotMatch(mini(st, cfg), /more warn|class="sr"/);
  }
  // Translated.
  assert.match(full(at("unlocked", 30), { ...config, language: "fr" }), /Déverrouillée depuis plus de 10 min\./);
});

test("unlocked_alert: the card re-renders when the delay runs out, and stops its timer when removed", () => {
  const st = { ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked", last_changed: new Date(Date.now() - 9 * 60e3).toISOString() } };
  delete st["binary_sensor.porte_entree_porte"];
  const card = newCard(makeHass(st), { unlocked_alert: 10 });
  assert.ok(card._alertTimer, "a timer is armed for the end of the delay");
  assert.doesNotMatch(card.shadowRoot.innerHTML, /Unlocked for more than/);
  // The delay runs out: the timer's re-render shows the warning.
  st["lock.porte_entree"].last_changed = new Date(Date.now() - 11 * 60e3).toISOString();
  card._update();
  assert.match(card.shadowRoot.innerHTML, /Unlocked for more than 10 min\./);
  card.disconnectedCallback();
  // Locked: no timer.
  const locked = newCard(makeHass(), { unlocked_alert: 10 });
  assert.equal(locked._alertTimer, undefined);
});

// Unlocked `secs` seconds ago, with a 3-minute auto-lock delay entity on the Nuki device.
const relockHass = (secs, extra = {}) => {
  const ents = { ...entities, "number.porte_entree_auto_lock_delay": { entity_id: "number.porte_entree_auto_lock_delay", device_id: "nuki", platform: "nuki", translation_key: "auto_lock_delay" } };
  const st = {
    ...states,
    "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked", last_changed: new Date(Date.now() - secs * 1e3).toISOString() },
    "number.porte_entree_auto_lock_delay": { entity_id: "number.porte_entree_auto_lock_delay", state: "3", attributes: { unit_of_measurement: "min" } },
    ...extra,
  };
  return makeHass(st, { entities: ents });
};

test("auto-lock: countdown from the device's delay while unlocked, ticking every second", (t) => {
  const card = newCard(relockHass(40));
  const mini = newCard(relockHass(40), {}, sl.SmartLockMiniCard);
  t.after(() => {
    card.disconnectedCallback();
    mini.disconnectedCallback();
  });
  assert.match(card.shadowRoot.innerHTML, /class="line relock">.*Locks again in 2:(19|20)</);
  assert.ok(card._relockTimer, "a one-second timer is armed");
  // The delay entity stays among the settings.
  assert.ok(sl.describe(card._hass, {}, "lock.porte_entree").settings.includes("number.porte_entree_auto_lock_delay"));
  assert.match(mini.shadowRoot.innerHTML, /class="more">Locks again in 2:(19|20)/);
});

test("auto-lock: nothing while locked, with the switch off, or once the delay is past; auto_lock_delay overrides", (t) => {
  const none = (card) => {
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Locks again/);
    assert.equal(card._relockTimer, undefined);
  };
  none(newCard(makeHass()));
  none(newCard(relockHass(400)));
  const sw = "switch.porte_entree_verrouillage_auto";
  none(newCard(relockHass(40, { [sw]: { ...states[sw], state: "off" } })));
  // No delay entity on the device: the configured delay (seconds) counts, whatever the switch says.
  const card = newCard(makeHass({ ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked", last_changed: new Date(Date.now() - 10e3).toISOString() } }), { auto_lock_delay: 3725 });
  t.after(() => card.disconnectedCallback());
  assert.match(card.shadowRoot.innerHTML, /Locks again in 1:01:(54|55)</);
});

test("editor: auto_lock_delay is a number of seconds", () => {
  const ed = sl.SmartLockCard.getConfigElement();
  ed._hass = makeHass();
  ed._config = { entity: "lock.porte_entree" };
  assert.equal(ed._schema().find((f) => f.name === "auto_lock_delay").selector.number.unit_of_measurement, "s");
});

test("mini card: the model picture is the icon, the mdi badge only a fallback, detail button at the top right", () => {
  const card = newCard(makeHass(), { illustration: false }, sl.SmartLockMiniCard);
  const html = card.shadowRoot.innerHTML;
  assert.match(html, /class="picture clickable"/, "the compact mini shows the model picture as its icon");
  assert.doesNotMatch(html, /class="badge/, "no mdi badge when the picture is shown");
  assert.match(html, /\.mini \.zoom \{ align-self: flex-start; \}/);
  assert.deepEqual(plain(card.getGridOptions()), { columns: 6, min_columns: 6, rows: "auto" });
  click(card, { action: "zoom" });
  assert.deepEqual(plain(card.getGridOptions()), { columns: 12, min_columns: 6, rows: "auto" });
  // With the picture off, the mdi badge comes back as the icon (40 px, never shrunk).
  const noPic = newCard(makeHass(), { show_picture: false, illustration: false }, sl.SmartLockMiniCard).shadowRoot.innerHTML;
  assert.match(noPic, /<div class="badge clickable ok" data-entity="lock\.porte_entree" role="button" tabindex="0" aria-label="Locked">/);
  assert.match(noPic, /\.badge \{ width: 40px; height: 40px;/);
  // Neither picture nor badge: no icon at all.
  assert.doesNotMatch(
    newCard(makeHass(), { show_picture: false, show_icon: false, illustration: false }, sl.SmartLockMiniCard).shadowRoot.innerHTML,
    /class="(badge|picture)/,
  );
});

test("editor: unlocked_alert is a number of minutes on both cards", () => {
  for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
    const ed = Cls.getConfigElement();
    ed._hass = makeHass();
    ed._config = { entity: "lock.porte_entree" };
    const field = ed._schema().find((f) => f.name === "unlocked_alert");
    assert.equal(field.selector.number.unit_of_measurement, "min");
  }
});

test("editor: the mini card offers the full card's options its detail view uses, and code stays YAML only", () => {
  const names = (schema) => schema.flatMap((f) => (f.schema ? names(f.schema) : [f.name]));
  const fields = (Cls) => {
    const ed = Cls.getConfigElement();
    ed._hass = makeHass();
    ed._config = { entity: "lock.porte_entree" };
    return names(ed._schema());
  };
  const full = fields(sl.SmartLockCard);
  const mini = fields(sl.SmartLockMiniCard);
  for (const n of full) assert.ok(mini.includes(n), n);
  for (const n of ["zoom", "show_details", "show_settings", "show_activity", "collapsed"]) assert.ok(mini.includes(n), n);
  assert.ok(!full.includes("code") && !mini.includes("code"));
});

test("French strings", () => {
  const html = newCard(makeHass(), { language: "fr" }).shadowRoot.innerHTML;
  assert.match(html, />Verrouillée</);
  assert.match(html, /Porte fermée/);
});

test("I18N parity: every language has exactly the keys, array lengths and placeholders of en", () => {
  const keys = Object.keys(sl.STRINGS.en).sort();
  const vars = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
  assert.deepEqual(Object.keys(sl.STRINGS).sort(), ["bg", "cs", "da", "de", "el", "en", "es", "fr", "hu", "it", "lv", "nl", "pl", "pt", "ro", "ru", "sk", "sl", "sr", "sr-Latn", "sv", "uk"]);
  for (const l of ["fr", "de", "es", "sr", "sr-Latn", "it", "nl", "pt", "pl", "ro", "da", "sv", "bg", "ru", "uk", "hu", "sk", "cs", "sl", "lv", "el"]) {
    assert.ok(sl.STRINGS[l], l);
    assert.deepEqual(Object.keys(sl.STRINGS[l]).sort(), keys, l);
    for (const k of keys) {
      const en = sl.STRINGS.en[k];
      const v = sl.STRINGS[l][k];
      assert.equal(Array.isArray(v), Array.isArray(en), `${l}.${k}`);
      if (Array.isArray(en)) assert.equal(v.length, en.length, `${l}.${k}`);
      assert.equal(vars(v), vars(en), `${l}.${k}`);
      for (const x of [v].flat()) assert.ok(String(x).trim(), `${l}.${k} is empty`);
    }
  }
});

test("Serbian: no Latin letters in sr, no Cyrillic in sr-Latn (placeholders and brand names aside)", () => {
  const strip = (s) => String(s).replace(/\{\w+\}/g, "").replace(/Home Assistant/g, "");
  for (const [k, v] of Object.entries(sl.STRINGS.sr)) assert.doesNotMatch(strip(v), /[A-Za-z]/, `sr.${k}`);
  for (const [k, v] of Object.entries(sl.STRINGS["sr-Latn"])) assert.doesNotMatch(strip(v), /[\u0400-\u04FF]/, `sr-Latn.${k}`);
});

test("language resolution: full code, then the part before the dash, then en", () => {
  const hassIn = (language) => ({ language, locale: { language } });
  assert.equal(sl.lang(null, { language: "fr-FR" }), "fr");
  assert.equal(sl.lang(null, { language: "sr-Latn" }), "sr-Latn");
  assert.equal(sl.lang(null, { language: "sr" }), "sr");
  assert.equal(sl.lang(null, { language: "pt-BR" }), "pt");
  assert.equal(sl.lang(hassIn("sr-Latn"), {}), "sr-Latn");
  assert.equal(sl.lang(hassIn("sr"), {}), "sr");
  assert.equal(sl.lang(hassIn("fr-FR"), {}), "fr");
  assert.equal(sl.lang(hassIn("pt-BR"), {}), "pt");
  // Italian, Dutch, European Portuguese and Polish; Brazilian Portuguese falls back to European Portuguese.
  assert.equal(sl.lang(hassIn("it-IT"), {}), "it");
  assert.equal(sl.lang(hassIn("nl-BE"), {}), "nl");
  assert.equal(sl.lang(hassIn("pt"), {}), "pt");
  assert.equal(sl.lang(hassIn("pl-PL"), {}), "pl");
  assert.equal(sl.lang(null, { language: "it-IT" }), "it");
  assert.equal(sl.lang(null, { language: "nl-BE" }), "nl");
  assert.equal(sl.lang(null, { language: "pt" }), "pt");
  assert.equal(sl.lang(null, { language: "pl-PL" }), "pl");
  // Romanian, Danish, Swedish, Bulgarian, Russian, Ukrainian, Hungarian, Slovak, Czech, Slovenian, Latvian
  // and Greek, from Home Assistant and from the language option.
  for (const l of ["ro", "da", "sv", "bg", "ru", "uk", "hu", "sk", "cs", "sl", "lv", "el"]) {
    assert.equal(sl.lang(hassIn(l), {}), l);
    assert.equal(sl.lang(hassIn(`${l}-XX`), {}), l);
    assert.equal(sl.lang(null, { language: l }), l);
  }
  assert.equal(sl.lang(hassIn("ja"), {}), "en");
  assert.equal(sl.lang(null, { language: "ja" }), "en");
  // The card option wins over Home Assistant.
  assert.equal(sl.lang(hassIn("sr-Latn"), { language: "de" }), "de");
});

test("Serbian strings: Cyrillic for sr, Latin for sr-Latn, relative times included", () => {
  const recent = { ...states, "lock.porte_entree": { ...states["lock.porte_entree"], last_changed: new Date(Date.now() - 5 * 60e3).toISOString() } };
  let html = newCard(makeHass(recent, { language: "sr", locale: { language: "sr" } })).shadowRoot.innerHTML;
  assert.match(html, />Закључано</);
  assert.match(html, /Врата затворена/);
  assert.match(html, /пре 5 минута/);
  html = newCard(makeHass(recent, { language: "sr-Latn", locale: { language: "sr-Latn" } })).shadowRoot.innerHTML;
  assert.match(html, />Zaključano</);
  assert.match(html, /Vrata zatvorena/);
  assert.match(html, /pre 5 minuta/);
  assert.doesNotMatch(html, /[\u0400-\u04FF]/);
});

test("editor: Serbian language options", () => {
  for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
    const ed = Cls.getConfigElement();
    ed._hass = makeHass();
    ed._config = { entity: "lock.porte_entree", language: "sr-Latn" };
    const field = JSON.stringify(ed._schema().find((f) => f.name === "language"));
    assert.match(field, /"value":"sr","label":"Српски"/);
    assert.match(field, /"value":"sr-Latn","label":"Srpski \(latinica\)"/);
    assert.match(field, /"label":"Automatski"/);
  }
});

test("editor: Italian, Dutch, Portuguese and Polish language options", () => {
  for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
    const ed = Cls.getConfigElement();
    ed._hass = makeHass();
    ed._config = { entity: "lock.porte_entree", language: "pl" };
    const field = JSON.stringify(ed._schema().find((f) => f.name === "language"));
    assert.match(field, /"value":"it","label":"Italiano"/);
    assert.match(field, /"value":"nl","label":"Nederlands"/);
    assert.match(field, /"value":"pt","label":"Português \(Portugal\)"/);
    assert.match(field, /"value":"pl","label":"Polski"/);
    assert.match(field, /"label":"Automatycznie"/);
  }
});

test("Italian, Dutch, Portuguese and Polish strings", () => {
  const cases = [
    ["it-IT", />Bloccata</, /Porta chiusa/],
    ["nl-BE", />Vergrendeld</, /Deur dicht/],
    ["pt-PT", />Trancada</, /Porta fechada/],
    ["pl-PL", />Zablokowany</, /Drzwi zamknięte/],
  ];
  for (const [language, state, door] of cases) {
    const html = newCard(makeHass({ ...states }, { language, locale: { language } })).shadowRoot.innerHTML;
    assert.match(html, state, language);
    assert.match(html, door, language);
  }
});

test("editor: Romanian, Danish, Swedish, Bulgarian, Russian, Ukrainian, Hungarian, Slovak, Czech, Slovenian, Latvian and Greek language options", () => {
  for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
    const ed = Cls.getConfigElement();
    ed._hass = makeHass();
    ed._config = { entity: "lock.porte_entree", language: "el" };
    const field = JSON.stringify(ed._schema().find((f) => f.name === "language"));
    assert.match(field, /"value":"ro","label":"Română"/);
    assert.match(field, /"value":"da","label":"Dansk"/);
    assert.match(field, /"value":"sv","label":"Svenska"/);
    assert.match(field, /"value":"bg","label":"Български"/);
    assert.match(field, /"value":"ru","label":"Русский"/);
    assert.match(field, /"value":"uk","label":"Українська"/);
    assert.match(field, /"value":"hu","label":"Magyar"/);
    assert.match(field, /"value":"sk","label":"Slovenčina"/);
    assert.match(field, /"value":"cs","label":"Čeština"/);
    assert.match(field, /"value":"sl","label":"Slovenščina"/);
    assert.match(field, /"value":"lv","label":"Latviešu"/);
    assert.match(field, /"value":"el","label":"Ελληνικά"/);
    assert.match(field, /"label":"Αυτόματη"/);
  }
});

test("Romanian, Danish, Swedish, Bulgarian, Russian, Ukrainian, Hungarian, Slovak, Czech, Slovenian, Latvian and Greek strings", () => {
  const cases = [
    ["ro", />Încuiat</, /Ușă închisă/],
    ["da", />Låst</, /Dør lukket/],
    ["sv", />Låst</, /Dörr stängd/],
    ["bg", />Заключено</, /Затворена врата/],
    ["ru", />Заперт</, /Дверь закрыта/],
    ["uk", />Замкнено</, /Двері зачинені/],
    ["hu", />Bezárva</, /Ajtó csukva/],
    ["sk", />Zamknuté</, /Dvere zatvorené/],
    ["cs", />Zamčeno</, /Dveře zavřené/],
    ["sl", />Zaklenjeno</, /Vrata zaprta/],
    ["lv", />Aizslēgta</, /Durvis aizvērtas/],
    ["el", />Κλειδωμένη</, /Πόρτα κλειστή/],
  ];
  for (const [language, state, door] of cases) {
    const html = newCard(makeHass({ ...states }, { language, locale: { language } })).shadowRoot.innerHTML;
    assert.match(html, state, language);
    assert.match(html, door, language);
  }
});

test("German and Spanish strings", () => {
  let html = newCard(makeHass(), { language: "de" }).shadowRoot.innerHTML;
  assert.match(html, />Verriegelt</);
  assert.match(html, /Tür geschlossen/);
  html = newCard(makeHass({ ...states }, { language: "es-ES" })).shadowRoot.innerHTML;
  assert.match(html, />Bloqueada</);
  assert.match(html, /Puerta cerrada/);
});

test("mini card: one toggle button, Open, and the detail button switches to the full card", () => {
  const card = newCard(makeHass(), {}, sl.SmartLockMiniCard);
  let html = card.shadowRoot.innerHTML;
  assert.match(html, /btn round primary" data-action="unlock"/);
  assert.doesNotMatch(html, /data-action="lock"/);
  assert.match(html, /data-action="open"/);
  assert.equal(card.getCardSize(), 2);
  click(card, { action: "zoom" });
  html = card.shadowRoot.innerHTML;
  assert.match(html, /class="hero"/);
  assert.equal(card.getCardSize(), 6);
  card._unzoom.tap({ composedPath: () => [{ tagName: "DIV" }] });
  assert.doesNotMatch(card.shadowRoot.innerHTML, /class="hero"/);
});

test("zoom: false removes the detail button; show_open: false hides Open", () => {
  const html = newCard(makeHass(), { zoom: false, show_open: false }, sl.SmartLockMiniCard).shadowRoot.innerHTML;
  assert.doesNotMatch(html, /class="zoom"/);
  assert.doesNotMatch(html, /data-action="open"/);
});

test("a binary keypad battery reads OK / Low", () => {
  const html = newCard(makeHass()).shadowRoot.innerHTML;
  assert.match(html, /Keypad battery<\/div><div class="v">Battery OK</);
});

test("image: automatic family, a preset, your own picture or none", () => {
  const src = (config) => newCard(makeHass(), config).shadowRoot.innerHTML.match(/<div class="picture[^>]*><img src="([^"]*)"/)?.[1];
  assert.match(decodeURIComponent(src({})), /#fbfbfa/);
  assert.match(decodeURIComponent(src({ image: "keypad" })), /cx="48" cy="46"/);
  assert.equal(src({ image: "/local/serrure.png" }), "/local/serrure.png");
  assert.equal(src({ image: "none" }), undefined);
});

test("activity: a logbook read that failed is tried again when the section is unfolded again", async () => {
  let calls = 0;
  const callWS = async () => {
    calls++;
    if (calls === 1) throw new Error("connection lost");
    return logbook;
  };
  const card = newCard(makeHass(states, { callWS }), { collapsed: [] });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls, 1);
  assert.match(card.shadowRoot.innerHTML, /Could not read the logbook/);
  // Re-renders while it stays unfolded do not hammer a failing connection.
  card._html = "";
  card._update();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls, 1);
  click(card, { action: "toggle_section", section: "activity" });
  click(card, { action: "toggle_section", section: "activity" });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls, 2);
  assert.match(card.shadowRoot.innerHTML, /Leaving home/);
});

test("activity: an unfold after a successful read does not read the logbook again", async () => {
  let calls = 0;
  const card = newCard(makeHass(states, { callWS: async () => (calls++, logbook) }), { collapsed: [] });
  await new Promise((r) => setTimeout(r, 0));
  click(card, { action: "toggle_section", section: "activity" });
  click(card, { action: "toggle_section", section: "activity" });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls, 1);
});

// Every element that opens a more-info dialog or acts is reachable from the keyboard (Enter / Space on role=button).
const clickables = (html) => [...html.matchAll(/<(\w+)([^>]*class="[^"]*\bclickable\b[^"]*"[^>]*)>/g)].map((m) => m[0]);

test("keyboard: every clickable part of the full card is a focusable button", () => {
  // Unlocking (the state stays big in the hero, the door on its own line), door open.
  const st = {
    ...states,
    "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocking" },
    "binary_sensor.porte_entree_porte": { ...states["binary_sensor.porte_entree_porte"], state: "on" },
  };
  const card = newCard(makeHass(st, { callWS: async () => logbook }), { collapsed: [], illustration: false });
  return new Promise((r) => setTimeout(r, 0)).then(() => {
    const html = card.shadowRoot.innerHTML;
    const tags = clickables(html);
    // Badge, chip, picture, state, battery, door, tiles, activity rows.
    for (const cls of ["badge", "chip", "picture", "state", "batt", "line", "tile", "act"])
      assert.ok(
        tags.some((t) => t.includes(`class="${cls} `)),
        `no clickable .${cls}`,
      );
    for (const t of tags) {
      assert.match(t, /role="button"/, t);
      assert.match(t, /tabindex="0"/, t);
    }
    // The picture has no text: it is named after the lock.
    assert.match(html, /class="picture clickable"[^>]*aria-label="Front door"/);
  });
});

test("keyboard: the mini card name and state line are focusable buttons", () => {
  const html = newCard(makeHass(), {}, sl.SmartLockMiniCard).shadowRoot.innerHTML;
  const tags = clickables(html);
  for (const cls of ["name", "sub", "batt"]) assert.ok(tags.some((t) => t.includes(`class="${cls} `)), `no clickable .${cls}`);
  for (const t of tags) assert.match(t, /role="button" tabindex="0"/, t);
});

test("settings switches expose their state (aria-pressed)", () => {
  const card = newCard(makeHass(), { collapsed: [] });
  const html = card.shadowRoot.innerHTML;
  const toggles = [...html.matchAll(/<button[^>]*data-action="toggle"[^>]*>/g)].map((m) => m[0]);
  assert.ok(toggles.length > 0);
  for (const b of toggles) assert.match(b, /aria-pressed="(true|false)"/);
  assert.ok(toggles.some((b) => /class="btn on"[^>]*aria-pressed="true"/.test(b)));
});

test("editor: picture options only with the picture, Open and confirm only with the buttons", () => {
  for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
    const ed = Cls.getConfigElement();
    ed._hass = makeHass();
    const names = (config) => {
      ed._config = { entity: "lock.porte_entree", ...config };
      return JSON.stringify(ed._schema()).match(/"name":"\w+"/g).join();
    };
    const all = names({});
    for (const n of ["image", "finish", "show_open", "confirm"]) assert.match(all, new RegExp(`"name":"${n}"`));
    const noPicture = names({ show_picture: false });
    assert.doesNotMatch(noPicture, /"name":"(image|finish)"/);
    assert.match(noPicture, /"name":"show_open"/);
    const noControls = names({ show_controls: false });
    assert.doesNotMatch(noControls, /"name":"(show_open|confirm)"/);
    assert.match(noControls, /"name":"finish"/);
    // The switches themselves stay, so they can be turned back on.
    assert.match(noControls, /"name":"show_controls"/);
    assert.match(noPicture, /"name":"show_picture"/);
  }
});

test("editor: turning the picture off updates the form schema", () => {
  const ed = sl.SmartLockCard.getConfigElement();
  ed._form = {}; // stands in for ha-form (no DOM here)
  ed.hass = makeHass();
  ed.setConfig({ entity: "lock.porte_entree" });
  assert.match(JSON.stringify(ed._form.schema), /"name":"finish"/);
  ed.setConfig({ entity: "lock.porte_entree", show_picture: false });
  assert.doesNotMatch(JSON.stringify(ed._form.schema), /"name":"finish"/);
});

test("folding: a press in the card does not fold; leaving the page brings the defaults and the compact view back", () => {
  const card = newCard(makeHass());
  card.connectedCallback();
  click(card, { action: "toggle_section", section: "settings" });
  card._outside.tap({ composedPath: () => [card] });
  assert.match(card.shadowRoot.innerHTML, />Auto lock</, "a slider pressed in the card and released outside does not fold it");
  card.disconnectedCallback();
  card.connectedCallback();
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Auto lock</);
  card.disconnectedCallback();
  const mini = newCard(makeHass(), {}, sl.SmartLockMiniCard);
  mini.connectedCallback();
  click(mini, { action: "zoom" });
  assert.match(mini.shadowRoot.innerHTML, /class="hero"/);
  mini.disconnectedCallback();
  mini.connectedCallback();
  assert.doesNotMatch(mini.shadowRoot.innerHTML, /class="hero"/);
  mini.disconnectedCallback();
});

test("no rewrite under a press: drawn after its release, and at once by its click", async () => {
  const card = newCard(makeHass());
  card.connectedCallback();
  const before = card.shadowRoot.innerHTML;
  // A press in the card, then an update: the card is not rewritten under the pointer.
  card._pressing = true;
  card._toggled = new Set(["settings"]);
  card._update();
  assert.equal(card.shadowRoot.innerHTML, before, "no rewrite under the pointer");
  // Released with no click (a drag, a scroll): the pending render is drawn right after.
  card._onPressEnd();
  await new Promise((r) => setTimeout(r, 0));
  assert.match(card.shadowRoot.innerHTML, />Auto lock</);
  // A press ended by its click: what the click changes is drawn at once.
  card._pressing = true;
  card._pressClick({ detail: 1 });
  click(card, { action: "toggle_section", section: "settings" });
  assert.doesNotMatch(card.shadowRoot.innerHTML, />Auto lock</);
  card.disconnectedCallback();
  assert.equal(card._pressing, false);
});

// ---------------------------------------------------------------------------
// Illustrated header
// ---------------------------------------------------------------------------

test("illustrated header: door scene with the lock's own picture on it, state icon, name and state, on both cards", () => {
  for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
    const html = newCard(makeHass(), {}, Cls).shadowRoot.innerHTML;
    assert.match(html, /<div class="banner">/);
    assert.match(html, /<svg class="sl-scene" viewBox="0 0 160 80"/);
    assert.match(html, /<div class="ground"><\/div>/);
    // The Nuki front door: the retrofit family, inlined on the door leaf, its gradients with the card's uid.
    assert.match(html, /<svg class="sl-lock" x="50\.9" y="9\.5" width="58\.3" height="68" viewBox="0 0 120 140"/);
    assert.match(html, /fill="url\(#sl\d+-g\)"/);
    assert.doesNotMatch(html, /id="g"/);
    assert.match(html, /class="badge clickable ok"/);
    assert.match(html, /class="name clickable"[^>]*>Front door</);
    // The state in the pill right after the name; the sub-line keeps the detail only.
    assert.match(html, /<div class="trow"><div class="name clickable"[^>]*>Front door<\/div><span class="chip clickable ok"[^>]*title="Locked" aria-label="Locked"><span class="dot"><\/span><span class="t">Locked<\/span><\/span>/);
    assert.doesNotMatch(html, /class="st ok"/);
    assert.doesNotMatch(html, /class="header"/);
    assert.match(html, /\.banner \{ position: relative; overflow: hidden; height: 90px;/);
  }
});

test("illustrated header: the icon color and shape follow the state", () => {
  const icon = (state) => {
    const st = { ...states, "lock.porte_entree": { ...states["lock.porte_entree"], state } };
    return newCard(makeHass(st), {}, sl.SmartLockMiniCard).shadowRoot.innerHTML.match(/class="badge clickable (\w+)"/)[1];
  };
  assert.deepEqual(["locked", "unlocked", "unlocking", "jammed", "unavailable"].map(icon), ["ok", "warn", "active", "crit", "crit"]);
});

test("illustrated header: two cards never share an id", () => {
  const ids = (card) => [...card.shadowRoot.innerHTML.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  const a = ids(newCard(makeHass()));
  const b = ids(newCard(makeHass()));
  assert.ok(a.length > 0);
  assert.deepEqual(a.filter((id) => b.includes(id)), []);
});

test("illustrated header: night from illustration_theme, else the dark mode alone", () => {
  const night = (config, st = states, extra = {}) => /class="banner night"/.test(newCard(makeHass(st, extra), config).shadowRoot.innerHTML);
  const sun = (state) => ({ ...states, "sun.sun": { entity_id: "sun.sun", state, attributes: {} } });
  assert.equal(night({}), false);
  assert.equal(night({}, states, { themes: { darkMode: true } }), true);
  assert.equal(night({}, sun("below_horizon")), false, "light theme after sunset: day");
  assert.equal(night({}, sun("above_horizon")), false);
  assert.equal(night({}, sun("above_horizon"), { themes: { darkMode: true } }), true);
  assert.equal(night({ illustration_theme: "day" }, sun("above_horizon"), { themes: { darkMode: true } }), false);
  assert.equal(night({ illustration_theme: "night" }, sun("above_horizon")), true);
  assert.equal(night({ illustration_theme: "day" }, sun("below_horizon")), false);
});

test("illustrated header: show_picture: false or image: none leaves the door bare, a URL is drawn on it", () => {
  for (const config of [{ show_picture: false }, { image: "none" }]) {
    const html = newCard(makeHass(), config).shadowRoot.innerHTML;
    assert.match(html, /class="sl-scene"/);
    assert.doesNotMatch(html, /class="sl-lock"|<image /);
  }
  const own = newCard(makeHass(), { image: "/local/lock.png" }).shadowRoot.innerHTML;
  assert.match(own, /<image href="\/local\/lock\.png"/);
});

test("illustrated header: illustration: false keeps the classic header", () => {
  const html = newCard(makeHass(), { illustration: false }).shadowRoot.innerHTML;
  assert.doesNotMatch(html, /class="banner|sl-scene/);
  assert.match(html, /<div class="header">/);
});

test("illustrated mini card: battery and buttons under the banner, detail button on it", () => {
  const html = newCard(makeHass(), {}, sl.SmartLockMiniCard).shadowRoot.innerHTML;
  assert.match(html, /<div class="banner">[\s\S]*<button class="zoom"[\s\S]*<\/div>\s*<div class="mfoot"><div class="batt clickable ok"[\s\S]*<div class="controls">/);
  const tags = clickables(html);
  for (const cls of ["badge", "name", "sub", "batt"]) assert.ok(tags.some((t) => t.includes(`class="${cls} `)), `no clickable .${cls}`);
  for (const t of tags) assert.match(t, /role="button" tabindex="0"/, t);
});

test("editor: illustration toggle on both cards, its theme only with the illustration, defaults left out of the YAML", () => {
  for (const Cls of [sl.SmartLockCard, sl.SmartLockMiniCard]) {
    const ed = Cls.getConfigElement();
    ed._hass = makeHass();
    ed._config = { entity: "lock.porte_entree" };
    const names = (schema) => schema.flatMap((f) => (f.schema ? names(f.schema) : [f.name]));
    assert.ok(names(ed._schema()).includes("illustration"));
    assert.ok(names(ed._schema()).includes("illustration_theme"));
    ed._config = { entity: "lock.porte_entree", illustration: false };
    assert.ok(!names(ed._schema()).includes("illustration_theme"));
  }
});

test("full card: the door is said once, big in the hero; the banner sub-line keeps the last change", () => {
  const st = {
    ...states,
    "lock.porte_entree": { ...states["lock.porte_entree"], state: "unlocked", last_changed: new Date(Date.now() - 5 * 60e3).toISOString() },
    "binary_sensor.porte_entree_porte": { ...states["binary_sensor.porte_entree_porte"], state: "on" },
  };
  const html = newCard(makeHass(st)).shadowRoot.innerHTML;
  assert.match(html, /class="state door clickable warn"[^>]*>Door open</);
  assert.equal((html.match(/Door open/g) || []).length, 1, "Door open written once");
  assert.match(html, /class="sub clickable"[^>]*><span class="more warn"[^>]*>5 minutes ago/);
  // The mini card (no hero) keeps the open door in its banner sub-line.
  const mini = newCard(makeHass(st), {}, sl.SmartLockMiniCard).shadowRoot.innerHTML;
  assert.match(mini, /class="sub clickable"[^>]*><span class="more warn"[^>]*>Door open/);
});

test("editor: schema and labels set again once the language's translations are in", () => {
  // Until its file has loaded, a language reads the English texts (scripts/i18n-split.mjs).
  const fr = { ...sl.STRINGS.fr };
  for (const k of Object.keys(fr)) sl.STRINGS.fr[k] = sl.STRINGS.en[k];
  try {
    const ed = sl.SmartLockCard.getConfigElement();
    ed._form = {}; // stands in for ha-form (no DOM here)
    const config = { entity: "lock.porte_entree", language: "fr" };
    ed.hass = makeHass();
    ed.setConfig(config);
    const [schema, label] = [ed._form.schema, ed._form.computeLabel];
    assert.equal(label({ name: "language" }), sl.STRINGS.en.language);
    Object.assign(sl.STRINGS.fr, fr);
    // The redraw the translations loader asks for once the file is in.
    ed.setConfig(config);
    assert.notEqual(ed._form.schema, schema);
    assert.notEqual(ed._form.computeLabel, label);
    assert.ok(JSON.stringify(ed._form.schema).includes(JSON.stringify(fr.lang_auto)));
    assert.equal(ed._form.computeLabel({ name: "language" }), fr.language);
  } finally {
    Object.assign(sl.STRINGS.fr, fr);
  }
});

test("charter: no filled button — an outline on a see-through face, at rest and active, on both cards and in the popup", () => {
  const popup = newCard(makeHass());
  click(popup, { action: "unlock" });
  assert.match(popup.shadowRoot.innerHTML, /data-action="confirm_cancel"/);
  for (const card of [newCard(makeHass()), newCard(makeHass(), {}, sl.SmartLockMiniCard), popup]) {
    const css = [...card.shadowRoot.innerHTML.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
    // Every rule that styles a button (outside of hover) leaves its face see-through.
    for (const [, sel, body] of css.matchAll(/([^{}]*\.btn[^{}]*)\{([^}]*)\}/g)) {
      if (/:hover/.test(sel)) continue;
      const bg = body.match(/background(?:-color)?:\s*([^;]+)/);
      if (bg) assert.equal(bg[1].trim(), "transparent", `${sel.trim()} is filled: ${bg[1]}`);
    }
    const btn = css.match(/\.btn \{([^}]*)\}/)[1];
    assert.match(btn, /border: 1px solid color-mix\(in srgb, var\(--primary-text-color, #212121\) 18%, transparent\)/);
    assert.match(btn, /border-radius: 18px/);
    assert.match(css, /\.btn\.primary, \.btn\.on \{ border-color: color-mix\(in srgb, var\(--sl-accent\) 60%, transparent\); color: color-mix\(in srgb, var\(--sl-accent\) 40%/);
    if (/\.tile \{/.test(css)) assert.match(css, /\.tile \{[^}]*border-radius: 10px/);
  }
});

test("room_type: another room around the door, without the plant and the keys", () => {
  const banner = (config) => newCard(makeHass(), config).shadowRoot.innerHTML;
  assert.match(banner({}), /<path class="sl-pot"/);
  const garage = banner({ room_type: "garage" });
  assert.match(garage, /<svg class="room-furniture"[\s\S]*class="sl-lock"/);
  assert.doesNotMatch(garage, /<path class="sl-pot"|<div class="ground"/);
  assert.doesNotMatch(banner({ room_type: "none" }), /<svg class="room-furniture"/);
});
