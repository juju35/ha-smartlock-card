// ---------------------------------------------------------------------------
// Overview: the locks of a room, of a list or of the home
// ---------------------------------------------------------------------------
import { DEFAULT_CONFIRM, STATE_COLORS } from "./core.js";
import { FAMILIES, FINISHES, autoImage, lockSvg, statusClass, svgUri } from "./pictures.js";
import { BANNER_STYLE, doorScene } from "./illustrated-header.js";
import { esc, t } from "./helpers.js";
import { describe, name } from "./registry-based-resolution.js";
import { ROOM_TYPES, roomBackdrop, roomTypeOf } from "./room-scene.js";
import { OvCard, ovIcon } from "./overview-base.js";
import { ovEditor } from "./overview-editor.js";

const UNLOCKED = new Set(["unlocked", "open", "opening", "unlocking"]);

export class SmartLockOverviewCard extends OvCard {
  static tag = "smartlock-overview-card";
  static full = "smartlock-card";
  static defaults = { illustration: true, animations: true, illustration_theme: "auto", room_type: "default", columns: 2 };
  static styles = `${BANNER_STYLE}
    :host { --sl-ok: var(--success-color, #43a047); --sl-warn: var(--warning-color, #ffa600); --sl-crit: var(--error-color, #db4437); --sl-active: var(--info-color, #039be5); }
    .banner { --sw: var(--scene-w); }
    .pic img { width: auto; height: 100%; }`;

  // The drawings a device of `entities` can have, for a page that lets them be chosen (see the editor).
  static pictures(asked) {
    return SmartLockOverviewCardEditor.pictures(asked);
  }

  _t(key, vars) {
    return t(this._hass, this._config, key, vars);
  }

  _found() {
    return this._domain("lock");
  }

  // The full card reads the lock's details, from its device or its own options.
  _reader(conf) {
    const key = JSON.stringify(conf);
    const readers = (this._readers ||= new Map());
    let card = readers.get(conf.entity);
    if (card?._ovKey !== key) {
      card = document.createElement("smartlock-card");
      card.setConfig({ type: "custom:smartlock-card", ...conf, ...(this._config.animations === false ? { animations: false } : {}) });
      card._ovKey = key;
      readers.set(conf.entity, card);
    }
    card._hass = this._hass;
    card._lockId = conf.entity;
    return card;
  }

  _picture(conf, state) {
    const img = conf.image;
    if (img && !["auto", "none"].includes(img) && !FAMILIES[img]) return `<img src="${esc(img)}" alt="">`;
    const [family, finish] = FAMILIES[img] ? [img] : autoImage(this._hass, conf.entity);
    return `<img src="${esc(svgUri(lockSvg(state, family, conf.finish || finish), this._config.animations === false))}" alt="">`;
  }

  _item(conf) {
    const lock = this._hass.states[conf.entity];
    const card = this._reader(conf);
    const m = describe(this._hass, conf, conf.entity);
    const { state } = lock;
    const cls = statusClass(state);
    const battery = card._battery(m);
    const door = card._doorOpen(m);
    const label = card._fmtState(state);
    const area = this._areaOf(conf.entity);
    const full = conf.name || conf.title || name(this._hass, conf.entity);
    const low = battery && battery.cls !== "ok" ? battery.text || `${Math.round(battery.v)} %` : "";
    const more = [door ? this._t("door_open") : "", low].filter(Boolean).join(" · ");
    const na = ["unavailable", "unknown"].includes(state);
    const confirm = [].concat(conf.confirm ?? DEFAULT_CONFIRM);
    const verb = UNLOCKED.has(state) || state === "jammed" ? "lock" : "unlock";
    const [family] = FAMILIES[conf.image] ? [conf.image] : autoImage(this._hass, conf.entity);
    return {
      id: conf.entity,
      conf,
      lock,
      door,
      card,
      area,
      fullName: full,
      state: [label, more].filter(Boolean).join(" · "),
      label,
      sub: more || (m.door ? this._t("door_closed") : battery ? battery.text || `${Math.round(battery.v)} %` : area?.name || ""),
      tone: STATE_COLORS[cls],
      on: true,
      na,
      urgent: !na && cls === "crit",
      rank: na ? 0 : cls === "ok" ? (low ? 1 : 0) : cls === "crit" ? 3 : 2,
      kindName: this._t(`img_${family}`),
      pic: this._picture(conf, state),
      // A lock that wants a code is unlocked in its full card, which asks for it.
      actions: na ? [] : [{ k: verb, icon: verb, label: this._t(verb), on: verb === "lock", sure: confirm.includes(verb) && !this._asks(lock, conf), off: ["locking", "unlocking", "opening"].includes(state) }],
    };
  }

  _asks(lock, conf) {
    return !!lock.attributes?.code_format && !conf.code;
  }

  // What the header's button locks: never a lock whose door is open.
  _open(items) {
    return items.filter((x) => !x.na && !x.door && (UNLOCKED.has(x.lock.state)) && !this._asks(x.lock, x.conf));
  }

  _summary(items) {
    const loose = items.filter((x) => !x.na && x.lock.state !== "locked");
    // A lock that says nothing is not a locked one.
    const lost = items.filter((x) => x.na);
    const mute = lost.length ? `${lost[0].label} · ${lost.length}` : "";
    const jammed = items.find((x) => x.lock.state === "jammed");
    const status = jammed ? jammed.label : loose.length ? this._t("ov_unlocked", { n: loose.length }) : lost.length === items.length ? items[0].label : mute || this._t("ov_all_locked");
    return {
      icon: ovIcon(loose.length ? "unlock" : "lock"),
      status,
      tone: jammed ? STATE_COLORS.crit : loose.length ? STATE_COLORS.warn : lost.length === items.length ? STATE_COLORS.idle : lost.length ? STATE_COLORS.warn : STATE_COLORS.ok,
      sub: [this._t("ov_count", { n: items.length }), loose.length ? mute : ""].filter(Boolean).join(" · "),
      all: this._open(items).length ? [{ k: "lock", icon: "lock", label: this._t("ov_lock_all") }] : [],
    };
  }

  // The door of the lock that needs a look first.
  _scene(items) {
    const x = [...items].sort((a, b) => b.rank - a.rank)[0];
    const room = roomTypeOf(this._config);
    const night = this._night();
    return `${room ? roomBackdrop(room, night, [376, 44, 62, 48]) : ""}${doorScene(x ? this._reader(x.conf)._doorLock(x.lock, x.lock.state) : "", !!room)}`;
  }

  _send(ids, verb) {
    for (const x of ids) this._call("lock", verb, { entity_id: x.id, ...(x.conf.code ? { code: String(x.conf.code) } : {}) });
  }

  _act(x, verb) {
    if (this._asks(x.lock, x.conf)) this._unfold(x.id);
    else this._send([x], verb);
  }

  _all() {
    this._send(this._open(this._items), "lock");
  }

  _full({ conf, name: title }) {
    const { name: own, ...rest } = conf;
    return { ...rest, title: own || rest.title || title };
  }
}

const choice = (tr, values, prefix) => ({ select: { mode: "dropdown", options: values.map((value) => ({ value, label: tr(`${prefix}${value}`) })) } });

export const SmartLockOverviewCardEditor = ovEditor({
  card: SmartLockOverviewCard,
  domains: ["lock"],
  options: ["image", "finish"],
  choices: (card, x, tr) => {
    const draw = (option, value) => ({ option, value, label: tr(`${option === "image" ? "img" : "finish"}_${value}`), art: card._picture({ ...x.conf, [option]: value }, x.lock.state) });
    return [...Object.keys(FAMILIES).map((v) => draw("image", v)), ...Object.keys(FINISHES).map((v) => draw("finish", v))];
  },
  fields: (tr) => [
    { name: "title", selector: { text: {} } },
    { name: "area", selector: { area: {} } },
    { name: "sort", selector: choice(tr, ["config", "state", "name"], "ov_sort_") },
    { name: "columns", selector: { number: { min: 1, max: 4, mode: "slider" } } },
    { name: "illustration", selector: { boolean: {} } },
    { name: "animations", selector: { boolean: {} } },
    { name: "illustration_theme", selector: choice(tr, ["auto", "day", "night"], "theme_") },
    { name: "room_type", selector: choice(tr, ["default", ...ROOM_TYPES], "room_") },
  ],
});
