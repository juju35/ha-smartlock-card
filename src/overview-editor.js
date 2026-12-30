// ---------------------------------------------------------------------------
// Editor of the overview
// ---------------------------------------------------------------------------
// The options of the card in a form, then its devices in a list: dragged by their handle (or moved with ↑ and ↓), their
// drawing picked among the ones the card knows, hidden with their eye. The list is written in `entities` once something
// is changed in it, the plain IDs as they are; put back to automatic, the card finds its devices by itself again.
import { esc } from "./helpers.js";
import { morph } from "./shared-styles.js";
import { ovEntry, ovIcon } from "./overview-base.js";

// The labels of the form's fields, the others being named as in the full card's editor.
const LABELS = { title: "ov_name", area: "ov_area", sort: "ov_sort", columns: "ov_columns", add: "ov_add" };
const OV_GRIP = '<svg viewBox="0 0 14 20" fill="currentColor" aria-hidden="true"><path d="M1.5 2.500h3v3h-3zM9.500 2.500h3v3h-3zM1.500 8.500h3v3h-3zM9.500 8.500h3v3h-3zM1.500 14.500h3v3h-3zM9.500 14.500h3v3h-3z"/></svg>';

// A row dragged by its handle, with the finger or the mouse; Escape gives up. From ha-smart-comfort.
export const ovDragRow = (ev, done) => {
  const grip = ev.target.closest?.(".grip");
  const item = grip?.closest(".row");
  if (!item || ev.button || ev.isPrimary === false) return;
  ev.preventDefault();
  const list = item.parentElement;
  const rows = [...list.children];
  const ids = () => [...list.children].map((el) => el.dataset.id);
  const before = ids().join();
  const rank = rows.indexOf(item);
  const grab = ev.clientY - item.getBoundingClientRect().top;
  const off = new AbortController();
  let y = ev.clientY;
  let shift = 0;
  // The row held never moves in the page, or the finger would lose it: its neighbours do.
  const back = () => {
    for (const el of rows.slice(0, rank)) list.insertBefore(el, item);
    list.append(...rows.slice(rank + 1));
  };
  const follow = () => {
    shift = y - grab - (item.getBoundingClientRect().top - shift);
    item.style.transform = `translateY(${shift}px)`;
    return item.getBoundingClientRect();
  };
  const settle = () => {
    for (;;) {
      const box = follow();
      const prev = item.previousElementSibling;
      const next = item.nextElementSibling;
      const middle = (el) => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
      if (prev && box.top < middle(prev)) list.insertBefore(prev, item.nextSibling);
      else if (next && box.bottom > middle(next)) list.insertBefore(next, item);
      else return;
    }
  };
  const end = () => {
    off.abort();
    item.classList.remove("drag");
    item.style.transform = "";
    const after = ids();
    back();
    if (after.join() !== before) done(after);
  };
  const cancel = () => {
    back();
    end();
  };
  const on = (el, type, act, capture = false) => el.addEventListener(type, act, { capture, signal: off.signal });
  item.classList.add("drag");
  on(grip, "pointermove", (e) => {
    y = e.clientY;
    settle();
  });
  on(grip, "pointercancel", cancel);
  on(grip, "lostpointercapture", end);
  on(window, "scroll", settle, true);
  on(window, "keydown", (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  }, true);
  grip.setPointerCapture(ev.pointerId);
};

// `fields(tr)` the form (`tr` translates), `domains` what can be added, `options` the options of the drawing, `choices(card, item)` the
// drawings ({ option, value, label, art }, the first option's first: a new one of it clears the others).
export const ovEditor = ({ card, fields, domains, options, choices, styles = "" }) =>
  class extends HTMLElement {
    // For a page that builds the card for a room and lets the drawing of a device be chosen: those it can have, for `entry`, its
    // entry in `entities`, named in `language`. `auto`: the name of the one found by itself; `styles`: those the drawings need.
    static pictures({ hass, entry, language }) {
      const probe = document.createElement(card.tag);
      const bare = Object.fromEntries(Object.entries(entry).filter(([k]) => !options.includes(k)));
      probe.setConfig({ entities: [bare], ...(language && { language }) });
      probe._hass = hass;
      const item = probe._item(bare);
      return { options, auto: item.kindName || "", styles, list: choices(probe, item, (k) => probe._t(k)) };
    }

    setConfig(config) {
      this._config = config;
      this._update();
    }

    set hass(hass) {
      this._hass = hass;
      this._update();
    }

    _t(key) {
      return this._probe()._t(key);
    }

    _emit(config) {
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      this._update();
    }

    // The devices as listed, else as the card finds them.
    _rows() {
      const listed = (this._config.entities || []).map(ovEntry).filter(Boolean);
      return listed.length ? listed : this._probe()._collect().map((x) => x.conf);
    }

    // The card itself, never shown: it names and draws the devices. Configured again only for another configuration, and
    // without `hass` then: it would draw itself.
    _probe(config = this._config) {
      const probe = (this._card ||= document.createElement(card.tag));
      if (probe._ovFor !== config) {
        probe._hass = null;
        probe.setConfig({ ...config });
        probe._ovFor = config;
      }
      probe._hass = this._hass;
      return probe;
    }

    _write(rows) {
      const { entities, ...rest } = this._config;
      const list = rows.map((r) => (Object.keys(r).length === 1 ? r.entity : r));
      this._emit(list.length ? { ...rest, entities: list } : rest);
    }

    _form(name, schema, data, changed) {
      const form = document.createElement("ha-form");
      form.computeLabel = (s) => this._t(LABELS[s.name] || s.name);
      form.computeHelper = (s) => (s.name === "area" ? this._t("ov_area_helper") : undefined);
      form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        changed(ev.detail.value);
      });
      this[name] = form;
      return form;
    }

    _build() {
      const root = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = OV_EDITOR_STYLES + styles;
      this._list = document.createElement("div");
      root.append(
        style,
        this._form("_main", null, null, (value) => {
          const config = { ...value };
          for (const [k, v] of Object.entries(config)) if (v === "" || v == null || (Array.isArray(v) && !v.length) || card.defaults[k] === v) delete config[k];
          // The order shown without `sort` is not written.
          if (!this._config.sort && config.sort === this._probe()._sort()) delete config.sort;
          if (this._config.entities) config.entities = this._config.entities;
          this._emit(config);
        }),
        this._list,
        this._form("_add", null, null, ({ add }) => {
          const rows = this._rows();
          if (add && !rows.some((r) => r.entity === add)) this._write([...rows, { entity: add }]);
        }),
      );
      this._list.addEventListener("click", (ev) => this._click(ev));
      this._list.addEventListener("pointerdown", (ev) => ovDragRow(ev, (ids) => this._order(ids)));
      this._list.addEventListener("keydown", (ev) => {
        const id = ev.target.closest?.(".grip")?.closest(".row").dataset.id;
        const by = { ArrowUp: -1, ArrowDown: 1 }[ev.key];
        if (!id || !by) return;
        ev.preventDefault();
        const ids = this._rows().map((r) => r.entity);
        const at = ids.indexOf(id);
        if (at + by < 0 || at + by >= ids.length) return;
        ids.splice(at + by, 0, ids.splice(at, 1)[0]);
        this._order(ids);
        this._list.querySelector(`.row[data-id="${CSS.escape(id)}"] .grip`)?.focus();
      });
    }

    _order(ids) {
      const rows = this._rows();
      // An order made by hand is the one shown: a list without `sort` keeps its own.
      const { sort, ...rest } = this._config;
      this._config = rest;
      this._write(ids.map((id) => rows.find((r) => r.entity === id)).filter(Boolean));
    }

    _click(ev) {
      const el = ev.target.closest("[data-act]");
      if (!el) return;
      const id = el.closest(".row")?.dataset.id;
      const change = (patch) =>
        this._write(this._rows().map((r) => (r.entity === id ? Object.fromEntries(Object.entries({ ...r, ...patch }).filter(([, v]) => v !== undefined)) : r)));
      if (el.dataset.act === "pick") {
        this._pick = this._pick === id ? null : id;
        this._update();
      } else if (el.dataset.act === "choose") {
        this._pick = null;
        const { option, value } = el.dataset;
        const cleared = option && option !== options[0] ? {} : Object.fromEntries(options.map((o) => [o, undefined]));
        change({ ...cleared, ...(option ? { [option]: value } : {}) });
      } else if (el.dataset.act === "eye") {
        const found = this._probe({ ...this._config, entities: undefined })._found();
        // One added by hand leaves the list; the others stay in it, hidden.
        const row = this._rows().find((r) => r.entity === id);
        if (row.hidden || found.includes(id)) change({ hidden: row.hidden ? undefined : true });
        else this._write(this._rows().filter((r) => r.entity !== id));
      } else if (el.dataset.act === "reset") this._write([]);
    }

    _row(conf, probe) {
      const known = !!this._hass.states[conf.entity];
      const item = probe._item(conf);
      const set = (o) => conf[o] != null && conf[o] !== "auto";
      const own = options.some(set);
      const name = conf.name || (known && item.fullName) || conf.entity;
      const button = (act, label, body, cls = "", more = "") => `<button class="${cls}" data-act="${act}" title="${esc(label)}" aria-label="${esc(`${label} · ${name}`)}"${more}>${body}</button>`;
      const all = this._pick === conf.entity ? choices(probe, item, (k) => this._t(k)) : null;
      const auto = all && probe._item({ ...conf, ...Object.fromEntries(options.map((o) => [o, undefined])) });
      const grid = all
        ? `<div class="pick" role="group" aria-label="${esc(this._t("ov_picture"))}"><button class="auto" data-act="choose" aria-pressed="${!own}"><span>${esc(this._t("ov_auto"))}</span><small>${esc(auto.kindName || "")}</small></button>${all
            .map((c) => `<button data-act="choose" data-option="${c.option}" data-value="${esc(c.value)}" aria-pressed="${set(c.option) && conf[c.option] === c.value}">${c.art}<span>${esc(c.label)}</span></button>`)
            .join("")}</div>`
        : "";
      return `<div class="row${conf.hidden ? " off" : ""}" data-id="${esc(conf.entity)}"><div class="line">
        <button class="grip" title="${esc(this._t("ov_move"))}" aria-label="${esc(`${this._t("ov_move")} · ${name}`)}">${OV_GRIP}</button>
        ${button("pick", this._t("ov_picture"), `${item.pic}${own ? '<i class="own"></i>' : ""}`, "art", ` aria-expanded="${!!all}"`)}
        <span class="txt"><b>${esc(name)}</b><small>${esc(conf.hidden ? this._t("ov_hidden") : item.kindName || "")}</small></span>
        ${button("eye", this._t(conf.hidden ? "ov_show_it" : "ov_hide_it"), ovIcon(conf.hidden ? "hidden" : "eye"), "eye", ` aria-pressed="${!conf.hidden}"`)}</div>${grid}</div>`;
    }

    _update() {
      if (!this._hass || !this._config) return;
      if (!this.shadowRoot) this._build();
      const { entities, ...rest } = this._config;
      const memo = (key, deps, make) => {
        const hit = (this._memo ||= {})[key];
        if (hit && hit.deps.every((d, i) => d === deps[i])) return hit.value;
        this._memo[key] = { deps, value: make() };
        return this._memo[key].value;
      };
      const texts = this._t("ov_items");
      this._main.hass = this._add.hass = this._hass;
      this._main.data = memo("data", [this._config], () => ({ ...card.defaults, sort: this._probe()._sort(), ...rest }));
      this._main.schema = memo("schema", [texts], () => fields((k) => this._t(k)));
      this._add.data = memo("add", [this._config], () => ({}));
      this._add.schema = memo("addSchema", [texts], () => [{ name: "add", selector: { entity: { domain: domains } } }]);
      const rows = this._rows();
      const probe = this._probe();
      const html = `<h3>${esc(texts)}</h3><p>${esc(this._t("ov_items_helper"))}</p><div class="rows">${rows.map((r) => this._row(r, probe)).join("")}</div>${
        entities?.length ? `<button class="reset" data-act="reset">${esc(this._t("ov_reset"))}</button>` : ""
      }`;
      const key = html.replace(/\b[a-z]{2}\d+(?=[a-z]*["')])/g, "");
      if (key === this._html || this._list.querySelector(".drag")) return;
      this._html = key;
      morph(this._list, html);
    }
  };

export const OV_EDITOR_STYLES = `
  :host { display: block; }
  h3 { margin: 20px 0 2px; font-size: 16px; font-weight: 500; }
  p { margin: 0 0 10px; font-size: 13px; color: var(--secondary-text-color); }
  button { all: unset; box-sizing: border-box; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .rows { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
  .row { color: var(--primary-text-color, #212121); border-radius: 10px; background: var(--secondary-background-color, rgba(127,127,127,.08)); }
  .row.drag { position: relative; z-index: 2; box-shadow: 0 0 0 1px var(--primary-color), 0 8px 20px rgba(0,0,0,.3); }
  .line { display: flex; align-items: center; gap: 8px; min-height: 56px; padding: 4px 4px 4px 0; }
  .grip { flex: none; width: 36px; height: 48px; display: grid; place-items: center; color: var(--secondary-text-color); cursor: grab; touch-action: none; }
  .grip svg { width: 14px; height: 20px; }
  .art { position: relative; flex: none; width: 52px; height: 48px; border-radius: 10px; display: grid; place-items: center; background: color-mix(in srgb, var(--primary-text-color, #212121) 9%, transparent); }
  .art > :first-child { max-width: 42px; max-height: 42px; }
  .own { position: absolute; top: -2px; right: -2px; width: 10px; height: 10px; border-radius: 50%; background: var(--error-color, #db4437); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .txt b, .txt small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt b { font-size: 14px; font-weight: 500; }
  small { font-size: 12px; color: var(--secondary-text-color); }
  .eye { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; color: var(--secondary-text-color); }
  .eye svg { width: 20px; height: 20px; }
  .off .art, .off .txt { opacity: .5; }
  .pick { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; padding: 4px 8px 10px; }
  .pick button { min-height: 88px; padding: 8px 4px; border-radius: 10px; border: 1px solid var(--divider-color, rgba(127,127,127,.3)); display: flex; flex-direction: column;
                 align-items: center; justify-content: space-between; gap: 4px; font-size: 12px; line-height: 1.25; text-align: center; background: color-mix(in srgb, var(--primary-text-color, #212121) 5%, transparent); }
  .pick button > :first-child:not(span) { max-width: 60px; max-height: 52px; }
  .pick button[aria-pressed="true"] { border-color: var(--primary-color); box-shadow: inset 0 0 0 1px var(--primary-color); }
  .pick .auto { grid-column: 1 / -1; min-height: 44px; padding: 6px 12px; flex-direction: row; font-size: 14px; }
  .reset { min-height: 40px; margin-bottom: 12px; padding: 0 14px; border-radius: 999px; font-size: 14px; border: 1px solid var(--divider-color, rgba(127,127,127,.3)); }
`;
