// ---------------------------------------------------------------------------
// Overview: one tile a device
// ---------------------------------------------------------------------------
// What the overviews of the ha-* cards have in common: an illustrated header, a tile for each device, one of them
// unfolded into its full card under its row, and nothing but that device when there is only one. The subclass says
// what a device is:
//   static tag, full       its own element, and the full card's
//   _t(key, vars)          a text in the card's language
//   _found()               the entities shown when `entities` is not set
//   _item(conf)            { id, conf, fullName, area, state, label, sub, tone, pic, kindName, on, rank, actions, bar, sig, urgent } — `picKey` when the picture is not the same text each time
//   _summary(items)        { icon, status, tone, sub, all } of the header
//   _scene(items)          the picture of the header, an <svg>
//   _act(item, action)     what a button of a tile does; _all(action) one of the header; _level(item, 0…1) the bar
import { esc } from "./helpers.js";
import { morph } from "./shared-styles.js";

const ovSvg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const OV_ICON = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  power: '<path d="M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="1"/>',
  previous: '<path d="M18 6l-8 6 8 6zM6 6v12"/>',
  next: '<path d="M6 6l8 6-8 6zM18 6v12"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.500-2"/>',
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M12 6v12M6 12h12"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  eye: '<path d="M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.500"/>',
  hidden: '<path d="M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.500"/><path d="M4 4l16 16"/>',
};
// By its name, or drawn already.
export const ovIcon = (name) => (name.startsWith("<") ? name : ovSvg(OV_ICON[name]));
const OV_HOLD_MS = 500;
const OV_MOVE_PX = 8;
// A second tap confirms, within this time.
const OV_SURE_MS = 5000;
// But not the second click of a double click.
const OV_GUARD_MS = 400;
// The tiles keep their places this long after they moved or the card was touched: never under a finger about to tap again.
const OV_STEADY_MS = 60000;
// Less for a new alert (`urgent`), which takes its place as soon as the card is left alone.
const OV_URGENT_MS = 10000;

// An item of `entities`: an ID, or an object with its own options.
export const ovEntry = (e) => (typeof e === "string" ? { entity: e } : e && typeof e === "object" && e.entity ? e : null);
// Which tile takes the whole row, so that an odd number on two columns leaves no gap: the first one that is active, else the last.
export const ovWide = (items, cols) => {
  if (cols !== 2 || items.length % 2 === 0) return -1;
  const active = items.findIndex((x) => x.lead);
  return active < 0 ? items.length - 1 : active;
};
// The name on a tile, without the room's in front of it: the header says it.
export const ovShort = (name, area) => {
  const rest = area && name.toLowerCase().startsWith(`${area.toLowerCase()} `) ? name.slice(area.length + 1).trim() : "";
  return rest ? rest[0].toUpperCase() + rest.slice(1) : name;
};
const ovInDialog = (ev) => ev.composedPath().some((n) => ["ha-more-info-dialog", "ha-dialog", "dialog"].includes(n.localName));

// `fold`: the card folds on its header, which stays with its buttons. `true` folded, `false` unfolded, `auto` unfolded when
// something in it is `awake` as it is first drawn; then as it was left..
export const ovFoldTaps = (card) =>
  card.addEventListener?.(
    "click",
    (ev) => {
      const button = ev.composedPath?.()[0]?.closest?.(".ovfold");
      if (!button || button.getRootNode() !== card.shadowRoot) return;
      ev.stopPropagation();
      card._folded = !card._folded;
      card.toggleAttribute("folded", card._folded);
      button.setAttribute("aria-expanded", String(!card._folded));
    },
    true,
  );
// The arrows of the mini cards (mdi:arrow-expand, mdi:arrow-collapse), and the chevron a page can ask for instead.
const OV_FOLD_OUT = "M10,21V19H6.41L10.91,14.5L9.5,13.09L5,17.59V14H3V21H10M14.5,10.91L19,6.41V10H21V3H14V5H17.59L13.09,9.5L14.5,10.91Z";
const OV_FOLD_IN = "M19.5,3.09L15,7.59V4H13V11H20V9H16.41L20.91,4.5L19.5,3.09M4,13V15H7.59L3.09,19.5L4.5,20.91L9,16.41V20H11V13H4Z";
// `label`: the title, escaped.
export const ovFold = (card, many, awake, label) => {
  const { fold } = card._config;
  const folds = many && fold != null;
  if (folds) card._folded ??= fold === "auto" ? !awake : fold !== false;
  card.toggleAttribute?.("folded", !!folds && card._folded);
  return folds ? `<button class="ovfold" data-k="fold" aria-expanded="${!card._folded}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="out" d="${OV_FOLD_OUT}"/><path class="in" d="${OV_FOLD_IN}"/></svg><svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button>` : "";
};

export class OvCard extends HTMLElement {
  // A page that builds this card for a room can pass its devices in `entities`.
  static get takesEntities() {
    return true;
  }

  static getStubConfig() {
    return {};
  }

  // biome-ignore lint/complexity/noThisInStatic: each card opens its own editor.
  static getConfigElement() {
    // biome-ignore lint/complexity/noThisInStatic: each card opens its own editor.
    return document.createElement(`${this.tag}-editor`);
  }

  constructor() {
    super();
    ovFoldTaps(this);
    // A press and a release outside of the card fold the open device back; on iOS, a tap on the page sends no click.
    let outside = false;
    this._onDown = (ev) => {
      outside = !ev.composedPath().includes(this);
    };
    this._onUp = (ev) => {
      if (outside && this._opened && !ovInDialog(ev) && this._panelSeen()) this._unfold(null);
      outside = false;
    };
  }

  connectedCallback() {
    document.addEventListener("pointerdown", this._onDown, true);
    document.addEventListener("pointerup", this._onUp, true);
    this._update();
  }

  // Left (another view): everything folded back.
  disconnectedCallback() {
    document.removeEventListener("pointerdown", this._onDown, true);
    document.removeEventListener("pointerup", this._onUp, true);
    clearTimeout(this._sureTimer);
    clearTimeout(this._urgentTimer);
    this._opened = this._sure = this._sig = this._places = null;
    this._busy = false;
    this._panel?.remove();
    this._panel = null;
  }

  setConfig(config) {
    if (config.entities != null && !Array.isArray(config.entities)) throw new Error("`entities` must be a list");
    this._config = { ...this.constructor.defaults, ...config };
    this._opened = this._sure = this._sig = this._places = this._folded = null;
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    // Not under the finger: the button pressed would be another one when it is released.
    if (!this._busy) this._update();
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    const n = this._items?.length || 1;
    return n === 1 ? 2 : 2 + Math.ceil(n / this._cols()) * 2;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  _cols() {
    return Math.min(4, Math.max(1, Math.round(Number(this._config.columns)) || 2));
  }

  _dark() {
    return !!this._hass.themes?.darkMode;
  }

  // Night picture: forced by `illustration_theme`, else Home Assistant's dark theme.
  _night() {
    const theme = this._config.illustration_theme;
    return theme === "night" || (theme !== "day" && this._dark());
  }

  _areaOf(id) {
    const h = this._hass;
    const e = h.entities?.[id];
    const dev = h.devices?.[e?.device_id];
    return h.areas?.[e?.area_id ?? dev?.area_id ?? h.devices?.[dev?.parent_device_id]?.area_id];
  }

  // The entities of a domain, in `area` when there is one, by room and by name.
  _domain(domain, keep = () => true) {
    const h = this._hass;
    const { area } = this._config;
    const at = (id) => `${this._areaOf(id)?.name || "\uffff"}\n${h.states[id].attributes?.friendly_name || id}`;
    return Object.keys(h.states)
      .filter((id) => id.startsWith(`${domain}.`) && !h.entities?.[id]?.hidden && !h.entities?.[id]?.entity_category && (!area || this._areaOf(id)?.area_id === area) && keep(id))
      .sort((a, b) => at(a).localeCompare(at(b)));
  }

  // The devices in the order of the list (hidden ones left out), else the ones found.
  _entries() {
    const c = this._config;
    const out = new Set(c.exclude || []);
    const given = c.entities?.length ? c.entities.map(ovEntry).filter((e) => e && !e.hidden) : this._found().map((entity) => ({ entity }));
    return given.filter((e) => this._hass.states[e.entity] && !out.has(e.entity));
  }

  // As told by `sort`, else in the order of the list, else what is active first.
  _sort() {
    return this._config.sort || (this._config.entities?.length ? "config" : "state");
  }

  _collect() {
    const items = this._entries().map((conf) => this._item(conf));
    // In one room, its name goes: the header says it.
    const room = this._room(items);
    for (const x of items) x.name = x.conf.name || (room ? ovShort(x.fullName, room.name) : x.fullName);
    const by = { name: (a, b) => a.name.localeCompare(b.name), state: (a, b) => (b.rank || 0) - (a.rank || 0) }[this._sort()];
    return by ? items.sort(by) : items;
  }

  // The items in the places they had (their order, and which ones take a whole row) for a while after a move or a touch, and
  // as long as one is unfolded. Then, or when a device comes or goes, the ones worked out from their states.
  _steady(items) {
    const now = Date.now();
    const old = this._places;
    const by = new Map(items.map((x) => [x.id, x]));
    clearTimeout(this._urgentTimer);
    const news = old?.some((p) => !p.urgent && by.get(p.id)?.urgent);
    const left = this._settled + (news ? OV_URGENT_MS : OV_STEADY_MS) - now;
    if (old && old.length === items.length && old.every((p) => by.has(p.id)) && (this._opened || left > 0)) {
      if (news && !this._opened && this.isConnected) this._urgentTimer = setTimeout(() => this._update(), left);
      return old.map(({ id, whole, lead }) => Object.assign(by.get(id), { whole, lead }));
    }
    const places = items.map((x) => ({ id: x.id, whole: (x.whole = !!x.whole), lead: (x.lead = !!x.rank), urgent: !!x.urgent }));
    if (old && JSON.stringify(places) !== JSON.stringify(old)) this._settled = now;
    this._places = places;
    return items;
  }

  // ── Drawing ──
  _update() {
    if (!this._config || !this._hass) return;
    if (!this.shadowRoot) this._build();
    const items = (this._items = this._steady(this._collect()));
    if (this._opened && !items.some((x) => x.id === this._opened)) this._opened = null;
    // Drawn again only when something shown has changed.
    const sum = items.length ? this._summary(items) : null;
    const sig = JSON.stringify([items.map((x) => [x.id, x.name, x.area?.name, x.state, x.label, x.sub, x.tone, x.whole, x.lead, x.picKey ?? x.pic, x.actions, x.bar, x.sig]), sum, this._opened, this._sure, this._night(), this._dark(), this._t("ov_close")]);
    if (sig !== this._sig) {
      this._sig = sig;
      this._draw(items, sum);
    }
    this._fillPanel(items.find((x) => x.id === this._opened));
  }

  _build() {
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${OV_STYLES}${this.constructor.styles || ""}</style><ha-card><div class="top"></div><div class="ovgrid"><div class="tiles"></div></div></ha-card>`;
    this._card = root.querySelector("ha-card");
    this._top = root.querySelector(".top");
    this._grid = root.querySelector(".ovgrid");
    this._tiles = root.querySelector(".tiles");
    this._listen(root);
  }

  _draw(items, sum) {
    const chevron = ovFold(this, items.length > (this._config.fold == null ? 1 : 0), this._awake(items), esc(this._title(items)));
    const focused = this._keyboard ? this.shadowRoot.activeElement?.dataset?.k : null;
    // With `fold`, a lone device keeps the header of the list: in a room of House Card, all the cards read alike.
    const lone = items.length === 1 && this._config.fold == null;
    const cols = this._cols();
    const wide = ovWide(items, cols);
    this._card.style.setProperty("--c", lone ? items[0].tone : sum?.tone || "var(--secondary-text-color, #8a9097)");
    morph(this._top, !items.length ? `${this._head({ title: this._title(items), sum: { icon: "", status: "", sub: "" }, scene: this._scene(items) })}<div class="none">${esc(this._t("ov_none"))}</div>` : lone ? this._single(items[0], sum) : this._head({ title: this._title(items), sum: items.length === 1 ? this._one(items[0], sum) : sum, scene: this._scene(items), chevron }));
    this._tiles.hidden = lone || !items.length;
    this._grid.style.setProperty("--cols", cols);
    morph(this._tiles, lone ? "" : items.map((x, i) => this._tile(x, i === wide, i)).join(""));
    if (focused) this.shadowRoot.querySelector(`[data-k="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  // The header of a list of one: how the device is, and its name. Its buttons are on its tile.
  _one(x, sum) {
    return { ...sum, status: x.label || sum.status, sub: x.name, all: [] };
  }

  // The room of the devices, when they are all in the same one.
  _room(items) {
    const first = items[0]?.area;
    return first && items.every((x) => x.area === first) ? first : null;
  }

  _title(items) {
    const c = this._config;
    return c.title || (c.area && this._hass.areas?.[c.area]?.name) || this._room(items)?.name || this._t("ov_title");
  }

  // Is something on, open, running or wrong in it? (`fold: auto`)
  _awake(items) {
    return items.some((x) => x.rank || x.urgent);
  }

  // The header: on its picture, or plain with `illustration: false`.
  _head({ title, sum, scene, hit = "", buttons = null, chevron = "" }) {
    const banner = this._config.illustration !== false;
    const acts = buttons ?? (sum.all || []).map((a) => this._button(a, "", `all-${a.k}`, true)).join("");
    const pill = sum.status ? `<span class="pill" title="${esc(sum.status)}"><i></i><span>${esc(sum.status)}</span></span>` : "";
    const sub = sum.sub ? `<div class="sub">${esc(sum.sub)}</div>` : "";
    const badge = sum.icon ? `<div class="badge">${sum.icon}</div>` : "";
    return `<div class="${banner ? `banner${this._night() ? " night" : ""}` : "plain"}">${banner ? `<div class="ovscene" aria-hidden="true">${scene}</div><div class="ground"></div>` : ""}${hit}
      <div class="head">${badge}<div class="tt"><div class="trow"><span class="title">${esc(title)}</span>${pill}</div>${sub}</div></div>${acts ? `<div class="acts">${acts}</div>` : ""}${chevron}</div>`;
  }

  // A button of a tile, or of the header with its words.
  _button(a, name, key, words = false) {
    const sure = this._sure === key;
    const label = esc(sure ? this._t("ov_sure") : [a.label, name].filter(Boolean).join(" · "));
    return `<button class="act${a.on ? " on" : ""}${sure ? " sure" : ""}${words ? " words" : ""}" data-k="${esc(key)}" data-act="${a.k}"${a.off ? " disabled" : ""}${a.on == null ? "" : ` aria-pressed="${!!a.on}"`} title="${label}" aria-label="${label}">${ovIcon(a.icon)}${words && !a.bare ? `<span>${label}</span>` : ""}</button>`;
  }

  _actions(x) {
    return (x.actions || []).map((a) => (a.text ? `<span class="aim">${esc(a.text)}</span>` : this._button(a, x.name, `a-${a.k}-${x.id}`))).join("");
  }

  _tile(x, wide, place) {
    const label = esc(`${x.name} · ${x.state}`);
    const open = this._opened === x.id;
    const acts = this._actions(x);
    // More than one button goes on a row of its own, unless the tile has the whole width.
    const under = acts && !wide && x.actions.length > 1;
    return `<div class="tile${x.on ? " on" : ""}${x.na ? " na" : ""}${open ? " sel" : ""}${wide ? " wide" : ""}" data-id="${esc(x.id)}" style="--t:${esc(x.tone)};order:${place}">
      <button class="hit" data-k="o-${esc(x.id)}" aria-expanded="${open}" aria-label="${label}" title="${label}"></button>
      <div class="row"><span class="pic">${x.pic}</span><span class="txt"><b>${esc(x.name)}</b><small>${esc(x.state)}</small></span>${acts && !under ? `<span class="acts">${acts}</span>` : ""}</div>${under ? `<div class="acts under">${acts}</div>` : ""}${this._bar(x)}</div>`;
  }

  // The bar under a tile: a slider when `slide` says what it sets, else a measure.
  _bar(x) {
    if (!x.bar) return "";
    if (x.bar.spans) return `<div class="bar">${x.bar.spans.map(([a, w, live]) => `<i class="${live ? "live" : ""}" style="left:${a}%;width:${w}%"></i>`).join("")}</div>`;
    const pct = Math.round(x.bar.level * 100);
    const slide = x.bar.slide ? ` role="slider" tabindex="0" data-k="b-${esc(x.id)}" aria-label="${esc(`${x.name} · ${x.bar.slide}`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"` : "";
    return `<div class="bar"${slide}><i style="left:0;width:${pct}%"></i></div>`;
  }

  // One device: its own header, with its buttons and its bar.
  _single(x, sum) {
    const open = this._opened === x.id;
    const label = esc(`${x.name} · ${x.state}`);
    const hit = `<button class="hit" data-k="o-${esc(x.id)}" aria-expanded="${open}" aria-label="${label}"></button>`;
    const sub = x.sub ?? x.area?.name ?? "";
    const acts = this._actions(x);
    const wrap = (html) => `<div class="lone" data-id="${esc(x.id)}" style="--t:${esc(x.tone)}">${html}${this._bar(x)}</div>`;
    const many = (x.actions || []).length > 1;
    if (this._config.illustration !== false) {
      const head = this._head({ title: x.conf.name || x.fullName, sum: { icon: sum.icon, status: x.label, sub }, scene: this._scene([x]), hit, buttons: many ? "" : acts });
      return wrap(`${head}${many ? `<div class="acts under">${acts}</div>` : ""}`);
    }
    return wrap(`${hit}<div class="row"><span class="pic">${x.pic}</span><span class="txt"><span class="trow"><span class="title">${esc(x.name)}</span><span class="pill"><i></i><span>${esc(x.label)}</span></span></span>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${acts ? `<span class="acts">${acts}</span>` : ""}</div>`);
  }

  // The full card of the open device, made once and kept while it stays open: right after its tile in the order of the grid,
  // which fills the rest of the tile's row with the next ones.
  _fillPanel(item) {
    const key = item && JSON.stringify(item.conf);
    if (this._panel && this._panel._ovKey !== key) {
      this._panel.remove();
      this._panel = null;
    }
    if (!item) return;
    if (!this._panel) {
      const tag = this._fullTag(item);
      if (!customElements.get(tag)) return;
      const { hidden, ...conf } = item.conf;
      const panel = document.createElement("div");
      panel.className = "ovpanel";
      panel._ovKey = key;
      const card = document.createElement(tag);
      card.setConfig({ type: `custom:${tag}`, ...(this._config.language ? { language: this._config.language } : {}), ...this._full({ ...item, conf }), illustration: false, ...(this._config.animations === false ? { animations: false } : {}) });
      const close = document.createElement("button");
      close.className = "ovclose";
      close.dataset.k = "close";
      close.innerHTML = ovIcon("close");
      panel.append(card, close);
      panel._ovCard = card;
      this._panel = panel;
      this._grid.append(panel);
    }
    this._panel.lastChild.title = this._t("ov_close");
    this._panel.lastChild.setAttribute("aria-label", this._t("ov_close"));
    this._panel.style.setProperty("--t", item.tone);
    const place = this._tiles.querySelector(`[data-id="${CSS.escape(item.id)}"]`)?.style.order ?? "";
    if (this._panel.style.order !== place) this._panel.style.order = place;
    this._panel._ovCard.hass = this._hass;
  }

  _fullTag() {
    return this.constructor.full;
  }

  // A click elsewhere leaves a panel scrolled out above alone: folded, it would move what is on screen.
  _panelSeen() {
    return !this._panel || this._panel.getBoundingClientRect().bottom > 0;
  }

  // Opens a device, or folds it back; the keyboard goes back to its tile. The page only goes down, for a panel under its end.
  _unfold(id) {
    const from = this._opened;
    this._opened = id;
    this._update();
    // Once drawn: <ha-card> has no height before.
    if (id) requestAnimationFrame(() => this._panel?.getBoundingClientRect().bottom > window.innerHeight && this._panel.scrollIntoView({ block: "nearest", behavior: this._config.animations === false ? "auto" : "smooth" }));
    else if (from && this._keyboard) this.shadowRoot.querySelector(`[data-k="o-${CSS.escape(from)}"]`)?.focus({ preventScroll: true });
  }

  // ── Hands ──
  _moreInfo(id) {
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: id }, bubbles: true, composed: true }));
  }

  _call(domain, service, data) {
    // Home Assistant shows a failed call by itself.
    Promise.resolve(this._hass.callService(domain, service, data)).catch(() => {});
  }

  _itemOf(el) {
    return (this._items || []).find((x) => x.id === el.closest("[data-id]")?.dataset.id);
  }

  _listen(root) {
    let hold = null;
    let held = false;
    const free = () => {
      clearTimeout(hold);
      if (!this._busy) return;
      this._busy = false;
      // What came meanwhile, after the click of this release.
      setTimeout(() => this.isConnected && this._update(), 0);
    };
    const touched = () => {
      this._settled = Date.now();
    };
    for (const type of ["pointerdown", "pointermove", "keydown"]) root.addEventListener(type, touched, { capture: true, passive: true });
    root.addEventListener("pointerdown", (ev) => {
      this._keyboard = false;
      held = false;
      if (ev.button || ev.target.closest(".ovpanel")) return;
      this._busy = true;
      window.addEventListener("pointerup", free, { once: true });
      window.addEventListener("pointercancel", free, { once: true });
      const bar = ev.target.closest(".bar[role]");
      if (bar) return this._drag(bar, ev);
      const hit = ev.target.closest(".hit");
      const x = hit && this._itemOf(hit);
      if (!x) return;
      const at = [ev.clientX, ev.clientY];
      const stop = (e) => {
        if (Math.hypot(e.clientX - at[0], e.clientY - at[1]) > OV_MOVE_PX) clearTimeout(hold);
      };
      hit.addEventListener("pointermove", stop);
      window.addEventListener("pointerup", () => hit.removeEventListener("pointermove", stop), { once: true });
      hold = setTimeout(() => {
        held = true;
        this._moreInfo(x.id);
      }, OV_HOLD_MS);
    });
    root.addEventListener("click", (ev) => {
      if (ev.composedPath().some((n) => n === this._panel?._ovCard)) return;
      const el = ev.target.closest("button");
      if (!el) return;
      ev.stopPropagation();
      if (el.dataset.k === "close") return this._unfold(null);
      if (el.classList.contains("hit")) {
        const id = this._itemOf(el)?.id;
        if (id && !held) this._unfold(this._opened === id ? null : id);
        held = false;
        return;
      }
      if (el.dataset.act) this._press(el);
    });
    root.addEventListener("contextmenu", (ev) => ev.target.closest(".hit") && ev.preventDefault());
    root.addEventListener("keydown", (ev) => {
      this._keyboard = true;
      if (ev.key === "Escape" && this._opened) {
        ev.stopPropagation();
        return this._unfold(null);
      }
      // Enter held down is one press, never the second one that confirms.
      if (ev.repeat && ev.key === "Enter" && ev.target.closest?.("[data-act]")) return ev.preventDefault();
      const bar = ev.target.closest?.(".bar[role]");
      const step = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1 }[ev.key];
      if (!bar || !step) return;
      ev.preventDefault();
      const x = this._itemOf(bar);
      const level = Math.min(1, Math.max(0, Number(bar.getAttribute("aria-valuenow")) / 100 + step));
      this._show(bar, level);
      clearTimeout(this._stepTimer);
      this._stepTimer = setTimeout(() => this._level(x, level), 400);
    });
  }

  // A button: at once, or on a second tap when it asks to be sure.
  _press(el) {
    const key = el.dataset.k;
    const all = key.startsWith("all-");
    const x = all ? null : this._itemOf(el);
    const list = all ? this._summary(this._items).all : x?.actions;
    const action = list?.find((a) => a.k === el.dataset.act);
    if (!action) return;
    if (action.sure && this._sure === key && Date.now() - this._sureAt < OV_GUARD_MS) return;
    clearTimeout(this._sureTimer);
    if (action.sure && this._sure !== key) {
      this._sure = key;
      this._sureAt = Date.now();
      this._sureTimer = setTimeout(() => {
        this._sure = null;
        this._update();
      }, OV_SURE_MS);
    } else {
      this._sure = null;
      if (all) this._all(action.k);
      else this._act(x, action.k);
    }
    this._sig = null;
    this._update();
  }

  _show(bar, level) {
    const pct = Math.round(level * 100);
    bar.setAttribute("aria-valuenow", String(pct));
    bar.firstElementChild.style.width = `${pct}%`;
  }

  // The bar follows the finger, and is sent once released. A tap on it unfolds the device, so that a finger scrolling
  // the page never sets anything.
  _drag(bar, down) {
    const x = this._itemOf(bar);
    let level = null;
    const at = (ev) => {
      const r = bar.getBoundingClientRect();
      return Math.min(1, Math.max(0, (ev.clientX - r.left) / Math.max(1, r.width)));
    };
    const off = new AbortController();
    const on = (type, act) => bar.addEventListener(type, act, { signal: off.signal });
    on("pointermove", (ev) => {
      const [dx, dy] = [Math.abs(ev.clientX - down.clientX), Math.abs(ev.clientY - down.clientY)];
      if (level == null && (dx < OV_MOVE_PX || dx < dy)) return;
      if (level == null) bar.setPointerCapture(ev.pointerId);
      level = at(ev);
      this._show(bar, level);
    });
    on("pointerup", () => {
      off.abort();
      if (level == null) this._unfold(this._opened === x.id ? null : x.id);
      else this._level(x, level);
    });
    on("pointercancel", () => {
      off.abort();
      this._sig = null;
    });
  }
}

export const OV_STYLES = `
  :host { display: block; min-width: 0; }
  ha-card { container: ov / inline-size; padding: 12px; overflow: hidden; color: var(--primary-text-color); }
  button { all: unset; box-sizing: border-box; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  button:focus-visible, .bar:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  svg { display: block; }
  .plain, .banner { position: relative; display: flex; align-items: center; gap: 10px; }
  .head { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; }
  .badge { flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; color: var(--c); background: color-mix(in srgb, var(--c) 16%, transparent); }
  .badge svg, .badge ha-icon { width: 24px; height: 24px; --mdc-icon-size: 24px; }
  .tt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  /* The pill stands after the title when there is room, else under it. */
  .trow { display: flex; flex-wrap: wrap; align-items: center; gap: 1px 8px; min-width: 0; max-height: 40px; overflow: hidden; }
  .title { max-width: 100%; font-size: 16px; font-weight: 500; line-height: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pill { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; box-sizing: border-box; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 500; line-height: 16px;
          background: color-mix(in srgb, var(--c) 14%, transparent); color: color-mix(in srgb, var(--c) 50%, var(--primary-text-color, #212121)); }
  .pill span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pill i { display: none; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--c); }
  .sub { font-size: 13px; line-height: 18px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .none { margin-top: 12px; padding: 12px; border-radius: 10px; font-size: 13px; color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.08)); }
  /* The illustrated header: 90 px, the text on the wall, the picture at the right, a 10 px ground strip. */
  .banner { height: 90px; margin: -12px -12px 0; overflow: hidden; --sw: 164px; --bt: #17202c; --bs: #3f4b5b; background: #f3ece2; }
  .banner.night { --bt: #f2f5fa; --bs: #c3ccda; background: #272320; }
  .banner .ovscene { position: absolute; inset: 0; }
  .banner .ground { position: absolute; left: 0; right: 0; bottom: 0; height: 10px; }
  .banner .head { position: relative; height: 80px; margin-bottom: 10px; padding: 0 calc(var(--sw) + 4px) 0 14px; box-sizing: border-box; pointer-events: none; }
  .banner .title { color: var(--bt); }
  .banner .sub { color: var(--bs); }
  .banner .badge { background: rgba(255,255,255,.62); box-shadow: inset 0 0 0 1px rgba(13,42,69,.12); color: color-mix(in srgb, var(--c) 85%, #10283f); }
  .banner.night .badge { background: rgba(255,255,255,.12); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); color: color-mix(in srgb, var(--c) 72%, #fff); }
  .banner .pill { background: color-mix(in srgb, var(--c) 18%, rgba(255,255,255,.78)); color: color-mix(in srgb, var(--c) 45%, #0d2a45); }
  .banner.night .pill { background: color-mix(in srgb, var(--c) 30%, rgba(8,18,38,.55)); color: color-mix(in srgb, var(--c) 35%, #fff); }
  .banner .pill i { display: block; }
  /* The button that folds the card: the one of the mini cards, in the corner. A page that shows several cards one under
     the other can have a chevron instead, and the whole header for it, by these properties (--fold-…). */
  .ovfold { all: unset; box-sizing: border-box; flex: none; order: 9; cursor: pointer; position: var(--fold-position, relative); width: var(--fold-width, 24px); height: var(--fold-height, 24px); margin: var(--fold-margin, -4px -4px -4px 0);
          align-self: var(--fold-align, flex-start); display: grid; place-items: center; border-radius: 50%; color: var(--secondary-text-color); }
  .ovfold::after { content: ""; position: absolute; inset: var(--fold-area, -8px); border-radius: var(--fold-radius, 50%); }
  .ovfold:hover { background: var(--fold-hover, color-mix(in srgb, var(--secondary-text-color) 16%, transparent)); color: var(--primary-text-color); }
  .ovfold:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .ovfold svg { width: 16px; height: 16px; fill: currentColor; display: var(--fold-arrows, block); pointer-events: none; }
  .ovfold svg.chevron { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; display: var(--fold-chevron, none); }
  .ovfold[aria-expanded="true"] .chevron { transform: rotate(180deg); }
  .ovfold[aria-expanded="true"] .out, .ovfold[aria-expanded="false"] .in { display: none; }
  .plain:has(> .ovfold) { position: relative; }
  .plain:has(> .ovfold) > .acts { position: relative; z-index: 1; }
  .banner .ovfold { position: absolute; z-index: 1; inset: var(--fold-corner, 5px 5px auto auto); width: var(--fold-wide, 24px); height: var(--fold-wide, 24px); margin: 0; padding: var(--fold-padding, 0); place-items: var(--fold-place, center);
          color: #33506b; background: var(--fold-plate, rgba(255,255,255,.55)); box-shadow: var(--fold-plate, inset 0 0 0 1px rgba(255,255,255,.7)); }
  .banner.night .ovfold { color: #fff; background: var(--fold-plate, rgba(255,255,255,.12)); box-shadow: var(--fold-plate, inset 0 0 0 1px rgba(255,255,255,.2)); }
  .banner .ovfold:hover { color: #33506b; background: var(--fold-plate, rgba(255,255,255,.75)); }
  .banner.night .ovfold:hover { color: #fff; background: var(--fold-plate, rgba(255,255,255,.22)); }
  .banner .ovfold svg.chevron { box-sizing: border-box; width: 28px; height: 28px; padding: 5px; border-radius: 50%; background: rgba(255,255,255,.6); }
  .banner.night .ovfold svg.chevron { background: rgba(20,26,38,.45); }
  :host([folded]) .banner:has(.ovfold) { margin-bottom: -12px; }
  .banner:has(.ovfold) .acts { right: 38px; }
  :host([folded]) .ovgrid { display: none; }
  .banner .acts { position: absolute; z-index: 2; top: 6px; right: 6px; gap: 6px; }
  .banner .act { position: relative; width: 28px; height: 28px; min-width: 0; min-height: 0; padding: 0; border: 0; justify-content: center; color: #33506b; background: rgba(255,255,255,.6); box-shadow: inset 0 0 0 1px rgba(255,255,255,.7); }
  .banner.night .act { color: #fff; background: rgba(20,26,38,.45); box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); }
  .banner .act::after { content: ""; position: absolute; inset: -6px -3px; }
  .banner .act svg { width: 16px; height: 16px; }
  .banner .act span { display: none; }
  @container ov (max-width: 379px) { .banner { --sw: 138px; } }
  @container ov (max-width: 319px) { .banner { --sw: 104px; } }
  @container ov (max-width: 260px) { .banner { --sw: 64px; } .badge { display: none; } }
  /* Tiles. */
  .ovgrid { display: grid; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); grid-auto-flow: dense; gap: 8px; margin-top: 12px; }
  .ovgrid:not(:has(.tile, .ovpanel)) { display: none; }
  .tiles { display: contents; }
  .tiles[hidden] { display: none; }
  .tile { position: relative; min-width: 0; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; gap: 8px; padding: 10px; border-radius: 10px;
          background: var(--secondary-background-color, rgba(127,127,127,.08)); }
  .tile.wide { grid-column: 1 / -1; }
  .tile.sel { box-shadow: inset 0 0 0 2px var(--t); }
  .tile.na { opacity: .6; }
  .hit { position: absolute; inset: 0; border-radius: 10px; touch-action: pan-y; }
  .hit:hover { background: color-mix(in srgb, var(--t) 8%, transparent); }
  .banner .hit { z-index: 1; border-radius: 0; }
  .row { position: relative; display: flex; align-items: center; gap: 8px; min-width: 0; pointer-events: none; }
  .row .act, .acts.under .act { pointer-events: auto; }
  /* A plate behind the drawing: a dark device still shows on a dark card. */
  .pic { flex: none; box-sizing: border-box; width: 56px; height: 56px; padding: 4px; border-radius: 10px; display: grid; place-items: center; overflow: hidden;
         background: color-mix(in srgb, var(--primary-text-color, #212121) 9%, transparent); }
  .pic > * { max-width: 100%; max-height: 100%; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .txt b { font-size: 14px; font-weight: 500; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt small { font-size: 13px; line-height: 1.3; color: var(--secondary-text-color); overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .tile.on .txt small { color: color-mix(in srgb, var(--t) 55%, var(--primary-text-color, #212121)); }
  .acts { flex: none; display: flex; align-items: center; gap: 6px; }
  .acts.under { position: relative; justify-content: space-between; pointer-events: none; }
  .act { flex: none; min-height: 40px; min-width: 40px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-size: 13px; font-weight: 500; white-space: nowrap;
         color: var(--primary-text-color); border: 1px solid color-mix(in srgb, var(--primary-text-color, #212121) 18%, transparent); }
  .act svg { width: 20px; height: 20px; flex: none; }
  .act:hover { background: color-mix(in srgb, var(--t, var(--c)) 8%, transparent); border-color: color-mix(in srgb, var(--t, var(--c)) 40%, transparent); }
  .act.on { color: color-mix(in srgb, var(--t, var(--c)) 75%, var(--primary-text-color, #212121)); border-color: color-mix(in srgb, var(--t, var(--c)) 55%, transparent); }
  .act[disabled] { opacity: .35; pointer-events: none; }
  .act.sure, .banner .act.sure { color: #fff; background: var(--error-color, #db4437); border-color: transparent; }
  .plain .act.words { padding: 0 14px; }
  .plain .act.words:not(:has(span)) { padding: 0; }
  .aim { min-width: 34px; text-align: center; font-size: 15px; font-weight: 500; color: color-mix(in srgb, var(--t) 55%, var(--primary-text-color, #212121)); }
  @container ov (max-width: 400px) { .plain .act.words span { display: none; } .plain .act.words { padding: 0; } }
  /* 8 px to see, 24 px to grab. */
  .bar { position: relative; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--primary-text-color, #212121) 14%, transparent); pointer-events: none; }
  .bar[role] { pointer-events: auto; cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
  .bar[role]::after { content: ""; position: absolute; inset: -8px 0; }
  .bar i { position: absolute; top: 0; bottom: 0; min-width: 3px; border-radius: 4px; background: var(--t); }
  .bar i:not(.live):not(:only-child) { opacity: .6; }
  /* The open device, under its row; the margin shows its tile above it when the page scrolls to it. */
  .ovpanel { grid-column: 1 / -1; min-width: 0; scroll-margin: 150px 0 12px; position: relative; border-radius: 12px; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--t) 60%, transparent);
           --ha-card-background: transparent; --ha-card-box-shadow: none; --ha-card-border-width: 0; --ov-close: 36px; }
  .ovclose { position: absolute; z-index: 2; top: 6px; right: 6px; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: var(--secondary-text-color); }
  .ovclose svg { width: 20px; height: 20px; }
  .ovclose:hover { color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color, #212121) 8%, transparent); }
  /* A single device is the card: unfolded, it stays the header of its full card, which does without its own. */
  .lone { position: relative; display: flex; flex-direction: column; gap: 10px; }
  .lone .row { gap: 12px; }
  /* Nothing under it: the card ends on the banner's ground. */
  .lone > .banner:last-child { margin-bottom: -12px; }
  .lone .pic { width: 60px; height: 60px; }
  .lone > .banner + .acts, .lone > .banner + .bar { margin-top: 2px; }
  .top:has(.lone) ~ .ovgrid > .ovpanel { box-shadow: none; --ov-head: none; --ov-close: 0px; }
  .top:has(.lone) ~ .ovgrid > .ovpanel > .ovclose { display: none; }
  .lone:has(> .hit[aria-expanded="true"]) > .bar, .lone:has(.banner > .hit[aria-expanded="true"]) > :not(.banner) { display: none; }
  /* A phone: the button under the name, which keeps the width. */
  @container ov (max-width: 420px) {
    .tile:not(.wide) .row { flex-wrap: wrap; }
    .tile:not(.wide) .row .acts { flex: 1 0 100%; justify-content: flex-end; }
    .tile:not(.wide) .row .txt { flex-basis: 0; }
  }
  @container ov (max-width: 260px) { .ovgrid { grid-template-columns: minmax(0, 1fr); } }
`;
