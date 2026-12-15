"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target2, all) => {
  for (var name in all)
    __defProp(target2, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  currentMessageLine: () => currentMessageLine,
  default: () => Chimaera,
  endsWithBlockId: () => endsWithBlockId,
  insertReplyLine: () => insertReplyLine,
  replyItemHay: () => replyItemHay,
  replyItemText: () => replyItemText
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// src/marks.ts
var import_obsidian = require("obsidian");
var P_COUNT = "chimaera-count";
var P_DAYS = "chimaera-days";
var P_LINKS = "chimaera-links";
var P_INLINE = "chimaera-inline";
var P_INDEX = "chimaera-index";
var P_ROOM = "chimaera-room";
function splitFrontmatter(text) {
  if (text.startsWith("---\n") || text.startsWith("---\r\n")) {
    const end = text.indexOf("\n---", 3);
    if (end !== -1) {
      const after = text.indexOf("\n", end + 4);
      const cut = after === -1 ? text.length : after + 1;
      return { fm: text.slice(0, cut), body: text.slice(cut) };
    }
  }
  return { fm: "", body: text };
}
function innerLines(fm) {
  const lines2 = fm.replace(/\r?\n$/, "").split(/\r?\n/);
  return lines2.slice(1, -1);
}
function readProps(text) {
  const { fm } = splitFrontmatter(text);
  if (!fm) return {};
  try {
    const o = (0, import_obsidian.parseYaml)(innerLines(fm).join("\n"));
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
}
var asNumber = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
var asList = (v) => Array.isArray(v) ? v.map((x) => String(x)) : null;
var isKakaoFile = (text) => {
  const p = readProps(text);
  return asNumber(p[P_COUNT]) !== null || asList(p[P_DAYS]) !== null || /<!--chimaera-count:\d+-->/.test(text);
};
function setProps(text, changes) {
  const { fm, body } = splitFrontmatter(text);
  const eol = fm.includes("\r\n") ? "\r\n" : "\n";
  const inner = fm ? innerLines(fm) : [];
  const before = inner.join("\n");
  let removed = false;
  for (const [key, value] of Object.entries(changes)) {
    const start = inner.findIndex((l) => l.startsWith(key + ":"));
    if (start !== -1) {
      let end = start + 1;
      while (end < inner.length && /^(\s|-(\s|$))/.test(inner[end])) end++;
      inner.splice(start, end - start);
      removed = true;
    }
    if (value !== void 0) inner.push(`${key}: ${JSON.stringify(value)}`);
  }
  if (inner.join("\n") === before) return text;
  if (inner.length === 0 && (removed || !fm)) return body;
  return ["---", ...inner, "---"].join(eol) + eol + body;
}
var linksLine = (items) => items.map((i) => `[[${i}]]`).join(" ");
var LINKS_ONLY = /^(?:\[\[[^\[\]]+\]\]\s*)+$/;
var linkItems = (line) => [...line.matchAll(/\[\[([^\[\]]+)\]\]/g)].map((m) => m[1]);
function findLinksLine(lines2, items) {
  const want = linksLine(items);
  for (let i = lines2.length - 1; i >= 0; i--) if (lines2[i].trim() === want) return i;
  let last = lines2.length - 1;
  while (last >= 0 && lines2[last].trim() === "") last--;
  if (last >= 0 && LINKS_ONLY.test(lines2[last].trim()) && linkItems(lines2[last]).length === items.length) return last;
  return -1;
}
function tailStart(lines2, props) {
  const items = asList(props[P_LINKS]);
  const i = items ? findLinksLine(lines2, items) : -1;
  return i === -1 ? lines2.length : i;
}
var OLD_LINK_LINE = "<!--char-links-->";
var OLD_INDEX = "<!--chimaera-index-->";
var OLD_INLINE_RE = /^<!--chimaera-inline:(.*)-->$/;
var OLD_COUNT_LINE_RE = /^<!--chimaera-count:(\d+)-->$/;
var OLD_DAY_LABEL_RE = /^(\[(\d{2})\.(\d{1,2})\.(\d{1,2})\])\s*<!--chimaera-count:(\d+)-->\s*$/;
var pad = (n) => String(n).padStart(2, "0");
var hasOldMarks = (text) => text.includes("<!--chimaera-") || text.includes(OLD_LINK_LINE);
function dropLine(lines2, i) {
  lines2.splice(i, 1);
  while (i > 0 && lines2[i - 1].trim() === "") lines2.splice(--i, 1);
}
function migrate(text) {
  if (!hasOldMarks(text)) return text;
  const { fm, body } = splitFrontmatter(text);
  const props = readProps(text);
  const lines2 = body.split("\n");
  const changes = {};
  const ix = lines2.findIndex((l) => l.trim() === OLD_INDEX);
  if (ix !== -1) {
    dropLine(lines2, ix);
    changes[P_INDEX] = true;
  }
  const records = [];
  for (let i = lines2.length - 1; i >= 0; i--) {
    const m = OLD_INLINE_RE.exec(lines2[i].trim());
    if (!m) continue;
    try {
      records.unshift(...JSON.parse(m[1]).map((r) => JSON.stringify(r)));
    } catch {
    }
    dropLine(lines2, i);
  }
  if (records.length) changes[P_INLINE] = [...asList(props[P_INLINE]) ?? [], ...records];
  for (let i = 0; i < lines2.length; i++) {
    if (!lines2[i].includes(OLD_LINK_LINE)) continue;
    lines2[i] = lines2[i].replace(OLD_LINK_LINE, "").replace(/\s+$/, "");
    changes[P_LINKS] = linkItems(lines2[i]);
  }
  const days = /* @__PURE__ */ new Map();
  for (const e of asList(props[P_DAYS]) ?? []) {
    const [k, n] = e.split("=");
    if (k && n !== void 0 && /^\d+$/.test(n)) days.set(k, +n);
  }
  let period = false;
  for (let i = 0; i < lines2.length; i++) {
    const m = OLD_DAY_LABEL_RE.exec(lines2[i]);
    if (!m) continue;
    lines2[i] = m[1];
    days.set(`${2e3 + +m[2]}.${pad(+m[3])}.${pad(+m[4])}`, +m[5]);
    period = true;
  }
  if (period) {
    changes[P_DAYS] = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
  } else {
    const ci = lines2.findIndex((l) => OLD_COUNT_LINE_RE.test(l.trim()));
    if (ci !== -1) {
      changes[P_COUNT] = +OLD_COUNT_LINE_RE.exec(lines2[ci].trim())[1];
      dropLine(lines2, ci);
    }
  }
  if (Object.keys(changes).length === 0) return text;
  let next = lines2.join("\n");
  if (body.endsWith("\n") && !next.endsWith("\n")) next += "\n";
  return setProps(fm + next, changes);
}

// src/chat.ts
var REPLY_WIKI = /^\[\[([^\[\]|#]*)#\^([A-Za-z0-9-]+)(?:\|[^\[\]]*)?\]\]$/;
var REPLY_MD = /^\[[^\[\]]*\]\((<[^<>]*>|[^()\s<>]*)\)$/;
function replyTarget(line) {
  const t = line.trim();
  const w = REPLY_WIKI.exec(t);
  if (w) return { path: w[1], id: w[2] };
  const m = REPLY_MD.exec(t);
  if (!m) return null;
  const raw = m[1].replace(/^<|>$/g, "");
  const at = raw.indexOf("#^");
  if (at < 0 || !/^[A-Za-z0-9-]+$/.test(raw.slice(at + 2))) return null;
  let path = raw.slice(0, at);
  try {
    path = decodeURI(path);
  } catch {
  }
  return { path, id: raw.slice(at + 2) };
}
var DAY_LABEL = /^\[(\d{2})\.(\d{1,2})\.(\d{1,2})\]\s*(?:<!--chimaera-count:\d+-->)?\s*$/;
var MONTH_LABEL = /^\[(\d{2})\.(\d{1,2})\]\s*$/;
var LINKS_ONLY2 = /^(?:\[\[[^\[\]]+\]\]\s*)+$/;
var OLD_COMMENT = /^<!--chimaera-[^>]*-->$|^<!--char-links-->$/;
var NAME_LINE = /^(.+?): (.*)$|^(.+?):$/;
var pad2 = (n) => String(n).padStart(2, "0");
var GAP = "\u200C";
var NBSP = "\xA0";
var GAP_CHARS = /[\u200C\u00A0]/;
var BLOCK_ID = /[ \t]\^([A-Za-z0-9-]+)$/;
function splitBlockId(line) {
  const m = BLOCK_ID.exec(line);
  return m ? { text: line.slice(0, m.index), id: m[1] } : { text: line, id: null };
}
var isGapLine = (line) => GAP_CHARS.test(line) && line.replace(/\u200C/g, "").trim() === "";
function makeBlockId(date, n) {
  const num = String(n).padStart(3, "0");
  const m = date ? /^\d{2}(\d{2})\.(\d{2})\.(\d{2})$/.exec(date) : null;
  return m ? `k${m[1]}${m[2]}${m[3]}-${num}` : `k-${num}`;
}
function blockIdNumber(id) {
  const m = /^k(?:\d{6})?-(\d+)$/.exec(id);
  return m ? +m[1] : null;
}
function messageBlockLine(chat, start) {
  let at = chat[start]?.id ? start : -1;
  for (let j = start + 1; j < chat.length; j++) {
    const k = chat[j].kind;
    if (k === "cont") {
      if (chat[j].id) at = j;
      continue;
    }
    if (k === "blank") continue;
    break;
  }
  return at;
}
function messageBlockId(chat, start) {
  let id = chat[start]?.id ?? null;
  for (let j = start + 1; j < chat.length; j++) {
    const k = chat[j].kind;
    if (k === "cont") {
      id = chat[j].id ?? id;
      continue;
    }
    if (k === "blank") continue;
    break;
  }
  return id;
}
function unescapeMd(s) {
  return s.replace(/\\([\\`*_~=%#\[\]<>|$^&+\-.)])/g, "$1");
}
function linkDisplay(s) {
  return s.replace(
    /\[\[([^\[\]|]+)(?:\|([^\[\]]*))?\]\]/g,
    (_m, target2, alias) => alias !== void 0 ? alias : target2.replace(/^.*\//, "").replace(/#.*$/, "")
  );
}
var visible = (s) => linkDisplay(unescapeMd(s));
function namePrefix(line) {
  const m = NAME_LINE.exec(line);
  if (!m) return null;
  const raw = m[1] ?? m[3];
  if (/^\s/.test(raw) || raw.length > 60) return null;
  return { raw, rest: m[2] ?? "" };
}
function blockInner(lines2) {
  const inner = lines2.map(() => false);
  const blank = (l) => l.trim() === "" && !isGapLine(l);
  let i = 0;
  while (i < lines2.length) {
    if (blank(lines2[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < lines2.length && !blank(lines2[j])) j++;
    const ours = [];
    for (let k = i; k < j; k++) {
      const id = splitBlockId(lines2[k].replace(/\r$/, "")).id;
      if (id && blockIdNumber(id) !== null) ours.push(k);
    }
    const s0 = j - i >= 2 && replyTarget(lines2[i].replace(/\r$/, "")) ? i + 1 : i;
    const first = lines2[s0].replace(/\r$/, "");
    const label = DAY_LABEL.test(first) || MONTH_LABEL.test(first);
    if (!label && ours.length === 1 && ours[0] === j - 1) for (let k = s0 + 1; k < j; k++) inner[k] = true;
    i = j;
  }
  return inner;
}
function countNames(lines2) {
  const out = /* @__PURE__ */ new Map();
  const inner = blockInner(lines2);
  for (let i = 0; i < lines2.length; i++) {
    if (inner[i]) continue;
    const p = namePrefix(splitBlockId(lines2[i].replace(/\r$/, "")).text);
    if (p) {
      const n = visible(p.raw);
      out.set(n, (out.get(n) ?? 0) + 1);
    }
  }
  return out;
}
function parseChat(lines2, known = /* @__PURE__ */ new Set(), names = /* @__PURE__ */ new Set()) {
  const counts = countNames(lines2);
  const out = [];
  let speaker = null;
  let label = null;
  let inMessage = false;
  let block = "unknown";
  const inner = blockInner(lines2);
  for (let idx = 0; idx < lines2.length; idx++) {
    const { text: line, id } = splitBlockId(lines2[idx].replace(/\r$/, ""));
    const base = { speaker: null, text: "", nameLen: 0, date: label, id };
    if (isGapLine(line) && inMessage) {
      out.push({ ...base, kind: "cont", speaker, text: "" });
      continue;
    }
    if (inner[idx] && inMessage) {
      out.push({ ...base, kind: "cont", speaker, text: visible(line) });
      continue;
    }
    if (line.trim() === "") {
      out.push({ ...base, kind: "blank" });
      continue;
    }
    const d = DAY_LABEL.exec(line);
    if (d) {
      label = `${2e3 + +d[1]}.${pad2(+d[2])}.${pad2(+d[3])}`;
      inMessage = false;
      speaker = null;
      block = "unknown";
      out.push({ ...base, kind: "day", date: label, text: label });
      continue;
    }
    const mo = MONTH_LABEL.exec(line);
    if (mo) {
      inMessage = false;
      speaker = null;
      block = "unknown";
      out.push({ ...base, kind: "month", text: `${2e3 + +mo[1]}.${pad2(+mo[2])}` });
      continue;
    }
    const next = lines2[idx + 1]?.replace(/\r$/, "") ?? "";
    if (replyTarget(line) && next.trim() !== "" && !isGapLine(next) && !DAY_LABEL.test(next) && !MONTH_LABEL.test(next)) {
      out.push({ ...base, kind: "reply", text: line.trim() });
      const n = splitBlockId(next);
      const np = namePrefix(n.text);
      const nname = np ? visible(np.raw) : "";
      const named = np && (names.size > 0 ? names.has(nname) : block !== "nameless");
      idx++;
      out.push({ speaker: named ? nname : "", text: visible(named ? np.rest : n.text), nameLen: named ? nname.length + 2 : 0, date: label, id: n.id, kind: "start", reply: line.trim() });
      speaker = named ? nname : "";
      inMessage = true;
      if (named) block = "named";
      continue;
    }
    if (LINKS_ONLY2.test(line.trim()) || OLD_COMMENT.test(line.trim())) {
      inMessage = false;
      out.push({ ...base, kind: "links", text: visible(line) });
      continue;
    }
    if (block === "nameless") {
      out.push({ ...base, kind: "plain", text: visible(line) });
      continue;
    }
    const p = namePrefix(line);
    const name = p ? visible(p.raw) : "";
    const isName = names.size > 0 ? names.has(name) : block === "unknown" || known.size === 0 || known.has(name) || (counts.get(name) ?? 0) >= 2;
    if (p && isName) {
      block = "named";
      speaker = name;
      inMessage = true;
      out.push({ ...base, kind: "start", speaker: name, text: visible(p.rest), nameLen: name.length + 2 });
      continue;
    }
    if (block === "unknown") {
      block = "nameless";
      out.push({ ...base, kind: "plain", text: visible(line) });
      continue;
    }
    if (inMessage) out.push({ ...base, kind: "cont", speaker, text: visible(line) });
    else out.push({ ...base, kind: "plain", text: visible(line) });
  }
  return out;
}
function titleDate(basename) {
  const m = /^(\d{2}|\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(basename.trim());
  if (!m) return null;
  const y = m[1].length === 2 ? 2e3 + +m[1] : +m[1];
  const mo = +m[2];
  const d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}.${pad2(mo)}.${pad2(d)}`;
}
function stampDate(ms) {
  const t = new Date(ms);
  return `${t.getFullYear()}.${pad2(t.getMonth() + 1)}.${pad2(t.getDate())}`;
}
var inputDate = (v) => v.replace(/-/g, ".");
function findMessage(lines2, id, known = /* @__PURE__ */ new Set(), names = /* @__PURE__ */ new Set()) {
  const chat = parseChat(lines2, known, names);
  const end = chat.findIndex((c) => c.id === id);
  if (end === -1) return null;
  let start = end;
  while (start > 0 && chat[start].kind !== "start" && (chat[start].kind === "cont" || chat[start].kind === "blank")) start--;
  if (chat[start].kind !== "start") start = end;
  const out = chat.slice(start, end + 1).filter((c) => c.kind === "start" || c.kind === "cont" || c.kind === "plain").map((c) => c.text);
  return { speaker: chat[start].kind === "start" ? chat[start].speaker : null, lines: out };
}

// src/kakao.ts
var MONTHS = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12
};
var MONTH_NAMES = "(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)";
var MOBILE_STAMP = {
  "mobile-ko": /^(\d{4})년 (\d{1,2})월 (\d{1,2})일 (?:오전|오후) \d{1,2}:\d{2}/,
  "mobile-ios": /^(\d{4})\. (\d{1,2})\. (\d{1,2})\. (?:오전|오후) \d{1,2}:\d{2}/,
  "mobile-en": new RegExp(`^(\\d{1,2}) ${MONTH_NAMES} (\\d{4}) at \\d{1,2}:\\d{2} ?[ap]\\.?m\\.?`, "i")
};
var BAND_LINE = /^(\d{4})년 (\d{1,2})월 (\d{1,2})일 \d{1,2}:\d{2}:(.+?):(.*)$/;
var IOS_DAY_LINE = /^\d{4}년 \d{1,2}월 \d{1,2}일 \S+요일$/;
function stampDate2(fmt, m) {
  if (fmt === "mobile-en") return [+m[3], MONTHS[m[2].toLowerCase()], +m[1]];
  return [+m[1], +m[2], +m[3]];
}
var PC_SEPARATOR = {
  "pc-ko": /^-+ (\d{4})년 (\d{1,2})월 (\d{1,2})일 \S+요일 -+$/,
  "pc-en": new RegExp(`^-+ (?:\\S+, )?(\\d{1,2}) ${MONTH_NAMES} (\\d{4}) -+$`, "i")
};
var PC_MESSAGE = {
  "pc-ko": /^\[(.+?)\] \[(?:오전|오후) \d{1,2}:\d{2}\] (.*)$/,
  "pc-en": /^\[(.+?)\] \[\d{1,2}:\d{2}(?: ?[AaPp][Mm])?\] (.*)$/
};
var PC_SYSTEM_PATTERNS = [
  /^(.+)님이 (.+)님을 초대했습니다\.$/,
  /^(.+)님이 들어왔습니다\.$/,
  /^(.+)님이 나갔습니다\.$/,
  /^(.+)님을 내보냈습니다\.$/,
  /^채팅방 관리자가 (.+)님을 내보냈습니다\.$/,
  /^(.+)님이 방장이 되어 팀채팅을 시작했어요!$/,
  /^방장이 (.+)님에서 (.+)님으로 변경되었습니다\.$/,
  /^(.+) invited (.+)\.$/,
  /^The host (.+) started the Team Chat\.$/
];
function isPcSystem(line, speakers) {
  for (const re of PC_SYSTEM_PATTERNS) {
    const m = re.exec(line);
    if (!m) continue;
    const names = m.slice(1).flatMap((g) => g.split(/님, |, | and /));
    if (names.some((n) => speakers.has(n))) return true;
  }
  return false;
}
function detectFormat(head) {
  const lines2 = head.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n").slice(0, 400);
  const score = { "mobile-ko": 0, "mobile-ios": 0, "mobile-en": 0, "pc-ko": 0, "pc-en": 0, band: 0 };
  for (const l of lines2) {
    for (const f of ["mobile-ko", "mobile-ios", "mobile-en"]) if (MOBILE_STAMP[f].test(l)) score[f]++;
    if (BAND_LINE.test(l)) score.band++;
    for (const f of ["pc-ko", "pc-en"]) {
      if (PC_SEPARATOR[f].test(l)) score[f] += 2;
      if (PC_MESSAGE[f].test(l)) score[f]++;
    }
  }
  let best = null;
  for (const f of Object.keys(score)) if (score[f] > 0 && (!best || score[f] > score[best])) best = f;
  return best;
}
function pcSpeaker(fmt, line) {
  if (fmt !== "pc-ko" && fmt !== "pc-en") return null;
  const m = PC_MESSAGE[fmt].exec(line);
  return m ? m[1] : null;
}
var KakaoReader = class {
  constructor(fmt, speakers = /* @__PURE__ */ new Set()) {
    this.fmt = fmt;
    this.speakers = speakers;
    this.cur = null;
    this.date = null;
    this.started = false;
    this.sawMessageToday = false;
  }
  /** 다 끝난 메시지가 있으면 돌려줌 */
  feed(raw) {
    const line = raw.replace(/\r$/, "");
    if (this.fmt === "pc-ko" || this.fmt === "pc-en") return this.feedPc(line);
    if (this.fmt === "band") return this.feedBand(line);
    return this.feedMobile(line, this.fmt);
  }
  end() {
    const done = this.cur;
    this.cur = null;
    if (done) done.content = done.content.replace(/\n+$/, "");
    return done;
  }
  push(msg) {
    const done = this.end();
    this.cur = msg;
    return done;
  }
  append(line) {
    if (this.cur) this.cur.content += "\n" + line;
  }
  feedMobile(line, fmt) {
    const m = MOBILE_STAMP[fmt].exec(line);
    if (m) {
      this.started = true;
      const [y, mo, d] = stampDate2(fmt, m);
      const rest = line.slice(m[0].length);
      const mm = /^, (.+?) : (.*)$/s.exec(rest);
      if (mm) return this.push({ year: y, month: mo, day: d, sender: mm[1], content: mm[2] });
      return this.end();
    }
    if (fmt === "mobile-ios" && IOS_DAY_LINE.test(line)) {
      this.started = true;
      return this.end();
    }
    if (this.started) this.append(line);
    return null;
  }
  feedBand(line) {
    const m = BAND_LINE.exec(line.replace(/^\uFEFF/, ""));
    if (m) {
      this.started = true;
      return this.push({ year: +m[1], month: +m[2], day: +m[3], sender: m[4], content: m[5] });
    }
    if (this.started) this.append(line);
    return null;
  }
  feedPc(line) {
    const fmt = this.fmt;
    const sep = PC_SEPARATOR[fmt].exec(line);
    if (sep) {
      this.date = fmt === "pc-en" ? [+sep[3], MONTHS[sep[2].toLowerCase()], +sep[1]] : [+sep[1], +sep[2], +sep[3]];
      this.sawMessageToday = false;
      return this.end();
    }
    if (!this.date) return null;
    const m = PC_MESSAGE[fmt].exec(line);
    if (m) {
      this.sawMessageToday = true;
      return this.push({ year: this.date[0], month: this.date[1], day: this.date[2], sender: m[1], content: m[2] });
    }
    if (isPcSystem(line, this.speakers)) return null;
    if (!this.sawMessageToday) return null;
    this.append(line);
    return null;
  }
};
var pad3 = (n) => String(n).padStart(2, "0");
var dayKey = (y, m, d) => `${y}.${pad3(m)}.${pad3(d)}`;
var monthKey = (y, m) => `${y}.${pad3(m)}`;
var monthLabel = (y, m) => `[${String(y).slice(2)}.${pad3(m)}]`;
var dayLabel = (y, m, d) => `[${String(y).slice(2)}.${pad3(m)}.${pad3(d)}]`;
var DAY_LABEL_RE = /^\[(\d{2})\.(\d{1,2})\.(\d{1,2})\]\s*$/;
var MONTH_LABEL_RE = /^\[(\d{2})\.(\d{1,2})\]\s*$/;
var URL_RE = /https?:\/\/[^\s<>]+/g;
var MD_SPECIAL = /[\\`*_~=%#\[\]<>|$^&]/g;
var escapeInline = (s) => s.replace(MD_SPECIAL, "\\$&");
function escapeSpan(s) {
  let out = "";
  let last = 0;
  for (const m of s.matchAll(URL_RE)) {
    out += escapeInline(s.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  return out + escapeInline(s.slice(last));
}
function escapeLineStart(line) {
  return line.replace(/^(\s*)([-+])/, "$1\\$2").replace(/^(\s*\d+)([.)])/, "$1\\$2");
}
function escapeMarkdown(text, atLineStart = true) {
  return text.split("\n").map((l, i) => {
    const e = escapeSpan(l);
    return i > 0 || atLineStart ? escapeLineStart(e) : e;
  }).join("\n");
}
function renderMessage(msg, opt, id) {
  const name = opt.nameMap.get(msg.sender) ?? msg.sender;
  const text = opt.showNames ? `${escapeMarkdown(name)}: ${escapeMarkdown(msg.content, false)}` : escapeMarkdown(msg.content);
  const lines2 = text.split("\n").map((l) => l.trim() === "" ? GAP : l);
  lines2[0] = lines2[0].replace(/^[ \t]+/, (m) => NBSP.repeat(m.length));
  lines2[lines2.length - 1] += ` ^${id}`;
  return lines2;
}
function renderLines(b, opt, from = 0) {
  const out = [];
  const date = dayKey(b.year, b.month, b.day);
  b.msgs.forEach((msg, i) => {
    if (i < from) return;
    if (opt.speakers.size > 0 && !opt.speakers.has(msg.sender)) return;
    if (out.length) out.push("");
    out.push(...renderMessage(msg, opt, makeBlockId(date, i + 1)));
  });
  return out;
}
function spliceBlocks(lines2, at, add) {
  if (!add.length) return;
  const lead = at > 0 && lines2[at - 1].trim() !== "" ? [""] : [];
  const trail = at < lines2.length && lines2[at].trim() !== "" ? [""] : [];
  lines2.splice(at, 0, ...lead, ...add, ...trail);
}
function buildDayFile(b, opt) {
  const lines2 = renderLines(b, opt);
  if (lines2.length === 0) return null;
  return setProps(lines2.join("\n") + "\n", { [P_COUNT]: b.msgs.length });
}
function mergeDayFile(cur, b, opt) {
  const base = migrate(cur);
  const moved = base === cur ? null : base;
  const props = readProps(base);
  const have = asNumber(props[P_COUNT]);
  if (have === null || b.msgs.length <= have) return { text: moved, extended: false };
  const { fm, body } = splitFrontmatter(base);
  const lines2 = body.replace(/\s+$/, "").split("\n");
  if (lines2.length === 1 && lines2[0] === "") lines2.pop();
  spliceBlocks(lines2, backOverBlank(lines2, tailStart(lines2, props)), renderLines(b, opt, have));
  return { text: setProps(fm + lines2.join("\n") + "\n", { [P_COUNT]: b.msgs.length }), extended: true };
}
function scan(lines2, end, counts) {
  const out = [];
  for (let i = 0; i < end; i++) {
    const d = DAY_LABEL_RE.exec(lines2[i]);
    if (d) {
      const key = dayKey(2e3 + +d[1], +d[2], +d[3]);
      out.push({ kind: "day", key, line: i, count: counts.get(key) ?? null });
      continue;
    }
    const m = MONTH_LABEL_RE.exec(lines2[i]);
    if (m) out.push({ kind: "month", key: monthKey(2e3 + +m[1], +m[2]), line: i, count: null });
  }
  return out;
}
function backOverBlank(lines2, pos) {
  while (pos > 0 && lines2[pos - 1].trim() === "") pos--;
  return pos;
}
function dayBlockLines(b, opt) {
  const lines2 = renderLines(b, opt);
  if (lines2.length === 0) return null;
  return [dayLabel(b.year, b.month, b.day), "", ...lines2];
}
function buildPeriodFile(blocks, opt, unit) {
  return mergePeriodFile(null, blocks, opt, unit).text;
}
function mergePeriodFile(cur, blocks, opt, unit) {
  const base = cur === null ? "" : migrate(cur);
  const { fm, body } = splitFrontmatter(base);
  const props = readProps(base);
  const counts = /* @__PURE__ */ new Map();
  for (const e of asList(props[P_DAYS]) ?? []) {
    const [k, n] = e.split("=");
    if (k && n !== void 0 && /^\d+$/.test(n)) counts.set(k, +n);
  }
  const lines2 = body.replace(/\s+$/, "").split("\n");
  if (lines2.length === 1 && lines2[0] === "") lines2.pop();
  let added = 0;
  let extended = 0;
  let skipped = 0;
  for (const b of blocks) {
    const end = tailStart(lines2, props);
    const entries = scan(lines2, end, counts);
    const nextLabelAfter = (line) => {
      const e = entries.find((x) => x.line > line);
      return e ? e.line : end;
    };
    const existing = entries.find((e) => e.kind === "day" && e.key === b.key);
    if (existing) {
      if (existing.count === null || b.msgs.length <= existing.count) {
        skipped++;
        continue;
      }
      spliceBlocks(lines2, backOverBlank(lines2, nextLabelAfter(existing.line)), renderLines(b, opt, existing.count));
      counts.set(b.key, b.msgs.length);
      extended++;
      continue;
    }
    const chunk = dayBlockLines(b, opt);
    if (!chunk) continue;
    counts.set(b.key, b.msgs.length);
    const mk = monthKey(b.year, b.month);
    if (unit === "year") {
      const monthEntry = entries.find((e) => e.kind === "month" && e.key === mk);
      if (!monthEntry) {
        const later = entries.find((e) => e.kind === "month" && e.key > mk);
        const block = [monthLabel(b.year, b.month), ...chunk];
        if (later) lines2.splice(later.line, 0, ...block, "");
        else insertAtEnd(lines2, end, block);
        added++;
        continue;
      }
      const nextMonth = entries.find((e) => e.kind === "month" && e.line > monthEntry.line);
      const monthEnd = nextMonth ? nextMonth.line : end;
      const laterDay2 = entries.find(
        (e) => e.kind === "day" && e.line > monthEntry.line && e.line < monthEnd && e.key > b.key
      );
      if (laterDay2) lines2.splice(laterDay2.line, 0, ...chunk, "");
      else insertAtEnd(lines2, monthEnd, chunk);
      added++;
      continue;
    }
    const laterDay = entries.find((e) => e.kind === "day" && e.key > b.key);
    if (laterDay) lines2.splice(laterDay.line, 0, ...chunk, "");
    else insertAtEnd(lines2, end, chunk);
    added++;
  }
  const bodyText = lines2.join("\n").replace(/\s+$/, "") + "\n";
  if (bodyText.trim() === "") return { text: null, added, extended, skipped };
  const days = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
  const text = setProps(fm + bodyText, { [P_DAYS]: days.length ? days : void 0 });
  return { text: text === cur ? null : text, added, extended, skipped };
}
function toBlocks(text, fileDate, known = /* @__PURE__ */ new Set(), names = /* @__PURE__ */ new Set()) {
  const base = migrate(text);
  if (!isKakaoFile(base)) return text;
  const { fm, body } = splitFrontmatter(base);
  const props = readProps(base);
  const lines2 = body.replace(/\s+$/, "").split("\n").map((l) => l.replace(/\r$/, ""));
  const end = tailStart(lines2, props);
  const head = lines2.slice(0, end);
  const tail = lines2.slice(end);
  const chat = parseChat(head, known, names);
  const used = new Set(chat.map((c) => c.id).filter((x) => !!x));
  const out = [];
  const sep = () => {
    if (out.length && out[out.length - 1] !== "") out.push("");
  };
  let date = fileDate;
  let n = 0;
  let last = null;
  let reply = null;
  for (let i = 0; i < chat.length; i++) {
    const c = chat[i];
    if (c.kind === "reply") {
      reply = head[i];
      continue;
    }
    if (c.kind === "day") {
      if (last !== "month") sep();
      out.push(head[i]);
      date = c.date;
      n = 0;
      last = "day";
      continue;
    }
    if (c.kind === "month") {
      sep();
      out.push(head[i]);
      last = "month";
      continue;
    }
    if (c.kind === "start") {
      const msg = reply !== null ? [reply, head[i]] : [head[i]];
      reply = null;
      let hasId = c.id !== null;
      let j = i + 1;
      while (j < chat.length) {
        const k = chat[j].kind;
        if (k === "cont") {
          const sp = splitBlockId(head[j]);
          msg.push(isGapLine(sp.text) ? GAP + (sp.id ? ` ^${sp.id}` : "") : head[j]);
          hasId || (hasId = chat[j].id !== null);
          j++;
          continue;
        }
        if (k === "blank") {
          let t = j;
          while (t < chat.length && chat[t].kind === "blank") t++;
          if (t < chat.length && chat[t].kind === "cont") {
            while (j < t) msg.push(GAP), j++;
            continue;
          }
        }
        break;
      }
      n++;
      if (hasId) {
        for (let x = i; x < j; x++) {
          const num = chat[x].id ? blockIdNumber(chat[x].id) : null;
          if (num !== null) n = Math.max(n, num);
        }
      } else {
        let id = makeBlockId(date, n);
        while (used.has(id)) id = makeBlockId(date, ++n);
        used.add(id);
        msg[msg.length - 1] += ` ^${id}`;
      }
      sep();
      out.push(...msg);
      last = "msg";
      i = j - 1;
      continue;
    }
    if (c.kind === "blank") {
      sep();
      continue;
    }
    if (last === "msg") sep();
    out.push(head[i]);
    last = "other";
  }
  while (out.length && out[out.length - 1].trim() === "") out.pop();
  if (tail.length) out.push(...out.length ? [""] : [], ...tail);
  const next = out.join("\n");
  if (next === lines2.join("\n")) return base;
  return fm + next + "\n";
}
function insertAtEnd(lines2, pos, chunk) {
  const at = backOverBlank(lines2, pos);
  const lead = at > 0 ? [""] : [];
  const trail = at < lines2.length && lines2[at].trim() !== "" ? [""] : [];
  lines2.splice(at, 0, ...lead, ...chunk, ...trail);
}

// src/follow.ts
function blockIdOf(subpath) {
  if (typeof subpath !== "string") return null;
  const m = /^#\^([A-Za-z0-9-]+)$/.exec(subpath.trim());
  return m ? m[1] : null;
}
function watchBlockLinks(proto, onBlock) {
  const orig = proto.setEphemeralState;
  if (typeof orig !== "function") return () => {
  };
  const wrapped = function(s) {
    const out = orig.call(this, s);
    const id = blockIdOf(s?.subpath);
    if (id) {
      try {
        onBlock(this, id);
      } catch (e) {
        console.error("Chimaera:", e);
      }
    }
    return out;
  };
  proto.setEphemeralState = wrapped;
  return () => {
    if (proto.setEphemeralState === wrapped) proto.setEphemeralState = orig;
  };
}
var STOP_EVENTS = ["wheel", "touchstart", "keydown", "mousedown"];
function settleScroll(root, find, opt = {}) {
  const wait = opt.wait ?? ((fn, ms) => window.setTimeout(fn, ms));
  let left = opt.tries ?? 25;
  let still = 0;
  let last = null;
  let stopped = false;
  const stop = () => stopped = true;
  for (const e of STOP_EVENTS) root.addEventListener(e, stop, { passive: true });
  const finish = (el) => {
    for (const e of STOP_EVENTS) root.removeEventListener(e, stop);
    if (el && !stopped) opt.done?.(el);
  };
  const step = () => {
    if (stopped) return finish(null);
    const el = find();
    if (!el) {
      if (left % 4 === 0) opt.nudge?.();
    } else {
      el.scrollIntoView({ block: "center" });
      const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top;
      still = last !== null && Math.abs(top - last) <= 2 ? still + 1 : 0;
      last = top;
      if (still >= 2) return finish(el);
    }
    if (--left <= 0) return finish(el);
    wait(step, 100);
  };
  step();
}

// src/rooms.ts
var ROOM_NOTE = "\uD0A4\uBA54\uB77C \uCC44\uD305\uBC29";
var appLabel = (conf) => conf.app === "band" ? "\uBC34\uB4DC" : "\uCE74\uD1A1";
var FOLLOW_KEYS = ["unit", "dateFolders", "showNames", "nameMap"];
var isFollowKey = (v) => FOLLOW_KEYS.includes(v);
function resolveRoom(conf, def) {
  const out = { ...conf, follow: [...conf.follow] };
  for (const k of conf.follow) out[k] = def[k];
  return out;
}
var ROOM_BODY = [
  "\uC774 \uB178\uD2B8\uB294 \uD0A4\uBA54\uB77C \uD50C\uB7EC\uADF8\uC778\uC774 \uC774 \uD3F4\uB354\uC758 \uCC44\uD305\uBC29\uC744 \uAE30\uC5B5\uD558\uB824\uACE0 \uB9CC\uB4E0 \uB178\uD2B8\uC785\uB2C8\uB2E4.",
  "",
  "- \uBC29 \uC774\uB984\uACFC \uC800\uC7A5 \uC124\uC815\uC774 \uC774 \uB178\uD2B8\uC758 \uC18D\uC131\uC5D0 \uB4E4\uC5B4 \uC788\uC2B5\uB2C8\uB2E4. \uB355\uBD84\uC5D0 \uB2E4\uB978 \uAE30\uAE30\uC5D0\uC11C\uB3C4 \uAC19\uC740 \uCC44\uD305\uBC29\uC73C\uB85C \uC774\uC5B4\uC11C \uC800\uC7A5\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
  "- \uD30C\uC77C \uD0D0\uC0C9\uAE30\uC5D0\uC11C\uB294 \uD0A4\uBA54\uB77C\uAC00 \uAC00\uB824 \uB461\uB2C8\uB2E4. \uAC80\uC0C9\uC774\uB098 \uBE60\uB978 \uC804\uD658\uAE30\uC5D0 \uBCF4\uC774\uBA74 \uADF8\uB0E5 \uB450\uC154\uB3C4 \uB429\uB2C8\uB2E4.",
  "- \uC124\uC815\uC740 \uC124\uC815 > \uD0A4\uBA54\uB77C > \uCC44\uD305 > \uCC44\uD305\uBC29\uC5D0\uC11C \uACE0\uCE69\uB2C8\uB2E4.",
  "- \uC774 \uB178\uD2B8\uB97C \uC9C0\uC6B0\uBA74 \uD0A4\uBA54\uB77C\uAC00 \uC774 \uCC44\uD305\uBC29\uC744 \uC78A\uC2B5\uB2C8\uB2E4. \uC800\uC7A5\uB41C \uCC44\uD305 \uB178\uD2B8\uB294 \uC9C0\uC6CC\uC9C0\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
  "- \uC774 \uB178\uD2B8\uC758 \uC774\uB984\uC744 \uBC14\uAFB8\uAC70\uB098 \uC774 \uB178\uD2B8\uB9CC \uB2E4\uB978 \uD3F4\uB354\uB85C \uC62E\uAE30\uC9C0 \uB9C8\uC2ED\uC2DC\uC624. \uD3F4\uB354\uC9F8 \uC62E\uAE30\uB294 \uAC83\uC740 \uAD1C\uCC2E\uC2B5\uB2C8\uB2E4.",
  ""
].join("\n");
var isUnit = (v) => v === "day" || v === "month" || v === "year";
function readRoom(text, fallback) {
  const v = readProps(text)[P_ROOM];
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v;
  const str = (x, d) => typeof x === "string" ? x : d;
  const bool = (x, d) => typeof x === "boolean" ? x : d;
  return {
    names: Array.isArray(o.names) ? o.names.map((x) => String(x).trim()).filter((x) => x) : [],
    unit: isUnit(o.unit) ? o.unit : fallback.unit,
    dateFolders: bool(o.dateFolders, fallback.dateFolders),
    showNames: bool(o.showNames, fallback.showNames),
    nameMap: str(o.nameMap, fallback.nameMap),
    speakers: str(o.speakers, fallback.speakers),
    // 3.0까지 만든 채팅방은 follow가 없음 → 따로 정한 값 그대로 (예전과 같게)
    follow: Array.isArray(o.follow) ? [...new Set(o.follow.filter(isFollowKey))] : [],
    ...o.app === "kakao" || o.app === "band" ? { app: o.app } : {},
    ...typeof o.theme === "string" && o.theme ? { theme: o.theme } : {}
  };
}
function roomText(conf, cur = null) {
  return setProps(cur ?? ROOM_BODY, { [P_ROOM]: conf });
}
function roomNameOf(head) {
  const first = head.replace(/^﻿/, "").split(/\r?\n/).find((l) => l.trim() !== "")?.trim();
  if (!first) return null;
  const pats = [/^(.+?) 님과 카카오톡 대화$/, /^KakaoTalk Chats with (.+)$/i, /^KakaoTalk Chats (.+)$/i, /^(.+?) with KakaoTalk Chats$/i];
  for (const re of pats) {
    const m = re.exec(first);
    if (m && m[1].trim()) return m[1].trim();
  }
  return null;
}
function bandRoomName(fileName) {
  const m = /^BAND_Chat_(.+?)(?: \(\d+\))?\.txt$/i.exec(fileName.trim());
  return m && m[1].trim() ? m[1].trim() : null;
}
var YEAR = /^\d{4}$/;
var MONTH = /^(\d{4})\.\d{2}$/;
var DAY = /^(\d{4})\.(\d{2})\.\d{2}$/;
function guessRoom(path, props) {
  const segs = path.split("/");
  const base = segs.pop().replace(/\.md$/, "");
  const up = (n) => segs.slice(0, Math.max(0, segs.length - n)).join("/");
  const last = segs[segs.length - 1] ?? "";
  const last2 = segs[segs.length - 2] ?? "";
  if (typeof props["chimaera-count"] === "number") {
    const d = DAY.exec(base);
    if (d && last === `${d[1]}.${d[2]}` && last2 === d[1]) return { folder: up(2), unit: "day", dateFolders: true };
    return { folder: up(0), unit: "day", dateFolders: false };
  }
  if (!Array.isArray(props["chimaera-days"])) return null;
  const m = MONTH.exec(base);
  if (m) return last === m[1] ? { folder: up(1), unit: "month", dateFolders: true } : { folder: up(0), unit: "month", dateFolders: false };
  if (YEAR.test(base)) return { folder: up(0), unit: "year", dateFolders: true };
  return { folder: up(0), unit: "month", dateFolders: false };
}
function mergeGuesses(guesses) {
  const by = /* @__PURE__ */ new Map();
  for (const g of guesses) by.set(g.folder, [...by.get(g.folder) ?? [], g]);
  const most = (xs) => {
    const n = /* @__PURE__ */ new Map();
    for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1])[0][0];
  };
  return [...by].map(([folder, gs]) => ({ folder, unit: most(gs.map((g) => g.unit)), dateFolders: most(gs.map((g) => g.dateFolders)) }));
}
function savedDays(basename, fm, titleDate2) {
  if (!fm) return [];
  if (typeof fm["chimaera-count"] === "number") {
    const d = titleDate2(basename);
    return d ? [d] : [];
  }
  const days = fm["chimaera-days"];
  if (!Array.isArray(days)) return [];
  return days.map((e) => String(e).split("=")[0]).filter((k) => /^\d{4}\.\d{2}\.\d{2}$/.test(k));
}

// src/search.ts
var norm = (s) => s.toLowerCase().replace(/[\s\u200C]+/g, "");
function pushHistory(list, query, max) {
  const q = query.trim().replace(/\s+/g, " ");
  if (!q || max <= 0) return list.slice(0, Math.max(0, max));
  return [q, ...list.filter((x) => x !== q)].slice(0, max);
}
function tokens(q) {
  return [...new Set(q.trim().split(/\s+/).map(norm).filter((t) => t))];
}
function tokenRegex(toks) {
  if (!toks.length) return null;
  const esc = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = [...toks].sort((a, b) => b.length - a.length).map((t) => [...t].map(esc).join("\\s*"));
  return new RegExp(parts.join("|"), "gi");
}
var ChatIndex = class {
  /** names: 설정의 '이름' 목록 (비면 키메라가 판단) */
  constructor(app, names = () => /* @__PURE__ */ new Set(), me = () => "") {
    this.app = app;
    this.names = names;
    this.me = me;
    this.files = /* @__PURE__ */ new Map();
    this.knownSet = /* @__PURE__ */ new Set();
    this.knownList = [];
    this.knownVer = 0;
    this.knownDirty = true;
    this.loading = null;
    this.namesSig = "";
    this.candList = [];
  }
  /** 그 말의 화자. 이름 없이 쓴 답장(화자 "")은 내 이름으로 (내 이름이 없으면 화자 없음) */
  who(u) {
    return u.speaker === "" ? this.me().trim() || null : u.speaker;
  }
  /** 카톡 노트에서 줄 맨 앞 "…: "로 나온 말 전부와 나온 횟수 (많이 나온 순). 설정의 이름 고르기용 */
  get candidates() {
    return this.candList;
  }
  /** 키메라 카톡 노트인지 (읽어 둔 것 기준, 옛 주석 표시 포함). 아직 안 읽었으면 null */
  isKakao(path) {
    return this.files.get(path)?.kakao ?? null;
  }
  forget(path) {
    const c = this.files.get(path);
    this.files.delete(path);
    if (!c || c.kakao) this.knownDirty = true;
  }
  /** 화자로 볼 이름들 */
  get known() {
    return this.knownSet;
  }
  /** 화자 목록 (많이 나온 순) */
  get speakers() {
    return this.knownList;
  }
  /** 바뀐 파일 다시 읽기 */
  load() {
    if (!this.loading) this.loading = this.doLoad().finally(() => this.loading = null);
    return this.loading;
  }
  async doLoad() {
    const live = /* @__PURE__ */ new Set();
    let n = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      live.add(f.path);
      const c = this.files.get(f.path);
      const mtime = f.stat?.mtime ?? 0;
      if (c && c.mtime === mtime) continue;
      const text = await this.app.vault.cachedRead(f);
      const kakao = isKakaoFile(text);
      if (kakao || c?.kakao) this.knownDirty = true;
      this.files.set(f.path, { mtime, text, kakao, norm: norm(visible(text)) });
      if (++n % 200 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    for (const p of [...this.files.keys()]) if (!live.has(p)) this.forget(p);
    const names = this.names();
    const sig = [...names].join("|");
    if (sig !== this.namesSig) {
      this.namesSig = sig;
      this.knownDirty = true;
    }
    if (this.knownDirty) {
      const total = /* @__PURE__ */ new Map();
      for (const c of this.files.values()) {
        if (!c.kakao) continue;
        for (const [k, v] of countNames(splitFrontmatter(c.text).body.split("\n"))) total.set(k, (total.get(k) ?? 0) + v);
      }
      this.candList = [...total].sort((a, b) => b[1] - a[1]);
      this.knownList = names.size ? [...names].sort((a, b) => (total.get(b) ?? 0) - (total.get(a) ?? 0)) : this.candList.filter(([, v]) => v >= 2).map(([k]) => k);
      this.knownSet = new Set(this.knownList);
      this.knownVer++;
      this.knownDirty = false;
    }
  }
  unitsOf(f, c) {
    if (c.units && c.unitsKnown === this.knownVer) return c.units;
    c.units = buildUnits(f, c.text, c.kakao, this.knownSet, this.names());
    c.unitsKnown = this.knownVer;
    return c.units;
  }
  async search(q) {
    await this.load();
    const toks = tokens(q.text);
    if (!toks.length && !q.from && !q.to) return [];
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!q.inScope(f) || f.basename === ROOM_NOTE) continue;
      const c = this.files.get(f.path);
      if (!c || !c.kakao && !q.others) continue;
      if (!toks.every((t) => c.norm.includes(t))) continue;
      for (const u of this.unitsOf(f, c)) {
        const speaker = this.who(u);
        if (q.speaker !== "" && speaker !== q.speaker) continue;
        if (q.from && u.date < q.from) continue;
        if (q.to && u.date > q.to) continue;
        if (!toks.every((t) => u.norm.includes(t))) continue;
        const at = toks.length ? u.lines.find((l) => toks.some((t) => norm(l.text).includes(t)))?.line ?? u.start : u.start;
        out.push({ ...u, speaker, path: f.path, basename: f.basename, line: at });
      }
    }
    return out.sort((a, b) => a.date !== b.date ? a.date < b.date ? 1 : -1 : b.ts - a.ts || (a.path === b.path ? b.line - a.line : a.path < b.path ? 1 : -1));
  }
  /**
   * 날짜로 검색 (3.1.0): 그날 대화가 있는 카톡 노트마다 그날 첫 메시지 하나.
   * 그날 대화가 하나도 없으면 가장 가까운 다음 날, 그것도 없으면 가장 가까운 앞 날. date는 실제로 찾은 날
   */
  async dayStarts(date, inScope) {
    await this.load();
    const firsts = /* @__PURE__ */ new Map();
    let after = "";
    let before = "";
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!inScope(f) || f.basename === ROOM_NOTE) continue;
      const c = this.files.get(f.path);
      if (!c || !c.kakao) continue;
      for (const u of this.unitsOf(f, c)) {
        if (u.date > date && (!after || u.date < after)) after = u.date;
        if (u.date < date && u.date > before) before = u.date;
        const k = `${u.date}
${f.path}`;
        const cur = firsts.get(k);
        if (!cur || u.start < cur.start) firsts.set(k, { ...u, speaker: this.who(u), path: f.path, basename: f.basename, line: u.start });
      }
    }
    const pick = (d) => [...firsts.values()].filter((h) => h.date === d).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
    const exact = pick(date);
    if (exact.length) return { date, hits: exact };
    const near = after || before;
    return { date: near, hits: near ? pick(near) : [] };
  }
};
function buildUnits(f, text, kakao, known, names = /* @__PURE__ */ new Set()) {
  const { fm, body } = splitFrontmatter(text);
  const offset = fm ? fm.split("\n").length - 1 : 0;
  const lines2 = body.split("\n");
  const ctime = f.stat?.ctime ?? 0;
  const fileDate = titleDate(f.basename) ?? stampDate(ctime);
  const out = [];
  const unit = (start, ls, speaker, date, ts) => {
    const t = ls.map((l) => l.text).join("\n");
    return { start, lines: ls, speaker, text: t, norm: norm(t), date, ts };
  };
  if (!kakao) {
    lines2.forEach((l, i) => {
      const t = l.replace(/\r$/, "");
      if (t.trim()) out.push(unit(offset + i, [{ line: offset + i, text: t }], null, fileDate, ctime));
    });
    return out;
  }
  let cur = null;
  const flush = () => {
    if (cur) out.push(unit(cur.start, cur.ls, cur.speaker, cur.date, 0));
    cur = null;
  };
  parseChat(lines2, known, names).forEach((c, i) => {
    const line = offset + i;
    if (c.kind === "start") {
      flush();
      cur = { start: line, ls: [{ line, text: c.text }], speaker: c.speaker, date: c.date ?? fileDate };
    } else if (c.kind === "cont" && cur) {
      cur.ls.push({ line, text: c.text });
    } else if (c.kind === "blank") {
    } else {
      flush();
      if (c.kind === "plain" || c.kind === "cont") out.push(unit(line, [{ line, text: c.text }], null, c.date ?? fileDate, 0));
    }
  });
  flush();
  return out;
}

// src/replies.ts
function replyMessages(path, basename, text, known, names) {
  const { fm, body } = splitFrontmatter(text);
  const offset = fm ? fm.split("\n").length - 1 : 0;
  const chat = parseChat(body.split("\n"), known, names);
  const fileDate = titleDate(basename) ?? "";
  const out = [];
  chat.forEach((c, i) => {
    if (c.kind !== "start") return;
    const id = messageBlockId(chat, i);
    if (!id) return;
    const parts = [c.text];
    for (let j = i + 1; j < chat.length && (chat[j].kind === "cont" || chat[j].kind === "blank"); j++) if (chat[j].kind === "cont") parts.push(chat[j].text);
    out.push({ path, id, line: offset + i, speaker: c.speaker, date: c.date ?? fileDate, text: parts.join(" ").replace(/\s+/g, " ").trim() });
  });
  return out;
}
var cmp = (a, b) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path) || a.line - b.line;
function orderReplies(msgs, at) {
  const all = [...msgs].sort(cmp);
  if (!at) return all.reverse();
  const here = all.filter((m) => m.path === at.path);
  if (!here.length) return all.reverse();
  const above = here.filter((m) => m.line < at.line);
  const date = (above.length ? above[above.length - 1] : here[0]).date;
  const key = { path: at.path, id: "", line: at.line, speaker: null, date, text: "" };
  const self = (m) => m.path === at.path && m.line === at.line;
  const before = all.filter((m) => !self(m) && cmp(m, key) < 0).reverse();
  const after = all.filter((m) => !self(m) && cmp(m, key) > 0);
  return [...before, ...after];
}
var shortDate = (d) => /^\d{4}\.\d{2}\.\d{2}$/.test(d) ? d.slice(2) : d;
function filterInOrder(items, query, hay, shown) {
  const toks = tokens(query);
  if (!toks.length) return items.map((item) => ({ item, match: { score: 0, matches: [] } }));
  const re = tokenRegex(toks);
  return items.flatMap((item) => {
    const n = norm(hay(item));
    if (!toks.every((t) => n.includes(t))) return [];
    const matches = [...shown(item).matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
    return [{ item, match: { score: 0, matches } }];
  });
}

// src/links.ts
var linkTo = (l, r) => l === r.a || r.b ? `[[${l}]]` : `[[${l}|${r.a}]]`;
var linkString = (r) => linkTo(r.l, r);
var linkForms = (r) => [linkString(r), ...[...r.p ?? []].reverse().map((l) => linkTo(l, r))];
function open(text) {
  const base = migrate(text);
  const props = readProps(base);
  const { fm, body } = splitFrontmatter(base);
  const records = [];
  for (const r of asList(props[P_INLINE]) ?? []) {
    try {
      records.push(JSON.parse(r));
    } catch {
    }
  }
  let clean = body;
  const items = asList(props[P_LINKS]);
  if (items) {
    const lines2 = body.split("\n");
    const i = findLinksLine(lines2, items);
    if (i !== -1) {
      lines2.splice(i, 1);
      clean = lines2.join("\n").replace(/\s+$/, "") + "\n";
    }
  }
  return { fm, clean, records };
}
function close(fm, body, links, records) {
  return setProps(fm + body, {
    [P_LINKS]: links.length ? links : void 0,
    [P_INLINE]: records.length ? records.map((r) => JSON.stringify(r)) : void 0
  });
}
var overlaps = (ranges, s, e) => ranges.some(([a, b]) => s < b && e > a);
function codeRanges(text) {
  const out = [];
  for (const m of text.matchAll(/(?<!\\)```[\s\S]*?(?<!\\)```|(?<!\\)`[^`\n]*(?<!\\)`/g)) out.push([m.index, m.index + m[0].length]);
  return out;
}
function linkRanges(text) {
  const out = [];
  for (const m of text.matchAll(/\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)/g)) out.push([m.index, m.index + m[0].length]);
  return out;
}
function claimAll(text, chars, blocked) {
  const pairs = [];
  for (const c of chars) for (const t of c.terms) if (t) pairs.push({ term: t, char: c });
  pairs.sort((a, b) => b.term.length - a.term.length);
  const taken = [...blocked];
  const claims = [];
  for (const { term, char } of pairs) {
    let from = 0;
    while (true) {
      const pos = text.indexOf(term, from);
      if (pos === -1) break;
      const end = pos + term.length;
      if (!overlaps(taken, pos, end)) {
        taken.push([pos, end]);
        claims.push({ start: pos, end, term, char });
      }
      from = pos + 1;
    }
  }
  return claims.sort((a, b) => a.start - b.start);
}
function applyBottom(text, chars) {
  const { fm, clean: stripped, records } = open(text);
  const clean = records.length ? removeRecords(stripped, records).text : stripped;
  const claims = claimAll(clean, chars, codeRanges(clean));
  const mentioned = [...new Map(claims.map((c) => [c.char.path, c.char])).values()].sort(
    (a, b) => a.name.localeCompare(b.name, "ko")
  );
  let next;
  if (mentioned.length === 0) {
    next = close(fm, clean, [], []);
  } else {
    const links = mentioned.map((c) => c.linkText === c.name ? c.name : `${c.linkText}|${c.name}`);
    next = close(fm, clean.replace(/\s+$/, "") + "\n\n" + linksLine(links) + "\n", links, []);
  }
  return next === text ? null : next;
}
function applyInline(text, chars, resolve) {
  const { fm, clean, records: old } = open(text);
  const linked = /* @__PURE__ */ new Set();
  for (const m of clean.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) {
    const dest = resolve(m[1].trim());
    if (dest) linked.add(dest);
  }
  const blocked = [...codeRanges(clean), ...linkRanges(clean)];
  const claims = claimAll(clean, chars, blocked);
  const firstOf = /* @__PURE__ */ new Map();
  for (const c of claims) {
    if (linked.has(c.char.path)) continue;
    if (!firstOf.has(c.char.path)) firstOf.set(c.char.path, c);
  }
  const picks = [...firstOf.values()].sort((a, b) => b.start - a.start);
  let out = clean;
  const added = [];
  for (const c of picks) {
    const rec = { l: c.char.linkText, a: c.term };
    out = out.slice(0, c.start) + linkString(rec) + out.slice(c.end);
    added.push(rec);
  }
  const next = close(fm, out, [], [...old, ...added.reverse()]);
  return next === text ? null : next;
}
function removeRecords(text, records) {
  let out = text;
  let left = 0;
  for (const r of records) {
    const link = linkForms(r).find((f) => out.includes(f));
    if (link === void 0) {
      left++;
      continue;
    }
    const pos = out.indexOf(link);
    out = out.slice(0, pos) + r.a + out.slice(pos + link.length);
  }
  return { text: out, left };
}
function removeAll(text, extra = []) {
  const { fm, clean, records } = open(text);
  const r = removeRecords(clean, [...records, ...extra]);
  const next = close(fm, r.text, [], []);
  return { text: next === text ? null : next, left: r.left };
}
function renameInRecords(text, oldLinks, newLink) {
  const base = migrate(text);
  const props = readProps(base);
  let changed = false;
  const records = (asList(props[P_INLINE]) ?? []).map((raw) => {
    try {
      const r = JSON.parse(raw);
      if (oldLinks.includes(r.l) && r.l !== newLink) {
        if (r.l === r.a) r.b = 1;
        r.p = [...r.p ?? [], r.l];
        r.l = newLink;
        changed = true;
      }
      return JSON.stringify(r);
    } catch {
      return raw;
    }
  });
  const links = (asList(props[P_LINKS]) ?? []).map((item) => {
    const bar = item.indexOf("|");
    const target2 = bar === -1 ? item : item.slice(0, bar);
    if (!oldLinks.includes(target2) || target2 === newLink) return item;
    changed = true;
    return bar === -1 ? newLink : newLink + item.slice(bar);
  });
  if (!changed) return null;
  return setProps(base, {
    [P_LINKS]: links.length ? links : void 0,
    [P_INLINE]: records.length ? records : void 0
  });
}
var hasOurMarks = (text) => hasOldMarks(text) || text.includes(P_LINKS + ":") || text.includes(P_INLINE + ":");

// src/resplit.ts
var pad4 = (n) => String(n).padStart(2, "0");
function noteKind(basename, props) {
  if (asNumber(props[P_COUNT]) !== null) return "day";
  if (asList(props[P_DAYS]) !== null) return /^\d{4}$/.test(basename) ? "year" : "month";
  return null;
}
function unitKey(unit, day) {
  return unit === "day" ? day : unit === "month" ? day.slice(0, 7) : day.slice(0, 4);
}
function layoutPath(base, unit, dateFolders, key) {
  const y = key.slice(0, 4);
  let folder = base;
  if (unit === "day" && dateFolders) folder = [base, y, key.slice(0, 7)].filter((x) => x).join("/");
  else if (unit === "month" && dateFolders) folder = [base, y].filter((x) => x).join("/");
  return folder ? `${folder}/${key}.md` : `${key}.md`;
}
var trimBlank = (lines2) => {
  let a = 0;
  let b = lines2.length;
  while (a < b && lines2[a].trim() === "") a++;
  while (b > a && lines2[b - 1].trim() === "") b--;
  return lines2.slice(a, b);
};
var isOurProp = (key) => key.startsWith("chimaera-");
function propBlocks(fm) {
  if (!fm) return [];
  const inner = fm.replace(/\r?\n$/, "").split(/\r?\n/).slice(1, -1);
  const out = [];
  for (const l of inner) {
    const m = /^([^\s:#-][^:]*):/.exec(l);
    if (m || !out.length) out.push({ key: m ? m[1].trim() : "", lines: [l] });
    else out[out.length - 1].lines.push(l);
  }
  return out;
}
function splitNote(text, basename) {
  const base = migrate(text);
  const props = readProps(base);
  const kind = noteKind(basename, props);
  if (!kind) return null;
  const { fm, body } = splitFrontmatter(base);
  const lines2 = body.replace(/\s+$/, "").split("\n").map((l) => l.replace(/\r$/, ""));
  const head = lines2.slice(0, tailStart(lines2, props));
  const days = [];
  if (kind === "day") {
    const key = titleDate(basename);
    if (!key) return null;
    days.push({ key, count: asNumber(props[P_COUNT]), lines: trimBlank(head) });
  } else {
    const counts = /* @__PURE__ */ new Map();
    for (const e of asList(props[P_DAYS]) ?? []) {
      const [k, n] = e.split("=");
      if (k && n !== void 0 && /^\d+$/.test(n)) counts.set(k, +n);
    }
    const pre = [];
    let cur = null;
    for (const l of head) {
      const d = DAY_LABEL_RE.exec(l);
      if (d) {
        const key = `${2e3 + +d[1]}.${pad4(+d[2])}.${pad4(+d[3])}`;
        cur = { key, count: counts.get(key) ?? null, lines: [] };
        days.push(cur);
        continue;
      }
      if (MONTH_LABEL_RE.test(l)) continue;
      (cur ? cur.lines : pre).push(l);
    }
    if (!days.length) return null;
    days[0].lines.unshift(...trimBlank(pre), ...trimBlank(pre).length ? [""] : []);
    for (const p of days) p.lines = trimBlank(p.lines);
  }
  return {
    days,
    links: asList(props[P_LINKS]) ?? [],
    inline: asList(props[P_INLINE]) ?? [],
    props: propBlocks(fm).filter((b) => !isOurProp(b.key)).map((b) => b.lines)
  };
}
function chunks(lines2) {
  const out = [];
  let cur = [];
  for (const l of lines2) {
    if (l.trim() === "") {
      if (cur.length) out.push(cur);
      cur = [];
    } else cur.push(l);
  }
  if (cur.length) out.push(cur);
  return out;
}
var chunkId = (c) => splitBlockId(c[c.length - 1]).id;
function mergePieces(a, b) {
  const seen = new Set(chunks(a.lines).map(chunkId).filter((x) => x));
  const extra = chunks(b.lines).filter((c) => {
    const id = chunkId(c);
    return !id || !seen.has(id);
  });
  const lines2 = [...a.lines];
  for (const c of extra) lines2.push(...lines2.length ? [""] : [], ...c);
  const count = a.count === null ? b.count : b.count === null ? a.count : Math.max(a.count, b.count);
  return { key: a.key, count, lines: lines2 };
}
var countOf = (p) => p.count ?? Math.max(0, ...p.lines.map((l) => blockIdNumber(splitBlockId(l).id ?? "") ?? 0));
function buildNote(unit, days, links, inline, props) {
  const lines2 = [];
  let month = "";
  for (const p of days) {
    if (unit === "day") {
      lines2.push(...p.lines);
      continue;
    }
    if (!p.lines.length) continue;
    const y = +p.key.slice(0, 4);
    const m = +p.key.slice(5, 7);
    const d = +p.key.slice(8, 10);
    if (unit === "year" && p.key.slice(0, 7) !== month) {
      if (lines2.length) lines2.push("");
      lines2.push(monthLabel(y, m));
      month = p.key.slice(0, 7);
    } else if (lines2.length) lines2.push("");
    lines2.push(dayLabel(y, m, d), "", ...p.lines);
  }
  if (!lines2.some((l) => l.trim() !== "")) return null;
  let body = lines2.join("\n");
  const uniq = [...new Set(links)];
  if (uniq.length) body += "\n\n" + linksLine(uniq);
  body += "\n";
  const keep = [...new Set(inline)].filter((r) => {
    try {
      return body.includes(linkString(JSON.parse(r)));
    } catch {
      return false;
    }
  });
  const fm = props.length ? ["---", ...props.flat(), "---"].join("\n") + "\n" : "";
  const kept = days.filter((p) => p.lines.length);
  return setProps(fm + body, {
    [P_COUNT]: unit === "day" ? countOf(kept[0] ?? days[0]) : void 0,
    [P_DAYS]: unit === "day" ? void 0 : kept.map((p) => `${p.key}=${countOf(p)}`),
    [P_LINKS]: uniq.length ? uniq : void 0,
    [P_INLINE]: keep.length ? keep : void 0
  });
}
function mergeProps(groups) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const g of groups)
    for (const b of g) {
      const key = /^([^:]*):/.exec(b[0])?.[1].trim() ?? b[0];
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(b);
    }
  return out;
}
var WIKI = /(!?)\[\[([^\[\]|#]*)(#[^\[\]|]*)?(?:\|([^\[\]]*))?\]\]/g;
var MD = /(!?)\[((?:\\.|[^\[\]\\])*)\]\((<[^<>]*>|[^()\s<>]*)\)/g;
var CODE = /(?<!\\)```[\s\S]*?(?<!\\)```|(?<!\\)`[^`\n]*(?<!\\)`/g;
function decode(s) {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}
function relink(text, fn) {
  const code = [...text.matchAll(CODE)].map((m) => [m.index, m.index + m[0].length]);
  const inCode = (i) => code.some(([a, b]) => i >= a && i < b);
  const hits = [];
  for (const m of text.matchAll(WIKI)) {
    if (inCode(m.index)) continue;
    const rep = fn({ embed: m[1] === "!", wiki: true, path: m[2], sub: m[3] ?? "", alias: m[4] ?? null });
    if (rep !== null) hits.push({ start: m.index, end: m.index + m[0].length, rep });
  }
  for (const m of text.matchAll(MD)) {
    if (inCode(m.index) || hits.some((h) => m.index < h.end && m.index + m[0].length > h.start)) continue;
    const raw = m[3].replace(/^<|>$/g, "");
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
    const at = raw.indexOf("#");
    const path = decode(at === -1 ? raw : raw.slice(0, at));
    const sub = at === -1 ? "" : decode(raw.slice(at));
    const rep = fn({ embed: m[1] === "!", wiki: false, path, sub, alias: m[2] });
    if (rep !== null) hits.push({ start: m.index, end: m.index + m[0].length, rep });
  }
  hits.sort((a, b) => b.start - a.start);
  let out = text;
  for (const h of hits) out = out.slice(0, h.start) + h.rep + out.slice(h.end);
  return out;
}
function subDate(sub) {
  const m = /^#\^k(\d{2})(\d{2})(\d{2})-\d+$/.exec(sub.trim());
  return m ? `20${m[1]}.${m[2]}.${m[3]}` : null;
}

// src/folders.ts
function folderIn(path, selected, deep, off) {
  if (selected.includes(path)) return true;
  if (off.includes(path)) return false;
  return inheritedFrom(path, deep, off) !== void 0;
}
function inheritedFrom(path, deep, off) {
  let p = path;
  while (p.includes("/")) {
    p = p.slice(0, p.lastIndexOf("/"));
    if (deep.includes(p)) return p;
    if (off.includes(p)) return void 0;
  }
  return void 0;
}
var under = (p, folder) => p.startsWith(folder + "/");
function checkFolder(path, hasKids, cur) {
  let { selected, deep } = cur;
  const off = cur.off.filter((x) => x !== path && !under(x, path));
  if (inheritedFrom(path, deep, off) === void 0) {
    if (!selected.includes(path)) selected = [...selected, path];
    if (hasKids && !deep.includes(path)) deep = [...deep, path];
  }
  return { selected, deep, off };
}
function uncheckFolder(path, cur) {
  const out = (x) => x !== path && !under(x, path);
  const selected = cur.selected.filter(out);
  const deep = cur.deep.filter(out);
  let off = cur.off.filter(out);
  if (inheritedFrom(path, deep, off) !== void 0) off = [...off, path];
  return { selected, deep, off };
}
function setDeep(path, on, cur) {
  if (!on) return { ...cur, deep: cur.deep.filter((x) => x !== path) };
  return {
    selected: cur.selected,
    deep: cur.deep.includes(path) ? cur.deep : [...cur.deep, path],
    off: cur.off.filter((x) => !under(x, path))
  };
}
function keepFolders(cur, keep) {
  return { selected: cur.selected.filter(keep), deep: cur.deep.filter(keep), off: cur.off.filter(keep) };
}
var outside = (folder) => (p) => p !== folder && !under(p, folder);

// src/mimic.ts
var MIMIC_THEME_FOLDER = "mimic-themes";
var MIMIC_PLUGIN_ID = "mimic-style";
var MIMIC_MEMO = {
  light: { bg: "#f4f1ea", mine: "#ffd84d", other: "#ffffff" },
  dark: { bg: "#1f1f1f", mine: "#ffd84d", other: "#333335" }
};
function isMimicThemePath(p) {
  const pre = MIMIC_THEME_FOLDER + "/";
  return p.startsWith(pre) && !p.slice(pre.length).includes("/") && /\.json$/i.test(p);
}
function hexColor(v) {
  if (typeof v !== "string") return "";
  const t = v.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(t)) return t;
  const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(t);
  return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : "";
}
function pickMimicLook(skins) {
  if (!skins || typeof skins !== "object") return null;
  for (const k of ["memo", "kakao"]) {
    const v = skins[k];
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
  }
  return null;
}
function readMimicTheme(text, path) {
  let o;
  try {
    o = parseJsonc(text);
  } catch {
    return null;
  }
  if (!o || o.type !== "mimic-theme") return null;
  const look = pickMimicLook(o.skins);
  if (!look) return null;
  const name = typeof o.name === "string" && o.name.trim() ? o.name.trim() : path.replace(/^.*\//, "").replace(/\.json$/i, "");
  return { name, look };
}
function parseJsonc(text) {
  let out = "";
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < n && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (ch === "/" && text[i + 1] === "/") {
      while (i < n && text[i] !== "\n") i++;
    } else if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
    } else {
      out += ch;
      i++;
    }
  }
  let clean = "";
  for (let k = 0; k < out.length; k++) {
    const ch = out[k];
    if (ch === '"') {
      let j = k + 1;
      while (j < out.length && out[j] !== '"') j += out[j] === "\\" ? 2 : 1;
      clean += out.slice(k, j + 1);
      k = j;
    } else if (ch === ",") {
      let j = k + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] !== "}" && out[j] !== "]") clean += ch;
    } else clean += ch;
  }
  return JSON.parse(clean.replace(/^﻿/, ""));
}

// src/theme.ts
function cleanShape(v) {
  return v === "outline" || v === "folded" ? v : "fill";
}
var DEFAULT_LOOK = { theme: "", mode: "", font: "", bubble: "fill", transparent: false, css: "" };
function cleanLook(v) {
  const o = v && typeof v === "object" && !Array.isArray(v) ? v : {};
  return {
    theme: typeof o.theme === "string" ? o.theme : "",
    mode: o.mode === "system" || o.mode === "light" || o.mode === "dark" ? o.mode : "",
    font: typeof o.font === "string" ? o.font : "",
    bubble: cleanShape(o.bubble),
    transparent: o.transparent === true,
    css: typeof o.css === "string" ? o.css : ""
  };
}
var LAST_CUSTOM = "\uC9C1\uC804 \uC0AC\uC6A9\uC790 \uC124\uC815";
var SAVED_PREFIX = "saved:";
function cleanScale(v) {
  return typeof v === "number" && isFinite(v) ? Math.min(130, Math.max(70, Math.round(v / 5) * 5)) : 100;
}
function cleanSavedLooks(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const o of v) {
    if (!o || typeof o !== "object") continue;
    const name = typeof o.name === "string" ? o.name.trim() : "";
    if (!name || out.some((x) => x.name === name)) continue;
    const c = o.colors && typeof o.colors === "object" ? o.colors : {};
    out.push({
      name,
      look: { ...cleanLook(o.look), theme: "" },
      colors: { bg: hexColor(c.bg), mine: hexColor(c.mine), other: hexColor(c.other) },
      scale: cleanScale(o.scale)
    });
  }
  return out;
}
function putSavedLook(list, item) {
  const i = list.findIndex((x) => x.name === item.name);
  if (i < 0) return [...list, item];
  const out = [...list];
  out[i] = item;
  return out;
}
function renameSavedLook(list, from, to) {
  const name = to.trim();
  if (!name) return null;
  if (name === from) return list;
  if (list.some((x) => x.name === name) || !list.some((x) => x.name === from)) return null;
  return list.map((x) => x.name === from ? { ...x, name } : x);
}
function dropSavedLook(list, name) {
  return list.filter((x) => x.name !== name);
}
function sameLook(a, b) {
  const k = (x) => JSON.stringify([x.look.mode, x.look.font, x.look.bubble, x.look.transparent, x.look.css, x.colors.bg, x.colors.mine, x.colors.other, x.scale]);
  return k(a) === k(b);
}
function lookPalette(mode, dark) {
  if (!mode) return null;
  return MIMIC_MEMO[mode === "system" ? dark ? "dark" : "light" : mode];
}
function lookColors(look, picked, _dark = false) {
  return {
    bg: look.transparent || look.mode ? "" : picked.bg,
    mine: picked.mine,
    other: picked.other
  };
}
function lookFromMimic(l, withFont, oldFont) {
  const o = l && typeof l === "object" ? l : {};
  const font = typeof o.font === "string" && (o.font === "" || o.font === "@mimic" || /^(file|name):./.test(o.font)) ? o.font : "";
  const scale = typeof o.scale === "number" && isFinite(o.scale) ? Math.min(130, Math.max(70, Math.round(o.scale / 5) * 5)) : null;
  return {
    look: {
      mode: o.mode === "light" || o.mode === "dark" ? o.mode : "system",
      font: withFont ? font : oldFont,
      bubble: cleanShape(o.bubble),
      transparent: o.transparent === true,
      css: typeof o.css === "string" ? o.css : ""
    },
    colors: { bg: hexColor(o.bg), mine: hexColor(o.mine), other: hexColor(o.other) },
    scale
  };
}
var MIMIC_GOTHIC = `"Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", sans-serif`;
var FONT_FOLDER = "fonts";
var FONT_EXT = /\.(ttf|otf|woff2?)$/i;
function snippetFonts(css, file) {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [];
  for (const m of body.matchAll(/@font-face\s*\{([^{}]*)\}/gi)) {
    const fam = /font-family\s*:\s*(?:"([^"]+)"|'([^']+)'|([^;]+))/i.exec(m[1]);
    const family = (fam?.[1] ?? fam?.[2] ?? fam?.[3] ?? "").trim();
    if (!family || !/(url|local)\(/i.test(m[1]) || out.some((x) => x.family === family)) continue;
    out.push({ family, file });
  }
  return out;
}
function fileFamily(path) {
  let h = 2166136261;
  for (const ch of path) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `chimaera-f-${h.toString(36)}`;
}
var quote = (name) => `"${name.replace(/["\\\n;{}]/g, "")}"`;
function fontCss(font) {
  if (font === "@mimic") return MIMIC_GOTHIC;
  if (font.startsWith("file:") && font.length > 5) return `"${fileFamily(font.slice(5))}", var(--font-text, sans-serif)`;
  if (font.startsWith("name:") && font.slice(5).trim()) return `${quote(font.slice(5).trim())}, var(--font-text, sans-serif)`;
  return "";
}
function fontLabel(font) {
  if (!font) return "\uC635\uC2DC\uB514\uC5B8 \uAE00\uAF34";
  if (font === "@mimic") return "\uBBF8\uBBF9 \uACE0\uB515";
  return font.replace(/^(file|name):/, "").replace(/^.*\//, "");
}
var GLOBAL_LOOK = "g";
function lookKey(id) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `r${h.toString(36)}`;
}
var lookHost = (key, state = "") => `.chimaera-chat[data-chimaera-look="${key}"]${state}`;
function chatRoot(key, state = "") {
  const h = lookHost(key, state);
  return `:is(.markdown-preview-view:has(${h}:not(.is-example)), ${h}.is-example)`;
}
var CHAT_ROOT = chatRoot(GLOBAL_LOOK);
var LOOK_CLASSES = ["chimaera-outline", "chimaera-round", "chimaera-folded", "chimaera-kakao", "chimaera-is-dark", "chimaera-is-light", "chimaera-is-transparent", "chimaera-has-bg"];
function lookClasses(look, bg) {
  const on = [
    ["chimaera-outline", look.bubble === "outline"],
    ["chimaera-round", look.bubble === "fill"],
    // 미믹 메모장 CSS의 .is-round
    ["chimaera-folded", look.bubble === "folded"],
    ["chimaera-kakao", !!look.mode],
    ["chimaera-is-dark", look.mode === "dark"],
    ["chimaera-is-light", look.mode === "light"],
    ["chimaera-is-transparent", look.transparent],
    ["chimaera-has-bg", bg]
  ];
  return on.filter((x) => x[1]).map((x) => x[0]);
}
var CHIP = ":is(.chimaera-chat-day, .chimaera-chat-month)";
var STATE = [
  [/\.is-dark(?![\w-])/g, ".chimaera-is-dark"],
  [/\.is-light(?![\w-])/g, ".chimaera-is-light"],
  [/\.is-outline(?![\w-])/g, ".chimaera-outline"],
  [/\.is-transparent(?![\w-])/g, ".chimaera-is-transparent"],
  [/\.is-round(?![\w-])/g, ".chimaera-round"],
  [/\.is-folded(?![\w-])/g, ".chimaera-folded"]
];
var PART = [
  [/\.mimic-(?:kakao|memo)-row(?![\w-])/g, ".chimaera-msg"],
  [/\.mimic-(?:kakao|memo)-bubble(?![\w-])/g, ".chimaera-bubble"],
  [/\.mimic-(?:kakao|memo)-name(?![\w-])/g, ".chimaera-msg-name"],
  [/\.mimic-(?:kakao|memo)-date(?![\w-])/g, CHIP]
];
var IS_BLOCK = /(^&|\.mimic-block(?:-kakao|-memo)?(?![\w-]))/;
var IS_ROOT = /\.(?:mimic-kakao|mimic-memo|mimic|chimaera-chat)(?![\w-])/;
function splitTop(s, sep) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"' || ch === "'") {
      const j = s.indexOf(ch, i + 1);
      const end = j < 0 ? s.length - 1 : j;
      cur += s.slice(i, end + 1);
      i = end;
      continue;
    }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (ch === sep && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
function compounds(sel) {
  const out = [];
  let depth = 0;
  let comb = "";
  let cur = "";
  const push = () => {
    if (cur) out.push({ comb: out.length ? comb || " " : "", comp: cur });
    cur = "";
    comb = "";
  };
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (ch === '"' || ch === "'") {
      const j = sel.indexOf(ch, i + 1);
      const end = j < 0 ? sel.length - 1 : j;
      cur += sel.slice(i, end + 1);
      i = end;
      continue;
    }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && /[\s>+~]/.test(ch)) {
      if (cur) push();
      if (ch !== " " && ch !== "\n" && ch !== "	" && ch !== "\r") comb = ` ${ch} `;
      continue;
    }
    cur += ch;
  }
  push();
  return out;
}
function simples(s) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"' || ch === "'") {
      const j = s.indexOf(ch, i + 1);
      const end = j < 0 ? s.length - 1 : j;
      cur += s.slice(i, end + 1);
      i = end;
      continue;
    }
    if (depth === 0 && /[.:[#]/.test(ch) && cur && !(ch === ":" && cur === ":")) {
      out.push(cur);
      cur = "";
    }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
var STATE_NAME = /\.chimaera-(?:is-dark|is-light|outline|is-transparent|round|folded)(?![\w-])/;
function mapSelector(sel, key = GLOBAL_LOOK) {
  const parts = compounds(sel.trim());
  if (!parts.length) return sel;
  let head = "body";
  let state = "";
  let rest = parts;
  const bi = parts.findIndex((p) => IS_BLOCK.test(p.comp));
  if (bi >= 0) {
    let pre = parts.slice(0, bi + 1).map((p) => p.comp.replace(/^(?:body|html)(?![\w-])/, "").replace(/&/g, "").replace(/\.mimic-block(?:-kakao|-memo)?(?![\w-])/g, "")).join("");
    for (const [re, to] of STATE) pre = pre.replace(re, to);
    for (const x of simples(pre)) {
      if (STATE_NAME.test(x)) state += x;
      else head += x;
    }
    rest = parts.slice(bi + 1);
  }
  const root = chatRoot(key, state);
  const out = [];
  const ri = rest.findIndex((p) => IS_ROOT.test(p.comp));
  if (ri < 0) out.push(" " + root);
  for (let i = 0; i < rest.length; i++) {
    const p = rest[i];
    let comp = p.comp;
    if (i === ri) comp = root + comp.replace(IS_ROOT, "").replace(/\.(?:mimic-kakao|mimic-memo|mimic|chimaera-chat)(?![\w-])/g, "");
    else {
      if (/\.mimic-(?:kakao|memo)-row(?![\w-])/.test(comp)) comp = comp.replace(/\.is-first(?![\w-])/g, ":not(.is-follow)");
      const isDate = /\.mimic-(?:kakao|memo)-date(?![\w-])/.test(comp);
      for (const [re, to] of PART) comp = comp.replace(re, to);
      if (isDate && rest[i + 1]?.comp === "span") rest = [...rest.slice(0, i + 1), ...rest.slice(i + 2)];
    }
    out.push((i === 0 ? " " : p.comb) + comp);
  }
  return head + out.join("");
}
function mapNames(css) {
  let out = css;
  for (const [re, to] of PART) out = out.replace(re, to);
  return out;
}
function rules(css) {
  const out = [];
  let i = 0;
  const n = css.length;
  let start = 0;
  while (i < n) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      const j = css.indexOf(ch, i + 1);
      i = j < 0 ? n : j + 1;
      continue;
    }
    if (ch === "/" && css[i + 1] === "*") {
      const j = css.indexOf("*/", i + 2);
      i = j < 0 ? n : j + 2;
      continue;
    }
    if (ch === ";" && !css.slice(start, i).includes("{")) {
      out.push({ pre: "", body: css.slice(start, i + 1) });
      start = i + 1;
    } else if (ch === "{") {
      let depth = 1;
      let j = i + 1;
      while (j < n && depth > 0) {
        const c = css[j];
        if (c === '"' || c === "'") {
          const k = css.indexOf(c, j + 1);
          j = k < 0 ? n : k + 1;
          continue;
        }
        if (c === "/" && css[j + 1] === "*") {
          const k = css.indexOf("*/", j + 2);
          j = k < 0 ? n : k + 2;
          continue;
        }
        if (c === "{") depth++;
        else if (c === "}") depth--;
        j++;
      }
      if (depth !== 0) return null;
      out.push({ pre: css.slice(start, i).trim(), body: css.slice(i + 1, j - 1) });
      i = j;
      start = j;
      continue;
    } else if (ch === "}") return null;
    i++;
  }
  if (css.slice(start).replace(/\/\*[\s\S]*?\*\//g, "").trim()) out.push({ pre: "", body: css.slice(start) });
  return out;
}
function mimicCssToChimaera(css, key = GLOBAL_LOOK) {
  const list = rules(css);
  if (!list) return null;
  const out = [];
  for (const r of list) {
    if (!r.pre) {
      if (r.body.trim()) out.push(`body ${chatRoot(key)} { ${r.body.trim()} }`);
      continue;
    }
    if (/^@(media|supports|container|layer)\b/i.test(r.pre)) {
      const inner = mimicCssToChimaera(r.body, key);
      if (inner === null) return null;
      out.push(`${r.pre} {
${inner}
}`);
      continue;
    }
    if (r.pre.startsWith("@")) {
      out.push(`${r.pre} {${r.body}}`);
      continue;
    }
    const sel = splitTop(r.pre, ",").map((x) => x.trim()).filter(Boolean).map((x) => mapSelector(x, key)).join(",\n");
    out.push(`${sel} {${/[{}]/.test(r.body) ? mapNames(r.body) : r.body}}`);
  }
  return out.join("\n");
}
function scopeChatCss(css, key = GLOBAL_LOOK) {
  const body = css.replace(/<\/?style/gi, "");
  if (!body.trim()) return "";
  if (/@import/i.test(body)) return null;
  return mimicCssToChimaera(body, key);
}
function lookStyle(look, fontUrl, key = GLOBAL_LOOK) {
  const parts = [];
  if (look.font.startsWith("file:")) {
    const path = look.font.slice(5);
    const url = fontUrl(path);
    if (url) parts.push(`@font-face { font-family: "${fileFamily(path)}"; src: url("${url.replace(/["\\\n]/g, "")}"); }`);
  }
  const fam = fontCss(look.font);
  if (fam) parts.push(`${lookHost(key)} { font-family: ${fam}; }`);
  const extra = scopeChatCss(look.css, key);
  if (extra) parts.push(extra);
  return { css: parts.join("\n"), badCss: extra === null };
}

// src/bubbles.ts
var cache = /* @__PURE__ */ new Map();
function isKakao(ctx, text) {
  const fm = ctx.frontmatter;
  if (fm && (typeof fm[P_COUNT] === "number" || Array.isArray(fm[P_DAYS]))) return true;
  return /<!--chimaera-count:\d+-->/.test(text);
}
function parsedFor(ctx, text, opt) {
  const key = `${opt.known.size}:${[...opt.names].join("|")}:${text}`;
  const hit = cache.get(ctx.docId);
  if (hit && hit.key === key) return hit.chat;
  const lines2 = text.split("\n");
  if (lines2[0]?.replace(/\r$/, "") === "---") {
    const end = lines2.findIndex((l, i) => i > 0 && l.replace(/\r$/, "") === "---");
    if (end > 0) for (let i = 0; i <= end; i++) lines2[i] = "";
  }
  const chat = parseChat(lines2, opt.known, opt.names);
  if (cache.size > 30) cache.clear();
  cache.set(ctx.docId, { key, chat });
  return chat;
}
function prevSpeaker(chat, i) {
  for (let j = i - 1; j >= 0; j--) {
    const c = chat[j];
    if (c.kind === "start") return c.speaker;
    if (c.kind === "day" || c.kind === "month" || c.kind === "plain" || c.kind === "links") return null;
  }
  return null;
}
function msgStart(chat, i) {
  for (let j = i; j >= 0; j--) {
    const k = chat[j].kind;
    if (k === "start") return j;
    if (k !== "cont" && k !== "blank") return i;
  }
  return i;
}
function continuesAfter(chat, i) {
  for (let j = i + 1; j < chat.length; j++) {
    const k = chat[j].kind;
    if (k === "blank") continue;
    return k === "cont";
  }
  return false;
}
function splitByBr(p) {
  const groups = [[]];
  for (const n of Array.from(p.childNodes)) {
    if (n.nodeName === "BR") groups.push([]);
    else groups[groups.length - 1].push(n);
  }
  for (const g of groups) {
    const first = g[0];
    if (first && first.nodeType === Node.TEXT_NODE) first.textContent = (first.textContent ?? "").replace(/^\n/, "");
  }
  return groups;
}
function dropLeading(nodes, n) {
  const out = [];
  let left = n;
  for (const node of nodes) {
    if (left <= 0) {
      out.push(node);
      continue;
    }
    const len = (node.textContent ?? "").length;
    if (len <= left) {
      left -= len;
      continue;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      node.textContent = (node.textContent ?? "").slice(left);
      left = 0;
      out.push(node);
      continue;
    }
    const kids = dropLeading(Array.from(node.childNodes), left);
    node.replaceChildren(...kids);
    left = 0;
    out.push(node);
  }
  return out;
}
function attachMenu(el, open2) {
  let last = 0;
  const fire = (x, y) => {
    const now = Date.now();
    if (now - last < 800) return;
    last = now;
    open2(x, y);
  };
  el.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
    fire(e.clientX, e.clientY);
  });
  let timer = 0;
  let sx = 0;
  let sy = 0;
  const cancel = () => {
    if (timer) window.clearTimeout(timer);
    timer = 0;
  };
  el.addEventListener("touchstart", (e) => {
    cancel();
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    timer = window.setTimeout(() => {
      timer = 0;
      fire(sx, sy);
    }, 500);
  }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    const t = e.touches[0];
    if (t && (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10)) cancel();
  }, { passive: true });
  el.addEventListener("touchend", cancel);
  el.addEventListener("touchcancel", cancel);
}
function textOn(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return "";
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.55 ? "#1e1e1e" : "#ffffff";
}
function paintColors(el, mine, other) {
  if (mine) {
    el.style.setProperty("--chimaera-mine-bg", mine);
    el.style.setProperty("--chimaera-mine-fg", textOn(mine));
    el.style.setProperty("--mk-mine", mine);
    el.style.setProperty("--mk-mine-text", textOn(mine));
    el.style.setProperty("--mk-mine-line", mine);
  }
  if (other) {
    el.style.setProperty("--chimaera-other-bg", other);
    el.style.setProperty("--chimaera-other-fg", textOn(other));
    el.style.setProperty("--mk-other", other);
    el.style.setProperty("--mk-other-text", textOn(other));
    el.style.setProperty("--mk-line", other);
  }
}
function isMe(opt, speaker) {
  if (!speaker) return false;
  return opt.myNames ? opt.myNames.has(speaker) : !!opt.myName && speaker === opt.myName;
}
function paintLook(el, key, cls) {
  if (!key) return;
  el.setAttribute("data-chimaera-look", key);
  for (const c of LOOK_CLASSES) el.classList.toggle(c, !!cls?.includes(c));
}
function paintSpeaker(row, colors, speaker) {
  const c = speaker ? colors?.[speaker] : "";
  if (c) paintColors(row, c, c);
}
function bubbleProcessor(getOpt) {
  return (el, ctx) => {
    const opt = getOpt(ctx.sourcePath);
    if (!opt || !opt.inScope(ctx.sourcePath)) return;
    const p = el.querySelector(":scope > p");
    if (!p) return;
    const info = ctx.getSectionInfo(el);
    if (!info) return;
    if (!isKakao(ctx, info.text)) return;
    const chat = parsedFor(ctx, info.text, opt);
    const count = info.lineEnd - info.lineStart + 1;
    const section = chat.slice(info.lineStart, info.lineStart + count);
    const isMsg = (c) => c.kind === "start" || c.kind === "cont" || c.kind === "reply";
    const labelsOnly = section.every((c) => c.kind === "day" || c.kind === "month" || c.kind === "blank") && section.some((c) => c.kind !== "blank");
    if (!section.some(isMsg) && !(labelsOnly && chat.some(isMsg))) return;
    const groups = splitByBr(p);
    const plainText = groups.length !== count;
    const box = createDiv({ cls: "chimaera-chat" });
    if (labelsOnly || section.every((c) => isMsg(c) || c.kind === "blank")) box.addClass("is-block");
    paintLook(box, opt.lookKey, opt.lookCls);
    paintColors(box, opt.mineColor, opt.otherColor);
    if (opt.fontScale && opt.fontScale !== 100) box.style.fontSize = `${opt.fontScale}%`;
    let bubble = null;
    for (let k = 0; k < count; k++) {
      const i = info.lineStart + k;
      const c = chat[i];
      if (!c) continue;
      let nodes = plainText ? [document.createTextNode(c.text)] : groups[k] ?? [];
      if (c.kind === "day" || c.kind === "month") {
        bubble = null;
        box.createDiv({ cls: `chimaera-chat-${c.kind}`, text: c.text, attr: { "data-line": String(i) } });
        continue;
      }
      if (c.kind === "plain" || c.kind === "links" || c.kind === "blank") {
        bubble = null;
        const d = box.createDiv({ cls: "chimaera-chat-plain", attr: { "data-line": String(i) } });
        d.append(...nodes);
        continue;
      }
      if (c.kind === "reply") continue;
      if (c.kind === "start" && !plainText) nodes = dropLeading(nodes, c.nameLen);
      const span = createSpan({ cls: "chimaera-line", attr: { "data-line": String(i) } });
      span.append(...nodes);
      if (c.kind === "cont" && bubble) {
        bubble.append(createEl("br"), span);
        continue;
      }
      const mine = c.speaker === "" || isMe(opt, c.speaker);
      const who = c.speaker === "" ? opt.myName : c.speaker;
      const row = box.createDiv({ cls: `chimaera-msg ${mine ? "is-mine" : "is-other"}`, attr: who ? { "data-name": who } : {} });
      paintSpeaker(row, opt.speakerColors, c.speaker === "" ? opt.myName : c.speaker);
      if (!mine && c.kind === "start" && c.speaker && prevSpeaker(chat, i) !== c.speaker) row.createDiv({ cls: "chimaera-msg-name", text: c.speaker });
      else row.addClass("is-follow");
      if (c.kind === "cont") row.addClass("is-joined", "is-join-top");
      const start = msgStart(chat, i);
      const id = messageBlockId(chat, start);
      const idLine = messageBlockLine(chat, start);
      bubble = row.createDiv({ cls: "chimaera-bubble", attr: { "data-msg": String(start), ...id ? { "data-block": id } : {} } });
      const onMenu = opt.onMenu;
      if (onMenu) {
        const el2 = bubble;
        attachMenu(el2, (x, y) => onMenu(x, y, id, ctx.sourcePath, el2.innerText, start, idLine));
      }
      if (c.kind === "start" && c.reply) {
        row.addClass("is-reply");
        bubble.append(replyBox(c.reply, ctx.sourcePath, opt, mine));
      }
      bubble.append(span);
    }
    const last = box.lastElementChild;
    if (last?.hasClass("chimaera-msg") && continuesAfter(chat, info.lineEnd)) {
      last.addClass("is-joined", "is-join-bottom");
      box.addClass("is-continued");
    }
    p.replaceWith(box);
  };
}
function replyBox(link, sourcePath, opt, mine) {
  const box = createDiv({ cls: "chimaera-reply" });
  const head = box.createDiv({ cls: "chimaera-reply-name", text: "\uB2F5\uC7A5" });
  const quote2 = box.createDiv({ cls: "chimaera-reply-text" });
  if (opt.openLink) {
    const open2 = opt.openLink;
    box.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      open2(link, sourcePath);
    });
  }
  void opt.quote?.(link, sourcePath).then((q) => {
    if (!q) {
      box.addClass("is-missing");
      quote2.setText("\uC6D0\uB798 \uBA54\uC2DC\uC9C0\uB97C \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4");
      return;
    }
    const who = q.speaker === null ? "" : isMe(opt, q.speaker) || q.speaker === "" ? "\uB098" : q.speaker;
    head.setText(who ? `${who}\uC5D0\uAC8C \uB2F5\uC7A5` : "\uB2F5\uC7A5");
    quote2.setText(q.text);
  });
  void mine;
  return box;
}

// src/searchView.ts
var import_obsidian2 = require("obsidian");
var SEARCH_VIEW = "chimaera-search";
var PAGE = 200;
var ChimaeraSearchView = class extends import_obsidian2.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.st = { query: "", speaker: "", others: false, from: "", to: "", open: false, scroll: 0, shown: PAGE };
    this.hits = [];
    this.needle = "";
    this.rooms = /* @__PURE__ */ new Map();
    this.expanded = /* @__PURE__ */ new Set();
    this.timer = 0;
    this.saveTimer = 0;
    this.runId = 0;
    this.ready = false;
  }
  getViewType() {
    return SEARCH_VIEW;
  }
  getDisplayText() {
    return "\uD0A4\uBA54\uB77C \uAC80\uC0C9";
  }
  getIcon() {
    return "search";
  }
  getState() {
    return { ...super.getState(), ...this.st };
  }
  async setState(state, result) {
    const s = state ?? {};
    const next = { ...this.st };
    if (typeof s.query === "string") next.query = s.query;
    if (typeof s.speaker === "string") next.speaker = s.speaker;
    if (typeof s.others === "boolean") next.others = s.others;
    if (next.speaker === "\0none") {
      next.speaker = "";
      next.others = true;
    }
    if (typeof s.from === "string") next.from = s.from;
    if (typeof s.to === "string") next.to = s.to;
    if (typeof s.open === "boolean") next.open = s.open;
    if (typeof s.scroll === "number") next.scroll = s.scroll;
    if (typeof s.shown === "number") next.shown = s.shown;
    this.st = next;
    if (this.ready) {
      this.syncInputs();
      await this.run(true);
    }
    await super.setState(state, result);
  }
  focusInput() {
    window.setTimeout(() => this.inputEl?.focus(), 50);
  }
  async onOpen() {
    const root = this.contentEl;
    root.empty();
    root.addClass("chimaera-search-view");
    const top = root.createDiv({ cls: "chimaera-sv-top" });
    this.inputEl = top.createEl("input", { type: "search", cls: "chimaera-sv-input", attr: { placeholder: "\uCC3E\uC744 \uB9D0" } });
    this.inputEl.addEventListener("input", () => {
      this.st.query = this.inputEl.value;
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.run(false), 400);
    });
    this.inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        window.clearTimeout(this.timer);
        this.run(false);
        this.plugin.addSearchHistory(this.st.query);
      }
    });
    this.inputEl.addEventListener("blur", () => this.plugin.addSearchHistory(this.st.query));
    this.historyEl = top.createDiv({ cls: "chimaera-sv-history" });
    this.condEl = top.createEl("details", { cls: "chimaera-sv-cond" });
    this.summaryEl = this.condEl.createEl("summary");
    this.condEl.addEventListener("toggle", () => {
      this.st.open = this.condEl.open;
      this.app.workspace.requestSaveLayout();
    });
    const body = this.condEl.createDiv({ cls: "chimaera-sv-cond-body" });
    body.createDiv({ cls: "chimaera-sv-label", text: "\uD3F4\uB354 (\uC548 \uACE0\uB974\uBA74 \uBCFC\uD2B8 \uC804\uCCB4)" });
    const s = this.plugin.settings;
    this.plugin.folderTree(body, this.expanded, {
      selected: s.searchFolders,
      deep: s.searchDeep,
      off: s.searchOff,
      onChange: async (sel, deep, off) => {
        s.searchFolders = sel;
        s.searchDeep = deep;
        s.searchOff = off;
        await this.plugin.saveSettings();
        this.run(false);
      }
    });
    body.createDiv({ cls: "chimaera-sv-label", text: "\uD654\uC790" });
    this.speakerEl = body.createEl("select", { cls: "dropdown chimaera-sv-speaker" });
    this.speakerEl.addEventListener("change", () => {
      this.st.speaker = this.speakerEl.value;
      this.run(false);
    });
    const othersLabel = body.createEl("label", { cls: "chimaera-sv-others" });
    this.othersEl = othersLabel.createEl("input", { type: "checkbox" });
    othersLabel.createSpan({ text: "\uD0A4\uBA54\uB77C\uAC00 \uC4F0\uC9C0 \uC54A\uC740 \uAE00\uB3C4 \uCC3E\uAE30" });
    this.othersEl.addEventListener("change", () => {
      this.st.others = this.othersEl.checked;
      this.run(false);
    });
    body.createDiv({ cls: "chimaera-sv-label", text: "\uAE30\uAC04" });
    const dates = body.createDiv({ cls: "chimaera-sv-dates" });
    this.fromEl = dates.createEl("input", { type: "date" });
    dates.createSpan({ text: "~" });
    this.toEl = dates.createEl("input", { type: "date" });
    const clear = dates.createEl("button", { text: "\uBE44\uC6B0\uAE30", cls: "chimaera-sv-clear" });
    this.fromEl.addEventListener("change", () => {
      this.st.from = this.fromEl.value;
      this.run(false);
    });
    this.toEl.addEventListener("change", () => {
      this.st.to = this.toEl.value;
      this.run(false);
    });
    clear.addEventListener("click", () => {
      this.st.from = "";
      this.st.to = "";
      this.syncInputs();
      this.run(false);
    });
    body.createDiv({ cls: "chimaera-sv-hint", text: "\uCC3E\uC744 \uB9D0 \uC5C6\uC774 \uAE30\uAC04\uB9CC \uACE0\uB974\uBA74 \uADF8 \uAE30\uAC04 \uBA54\uC2DC\uC9C0\uB97C \uC804\uBD80 \uBCF4\uC5EC \uC90D\uB2C8\uB2E4." });
    body.createDiv({ cls: "chimaera-sv-label", text: "\uB0A0\uC9DC\uB85C \uAC80\uC0C9" });
    const day = body.createDiv({ cls: "chimaera-sv-dates" });
    this.dayEl = day.createEl("input", { type: "date" });
    const goBtn = day.createEl("button", { text: "\uAC80\uC0C9", cls: "chimaera-sv-clear" });
    const go = () => {
      if (this.dayEl.value) void this.goToDay(this.dayEl.value);
    };
    this.dayEl.addEventListener("change", go);
    goBtn.addEventListener("click", go);
    this.countEl = root.createDiv({ cls: "chimaera-sv-count" });
    this.listEl = root.createDiv({ cls: "chimaera-sv-list" });
    root.addEventListener("scroll", () => {
      if (!this.ready) return;
      this.st.scroll = root.scrollTop;
      window.clearTimeout(this.saveTimer);
      this.saveTimer = window.setTimeout(() => this.app.workspace.requestSaveLayout(), 500);
    });
    this.fillSpeakers();
    this.syncInputs();
    this.showHistory();
    await this.plugin.chatIndex.load();
    this.fillSpeakers();
    this.ready = true;
    await this.run(true);
  }
  /** 최근 검색어 칩을 다시 그림 (기록이 바뀌거나 설정을 바꿨을 때) */
  showHistory() {
    const box = this.historyEl;
    if (!box) return;
    box.empty();
    const list = this.plugin.searchHistory();
    box.toggleClass("is-empty", list.length === 0);
    for (const q of list) {
      const chip = box.createDiv({ cls: "chimaera-sv-chip", attr: { title: q } });
      chip.createSpan({ cls: "chimaera-sv-chip-text", text: q });
      const x = chip.createSpan({ cls: "chimaera-sv-chip-x", text: "\xD7", attr: { "aria-label": "\uC774 \uAC80\uC0C9\uC5B4 \uC9C0\uC6B0\uAE30" } });
      x.addEventListener("mousedown", (e) => e.preventDefault());
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        this.plugin.removeSearchHistory(q);
      });
      chip.addEventListener("mousedown", (e) => e.preventDefault());
      chip.addEventListener("click", () => {
        window.clearTimeout(this.timer);
        this.st.query = q;
        this.inputEl.value = q;
        this.run(false);
        this.plugin.addSearchHistory(q);
      });
    }
  }
  /** 날짜로 검색: 그날 대화가 있는 노트가 하나면 바로 데려가고, 여럿이면 채팅방마다 한 줄씩 보여 줌 */
  async goToDay(value) {
    const date = inputDate(value);
    if (!date) return;
    const { date: found, hits } = await this.plugin.chatIndex.dayStarts(date, (f) => this.plugin.inSearchScope(f));
    this.runId++;
    if (!hits.length) {
      this.hits = [];
      this.listEl.empty();
      this.countEl.setText("\uCC44\uD305 \uB300\uD654\uAC00 \uC788\uB294 \uB0A0\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.");
      return;
    }
    this.rooms = await this.plugin.roomLabels(hits.map((h) => h.path));
    const moved = found !== date ? `${date}\uC5D0\uB294 \uB300\uD654\uAC00 \uC5C6\uC5B4 \uAC00\uC7A5 \uAC00\uAE4C\uC6B4 \uB0A0(${found})\uB85C ` : "";
    if (hits.length === 1) {
      this.countEl.setText(moved ? `${moved}\uB370\uB824\uAC14\uC2B5\uB2C8\uB2E4.` : "");
      await this.plugin.jumpTo(hits[0], "");
      return;
    }
    this.hits = hits;
    this.needle = "";
    this.st.shown = PAGE;
    this.listEl.empty();
    this.countEl.setText(`${moved}${found} \uB300\uD654\uAC00 \uC788\uB294 \uCC44\uD305\uBC29 ${hits.length}\uACF3`);
    for (const h of hits) this.item(h, this.rooms.get(h.path));
    this.contentEl.scrollTop = 0;
  }
  /** 노트가 바뀌었을 때 화자 목록 다시 (검색은 사용자가 다시 할 때만) */
  fillSpeakers() {
    const sel = this.speakerEl;
    sel.empty();
    sel.createEl("option", { value: "", text: "\uC804\uCCB4" });
    const names = this.plugin.chatIndex.speakers;
    for (const n of names) sel.createEl("option", { value: n, text: n });
    if (this.st.speaker && !names.includes(this.st.speaker))
      sel.createEl("option", { value: this.st.speaker, text: this.st.speaker });
    sel.value = this.st.speaker;
  }
  syncInputs() {
    this.inputEl.value = this.st.query;
    this.condEl.open = this.st.open;
    this.speakerEl.value = this.st.speaker;
    this.othersEl.checked = this.st.others;
    this.fromEl.value = this.st.from;
    this.toEl.value = this.st.to;
    this.updateSummary();
  }
  updateSummary() {
    const s = this.plugin.settings;
    const parts = [];
    const nf = (/* @__PURE__ */ new Set([...s.searchFolders, ...s.searchDeep])).size;
    parts.push(nf ? `\uD3F4\uB354 ${nf}\uAC1C` : "\uBCFC\uD2B8 \uC804\uCCB4");
    parts.push(this.st.speaker === "" ? "\uD654\uC790 \uC804\uCCB4" : this.st.speaker);
    if (this.st.others) parts.push("\uB2E4\uB978 \uAE00\uB3C4");
    if (this.st.from || this.st.to) parts.push(`${inputDate(this.st.from) || "\uCC98\uC74C"} ~ ${inputDate(this.st.to) || "\uB05D"}`);
    this.summaryEl.setText("\uC870\uAC74: " + parts.join(" \xB7 "));
  }
  /** restore: 저장해 둔 스크롤·보인 개수를 되살림 */
  async run(restore) {
    const id = ++this.runId;
    this.updateSummary();
    this.app.workspace.requestSaveLayout();
    const q = this.st.query.trim();
    if (!q && !this.st.from && !this.st.to) {
      this.hits = [];
      this.countEl.setText("");
      this.listEl.empty();
      return;
    }
    const hits = await this.plugin.chatIndex.search({
      text: q,
      speaker: this.st.speaker,
      others: this.st.others,
      from: inputDate(this.st.from),
      to: inputDate(this.st.to),
      inScope: (f) => this.plugin.inSearchScope(f)
    });
    if (id !== this.runId) return;
    this.hits = hits;
    this.needle = q;
    if (!restore) {
      this.st.shown = PAGE;
      this.st.scroll = 0;
    }
    this.render();
    this.contentEl.scrollTop = restore ? this.st.scroll : 0;
  }
  render() {
    this.listEl.empty();
    this.countEl.setText(this.hits.length ? `${this.hits.length}\uAC1C` : "\uCC3E\uC740 \uB9D0\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.");
    const shown = Math.min(this.st.shown, this.hits.length);
    for (let i = 0; i < shown; i++) this.item(this.hits[i]);
    if (shown < this.hits.length) {
      const more = this.listEl.createEl("button", { cls: "chimaera-sv-more", text: `\uB354 \uBCF4\uAE30 (${this.hits.length - shown}\uAC1C \uB0A8\uC74C)` });
      more.addEventListener("click", () => {
        const top = this.contentEl.scrollTop;
        this.st.shown += PAGE;
        this.render();
        this.contentEl.scrollTop = top;
      });
    }
  }
  item(h, room) {
    const el = this.listEl.createDiv({ cls: "chimaera-sv-item" });
    const meta = el.createDiv({ cls: "chimaera-sv-meta" });
    if (room) meta.createSpan({ cls: "chimaera-sv-who", text: room });
    else meta.createSpan({ cls: "chimaera-sv-who", text: h.speaker ?? "\uD654\uC790 \uC5C6\uC74C" });
    meta.createSpan({ cls: "chimaera-sv-date", text: h.date });
    meta.createSpan({ cls: "chimaera-sv-file", text: h.basename, attr: { title: h.path } });
    highlight(el.createDiv({ cls: "chimaera-sv-preview" }), h.text.replace(/\n+/g, " "), this.needle);
    el.addEventListener("click", () => {
      if (this.needle) this.plugin.addSearchHistory(this.needle);
      this.plugin.jumpTo(h, this.needle);
    });
  }
  async onClose() {
    this.contentEl.empty();
  }
};
function highlight(el, text, query) {
  const re = tokenRegex(tokens(query));
  const first = re ? text.search(re) : -1;
  const start = first > 40 ? first - 30 : 0;
  const shown = text.slice(start, start + 300);
  if (start > 0) el.appendText("\u2026");
  let at = 0;
  if (re) {
    re.lastIndex = 0;
    for (const m of shown.matchAll(re)) {
      if (!m[0]) continue;
      el.appendText(shown.slice(at, m.index));
      el.createEl("mark", { text: m[0] });
      at = m.index + m[0].length;
    }
  }
  el.appendText(shown.slice(at));
  if (start + 300 < text.length) el.appendText("\u2026");
}

// src/bookmarks.ts
var NAME_MAX = 20;
function defaultBookmarkName(text) {
  const first = text.split("\n").map((l) => l.replace(/‌/g, "").trim()).find((l) => l) ?? "";
  const chars = [...first];
  return chars.length > NAME_MAX ? chars.slice(0, NAME_MAX).join("").trimEnd() + "\u2026" : first;
}
function cleanBookmarkName(name) {
  return name.replace(/[\r\n]+/g, " ").replace(/[[\]|]/g, "").replace(/\s+/g, " ").trim();
}
function bookmarkKey(line) {
  const m = /#\^k(\d{6})-(\d+)/.exec(line);
  return m ? +m[1] * 1e5 + +m[2] : null;
}
var isBookmarkLine = (line) => /^\s*[-*+] /.test(line) && /#\^[\w-]+/.test(line);
function target(line) {
  const wiki = /\[\[([^\]|#]*)#\^([\w-]+)/.exec(line);
  if (wiki) return wiki[1].split("/").pop() + "#" + wiki[2];
  const md = /\]\(<?([^)#>]*)#\^([\w-]+)/.exec(line);
  if (md) return decodeURI(md[1]).replace(/\.md$/, "").split("/").pop() + "#" + md[2];
  return null;
}
function addBookmarkLine(text, line) {
  const lines2 = text === "" ? [] : text.replace(/\n+$/, "").split("\n");
  const me = target(line);
  if (me && lines2.some((l) => isBookmarkLine(l) && target(l) === me)) return { text, added: false };
  const key = bookmarkKey(line);
  let at = -1;
  if (key !== null) {
    at = lines2.findIndex((l) => {
      if (!isBookmarkLine(l)) return false;
      const k = bookmarkKey(l);
      return k !== null && k > key;
    });
  }
  if (at === -1) {
    let last = -1;
    lines2.forEach((l, i) => {
      if (isBookmarkLine(l)) last = i;
    });
    at = last === -1 ? lines2.length : last + 1;
  }
  lines2.splice(at, 0, line);
  return { text: lines2.join("\n") + "\n", added: true };
}
function sortBookmarks(text) {
  const lines2 = text.split("\n");
  const slots = [];
  lines2.forEach((l, i) => {
    if (isBookmarkLine(l)) slots.push(i);
  });
  const marks = slots.map((i, order) => ({ line: lines2[i], key: bookmarkKey(lines2[i]), order }));
  marks.sort((a, b) => {
    if (a.key === null || b.key === null) return a.key === null && b.key === null ? a.order - b.order : a.key === null ? 1 : -1;
    return a.key - b.key || a.order - b.order;
  });
  slots.forEach((i, n) => {
    lines2[i] = marks[n].line;
  });
  return lines2.join("\n");
}

// src/example.ts
var EXAMPLE_LANG = "chimaera-chat";
var DAY2 = /^\[(\d{2}\.\d{2}\.\d{2})\]$/;
var MONTH2 = /^\[(\d{2}\.\d{2})\]$/;
var SPEAKER = /^([^:\s][^:]{0,29}): (.*)$/;
function parseExample(src) {
  const out = [];
  let cur = null;
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) {
      cur = null;
      continue;
    }
    if (DAY2.test(line) || MONTH2.test(line)) {
      out.push(DAY2.test(line) ? { kind: "day", text: line } : { kind: "month", text: line });
      cur = null;
      continue;
    }
    const m = SPEAKER.exec(line);
    if (m) {
      cur = { kind: "msg", speaker: m[1].trim(), lines: [m[2]] };
      out.push(cur);
    } else if (cur) {
      cur.lines.push(line);
    } else {
      out.push({ kind: "plain", text: line });
    }
  }
  return out;
}
function exampleProcessor(getOpt) {
  return (src, el) => {
    const opt = getOpt();
    const box = el.createDiv({ cls: "chimaera-chat is-example" });
    paintLook(box, opt.lookKey, opt.lookCls);
    paintColors(box, opt.mineColor, opt.otherColor);
    if (opt.bgColor) {
      box.addClass("chimaera-has-bg");
      box.style.setProperty("--chimaera-chat-bg", opt.bgColor);
      box.style.setProperty("--chimaera-chat-fg", textOn(opt.bgColor) || "inherit");
    }
    let prev = "";
    for (const it of parseExample(src)) {
      if (it.kind === "day" || it.kind === "month") {
        box.createDiv({ cls: `chimaera-chat-${it.kind}`, text: it.text });
        prev = "";
        continue;
      }
      if (it.kind === "plain") {
        box.createDiv({ cls: "chimaera-chat-plain", text: it.text });
        prev = "";
        continue;
      }
      const mine = it.speaker === "\uB098" || isMe(opt, it.speaker);
      const row = box.createDiv({ cls: `chimaera-msg ${mine ? "is-mine" : "is-other"}` });
      paintSpeaker(row, opt.speakerColors, it.speaker === "\uB098" && opt.myName ? opt.myName : it.speaker);
      if (!mine && it.speaker !== prev) row.createDiv({ cls: "chimaera-msg-name", text: it.speaker });
      else row.addClass("is-follow");
      const bubble = row.createDiv({ cls: "chimaera-bubble" });
      it.lines.forEach((l, i) => {
        if (i) bubble.createEl("br");
        bubble.createSpan({ cls: "chimaera-line", text: l });
      });
      prev = it.speaker;
    }
  };
}

// src/guide.ts
var GUIDE_NAME = "\uD0A4\uBA54\uB77C \uC0AC\uC6A9\uBC95";
var fence = (lang, body) => "```" + lang + "\n" + body.join("\n") + "\n```";
function guideText() {
  return [
    "# \uD0A4\uBA54\uB77C \uC0AC\uC6A9\uBC95",
    "",
    "\uD0A4\uBA54\uB77C\uB294 \uC778\uBB3C \uBC31\uB9C1\uD06C, \uD3F4\uB354 \uC778\uB371\uC2A4, \uCE74\uD1A1\xB7\uBC34\uB4DC \uB300\uD654 \uC800\uC7A5\xB7\uB9D0\uD48D\uC120 \uBCF4\uAE30\xB7\uCC45\uAC08\uD53C\xB7\uB2F5\uC7A5\xB7\uAC80\uC0C9\uC744 \uD558\uB294 \uD50C\uB7EC\uADF8\uC778\uC785\uB2C8\uB2E4.",
    "\uC774 \uB178\uD2B8\uB294 \uC9C0\uC6CC\uB3C4 \uB429\uB2C8\uB2E4. \uB2E4\uC2DC \uBCF4\uB824\uBA74 \uBA85\uB839 \uD314\uB808\uD2B8(Ctrl/Cmd + P)\uC5D0\uC11C `Chimaera: \uC0AC\uC6A9\uBC95 \uB178\uD2B8 \uB9CC\uB4E4\uAE30`\uB97C \uCC3E\uC73C\uBA74 \uB429\uB2C8\uB2E4.",
    "",
    "> [!tip] \uC5EC\uB294 \uACF3",
    "> - \uC67C\uCABD \uB9AC\uBCF8\uC758 \uD0A4\uBA54\uB77C \uC544\uC774\uCF58(\uBAA8\uC790 \uC4F4 \uC0AC\uACFC)\uC744 \uB204\uB974\uBA74 \uC2E4\uD589 \uCC3D\uC774 \uC5F4\uB9BD\uB2C8\uB2E4. \uBC31\uB9C1\uD06C \uAC78\uAE30, \uC778\uB371\uC2A4 \uB9CC\uB4E4\uAE30, \uCC44\uD305 \uAC00\uC838\uC624\uAE30, \uAC80\uC0C9 \uC5F4\uAE30\uB97C \uC5EC\uAE30\uC11C \uBC14\uB85C \uD569\uB2C8\uB2E4.",
    "> - \uC124\uC815\uC740 \uC635\uC2DC\uB514\uC5B8 \uC124\uC815 > \uD0A4\uBA54\uB77C\uC5D0 \uC788\uACE0, \uD0ED\uC774 \uC5EC\uC12F \uAC1C\uC785\uB2C8\uB2E4: \uBC31\uB9C1\uD06C, \uC778\uB371\uC2A4, \uCC44\uD305, \uB9D0\uD48D\uC120\xB7\uCC45\uAC08\uD53C\xB7\uAC80\uC0C9, \uD14C\uB9C8, \uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8.",
    "> - \uBC31\uB9C1\uD06C\xB7\uCC44\uD305 \uD0ED\uC758 **\uC0AC\uC6A9**\uC744 \uB044\uBA74 \uC2E4\uD589 \uCC3D\uC5D0\uC11C \uADF8 \uC904\uC774 \uBE60\uC9D1\uB2C8\uB2E4.",
    "> - \uC9C0\uC6B0\uAE30\uC640 \uC5C5\uB370\uC774\uD2B8\uB294 \uC2E4\uC218\uB85C \uB204\uB974\uC9C0 \uC54A\uAC8C \uC124\uC815\uC758 '\uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8' \uD0ED\uC5D0\uB9CC \uC788\uC2B5\uB2C8\uB2E4.",
    "",
    "## \uD3F4\uB354 \uACE0\uB974\uAE30",
    "",
    "\uC5EC\uB7EC \uC124\uC815\uC5D0\uC11C \uD3F4\uB354\uB97C \uAC19\uC740 \uBC29\uC2DD\uC73C\uB85C \uACE0\uB985\uB2C8\uB2E4. \uC811\uD78C \uC904\uC744 \uB204\uB974\uBA74 \uD3F4\uB354 \uBAA9\uB85D\uC774 \uD3BC\uCCD0\uC9D1\uB2C8\uB2E4.",
    "",
    "- \uC55E \uCCB4\uD06C: \uADF8 \uD3F4\uB354\uB97C \uACE0\uB985\uB2C8\uB2E4.",
    "- \uD558\uC704\uAE4C\uC9C0: \uADF8 \uC548\uCABD \uD3F4\uB354\uB97C \uC804\uBD80 \uACE0\uB985\uB2C8\uB2E4. \uB098\uC911\uC5D0 \uC0C8\uB85C \uC0DD\uAE30\uB294 \uC548\uCABD \uD3F4\uB354\uB3C4 \uB4E4\uC5B4\uAC11\uB2C8\uB2E4.",
    "- \uD558\uC704\uAE4C\uC9C0\uB85C \uB4E4\uC5B4\uC628 \uD3F4\uB354 \uD558\uB098\uB9CC \uB044\uBA74 \uADF8 \uD3F4\uB354(\uC640 \uADF8 \uC548\uCABD)\uB9CC \uBE60\uC9D1\uB2C8\uB2E4.",
    "- \uC704\uC758 '\uD3F4\uB354 \uC774\uB984 \uCC3E\uAE30' \uCE78\uC5D0 \uC774\uB984\uC744 \uCE58\uBA74 \uB9DE\uB294 \uD3F4\uB354\uB9CC \uBCF4\uC785\uB2C8\uB2E4.",
    "- \uD3F4\uB354 \uC774\uB984\uC744 \uBC14\uAFB8\uAC70\uB098 \uC62E\uACA8\uB3C4 \uACE0\uB978 \uD3F4\uB354\uB294 \uB530\uB77C\uAC11\uB2C8\uB2E4.",
    "",
    "## \uBC31\uB9C1\uD06C",
    "",
    "\uAE00 \uC18D\uC5D0 \uB098\uC628 \uC778\uBB3C \uC774\uB984\uC744 \uCC3E\uC544 \uADF8 \uC778\uBB3C \uB178\uD2B8\uB85C \uAC00\uB294 \uB9C1\uD06C\uB97C \uAC78\uC5B4 \uC90D\uB2C8\uB2E4.",
    "",
    "1. \uC124\uC815 '\uBC31\uB9C1\uD06C' \uD0ED\uC5D0\uC11C **\uB9C1\uD06C\uD560 \uB178\uD2B8 \uD3F4\uB354**(\uC778\uBB3C \uB178\uD2B8\uAC00 \uC788\uB294 \uD3F4\uB354)\uC640 **\uB9C1\uD06C\uB97C \uB2EC \uAE00 \uD3F4\uB354**\uB97C \uACE0\uB985\uB2C8\uB2E4.",
    "2. \uC2E4\uD589 \uCC3D\uC774\uB098 \uC124\uC815\uC758 '\uBC31\uB9C1\uD06C \uAC78\uAE30'\uB97C \uB204\uB985\uB2C8\uB2E4.",
    "",
    "- \uB178\uD2B8 \uC81C\uBAA9\uACFC \uBCC4\uBA85(\uAE30\uBCF8 `aliases` \uC18D\uC131)\uC73C\uB85C \uCC3E\uC2B5\uB2C8\uB2E4. \uAE34 \uC774\uB984\uBD80\uD130 \uCC3E\uC544\uC11C, \uAE34 \uC774\uB984 \uC548\uC758 \uC9E7\uC740 \uC774\uB984\uC774 \uC798\uBABB \uAC78\uB9AC\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
    "- **\uC81C\uBAA9\uC73C\uB85C \uCC3E\uC9C0 \uC54A\uC744 \uB178\uD2B8**\uC5D0 \uCCB4\uD06C\uD558\uBA74 \uADF8 \uB178\uD2B8\uB294 \uBCC4\uBA85\uC73C\uB85C\uB9CC \uCC3E\uC2B5\uB2C8\uB2E4(\uD754\uD55C \uB0B1\uB9D0\uC774 \uC81C\uBAA9\uC778 \uB178\uD2B8\uC5D0 \uC501\uB2C8\uB2E4).",
    "- **\uB9C1\uD06C \uBC29\uC2DD**",
    "  - \uB9E8 \uC544\uB798 \uC904: \uAE00 \uB9E8 \uC544\uB798\uC5D0 \uB098\uC628 \uC778\uBB3C \uB9C1\uD06C\uB97C \uD55C \uC904\uB85C \uBAA8\uC74D\uB2C8\uB2E4. \uBCF8\uBB38\uC740 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.",
    "  - \uC81C\uC790\uB9AC: \uC778\uBB3C\uB9C8\uB2E4 \uCC98\uC74C \uB098\uC628 \uC774\uB984 \uD55C \uACF3\uC744 \uB9C1\uD06C\uB85C \uBC14\uAFC9\uB2C8\uB2E4.",
    "- \uCF54\uB4DC \uC548\uC758 \uAE00\uC790\uC640 \uC774\uBBF8 \uAC78\uB9B0 \uB9C1\uD06C\uB294 \uAC74\uB4DC\uB9AC\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uB2E4\uC2DC \uB20C\uB7EC\uB3C4 \uB9C1\uD06C\uAC00 \uACB9\uCE58\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
    "- **\uB9C1\uD06C \uC5C6\uB294 \uAE00 \uCC3E\uAE30**: \uACE0\uB978 \uD3F4\uB354\uC5D0\uC11C \uB2E4\uB978 \uB178\uD2B8\uB85C \uAC00\uB294 \uB9C1\uD06C\uAC00 \uD558\uB098\uB3C4 \uC5C6\uB294 \uAE00\uC744 \uBAA9\uB85D\uC73C\uB85C \uBCF4\uC5EC \uC90D\uB2C8\uB2E4.",
    "- '\uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8' \uD0ED\uC758 \uBC31\uB9C1\uD06C \uC9C0\uC6B0\uAE30\uB294 \uD0A4\uBA54\uB77C\uAC00 \uAC74 \uB9C1\uD06C\uB9CC \uC6D0\uB798 \uAE00\uC790\uB85C \uB418\uB3CC\uB9BD\uB2C8\uB2E4. \uC190\uC73C\uB85C \uAC74 \uB9C1\uD06C\uB294 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.",
    "",
    "## \uC778\uB371\uC2A4",
    "",
    "\uACE0\uB978 \uD3F4\uB354\uB9C8\uB2E4 `\uD3F4\uB354 \uC774\uB984.md` \uB178\uD2B8\uB97C \uB9CC\uB4E4\uC5B4 \uC548\uCABD \uD3F4\uB354\uC640 \uB178\uD2B8 \uBAA9\uB85D\uC744 \uB9C1\uD06C\uB85C \uC801\uC5B4 \uC90D\uB2C8\uB2E4.",
    "",
    "- \uC124\uC815 '\uC778\uB371\uC2A4' \uD0ED\uC5D0\uC11C \uD3F4\uB354\uB97C \uACE0\uB974\uACE0 '\uC778\uB371\uC2A4 \uB9CC\uB4E4\uAE30'\uB97C \uB204\uB985\uB2C8\uB2E4. \uD30C\uC77C \uD0D0\uC0C9\uAE30\uC5D0\uC11C \uD3F4\uB354\uB97C \uC6B0\uD074\uB9AD\uD574 \uADF8 \uD3F4\uB354 \uD558\uB098\uB9CC \uB9CC\uB4E4 \uC218\uB3C4 \uC788\uC2B5\uB2C8\uB2E4.",
    "- \uB2E4\uC2DC \uB204\uB974\uBA74 \uBAA9\uB85D\uC744 \uC0C8\uB85C \uACE0\uCE69\uB2C8\uB2E4. \uAC19\uC740 \uC774\uB984\uC758 \uB178\uD2B8\uAC00 \uC774\uBBF8 \uC788\uB294\uB370 \uD0A4\uBA54\uB77C\uAC00 \uB9CC\uB4E0 \uAC83\uC774 \uC544\uB2C8\uBA74 \uAC74\uB4DC\uB9AC\uC9C0 \uC54A\uACE0 \uC54C\uB824 \uC90D\uB2C8\uB2E4.",
    "",
    "## \uCC44\uD305 \uAC00\uC838\uC624\uAE30",
    "",
    "\uCE74\uD1A1\uC774\uB098 \uBC34\uB4DC \uCC44\uD305\uC5D0\uC11C \uB0B4\uBCF4\uB0B8 \uB300\uD654 \uD30C\uC77C(txt)\uC744 \uB0A0\uC9DC\uBCC4 \uB178\uD2B8\uB85C \uC800\uC7A5\uD569\uB2C8\uB2E4.",
    "",
    "1. \uCE74\uD1A1 \uCC44\uD305\uBC29 \uC124\uC815\uC5D0\uC11C '\uB300\uD654 \uB0B4\uC6A9 \uB0B4\uBCF4\uB0B4\uAE30'\uB97C \uACE8\uB77C \uD14D\uC2A4\uD2B8(txt) \uD30C\uC77C\uB85C \uBC1B\uC2B5\uB2C8\uB2E4. \uBA54\uB274 \uC774\uB984\uC740 \uCE74\uD1A1 \uBC84\uC804\uACFC \uAE30\uAE30\uC5D0 \uB530\uB77C \uC870\uAE08 \uB2E4\uB97C \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "2. \uC2E4\uD589 \uCC3D\uC758 '\uCC44\uD305 > \uAC00\uC838\uC624\uAE30'\uB97C \uB204\uB974\uACE0, \uD30C\uC77C\uC744 \uB04C\uC5B4\uB2E4 \uB193\uAC70\uB098 \uACE8\uB77C \uB123\uC2B5\uB2C8\uB2E4.",
    "3. **\uC800\uC7A5\uD560 \uCC44\uD305\uBC29**\uC744 \uACE0\uB985\uB2C8\uB2E4. \uCC98\uC74C\uC774\uBA74 '\uC0C8 \uCC44\uD305\uBC29'\uC744 \uACE0\uB974\uACE0 \uC800\uC7A5\uD560 \uD3F4\uB354\uB97C \uC801\uC2B5\uB2C8\uB2E4.",
    "4. '\uAC00\uC838\uC624\uAE30'\uB97C \uB204\uB985\uB2C8\uB2E4. \uB2E4 \uC800\uC7A5\uD560 \uB54C\uAE4C\uC9C0 \uC635\uC2DC\uB514\uC5B8\uC744 \uCF1C \uB450\uC2ED\uC2DC\uC624. \uC54C\uB9BC\uC758 '\uADF8\uB9CC'\uC744 \uB204\uB974\uBA74 \uADF8\uB0A0\uAE4C\uC9C0\uB9CC \uC800\uC7A5\uD558\uACE0 \uBA48\uCD94\uACE0, \uAC19\uC740 \uD30C\uC77C\uC744 \uB2E4\uC2DC \uB123\uC73C\uBA74 \uC774\uC5B4\uC11C \uC800\uC7A5\uD569\uB2C8\uB2E4.",
    "",
    "- **\uCC44\uD305\uBC29**: \uCC44\uD305\uBC29\uB9C8\uB2E4 \uD3F4\uB354 \uD558\uB098\uC5D0 \uC800\uC7A5\uD558\uACE0, \uADF8 \uD3F4\uB354\uC758 `\uD0A4\uBA54\uB77C \uCC44\uD305\uBC29.md` \uB178\uD2B8\uC5D0 \uBC29 \uC774\uB984\uACFC \uC800\uC7A5 \uC124\uC815\uC744 \uAE30\uC5B5\uD569\uB2C8\uB2E4. \uB2E4\uC74C\uC5D0 \uAC19\uC740 \uBC29 \uD30C\uC77C\uC744 \uB123\uC73C\uBA74 \uADF8 \uCC44\uD305\uBC29\uC774 \uC790\uB3D9\uC73C\uB85C \uACE8\uB77C\uC9D1\uB2C8\uB2E4. \uC774 \uB178\uD2B8\uB97C \uC9C0\uC6B0\uBA74 \uCC44\uD305\uBC29\uC744 \uC78A\uACE0(\uC800\uC7A5\uB41C \uB300\uD654\uB294 \uADF8\uB300\uB85C), \uC774 \uB178\uD2B8\uB9CC \uB530\uB85C \uC62E\uAE30\uBA74 \uC548 \uB429\uB2C8\uB2E4. \uD3F4\uB354\uC9F8 \uC62E\uAE30\uB294 \uAC83\uC740 \uAD1C\uCC2E\uC2B5\uB2C8\uB2E4.",
    "- \uC124\uC815 '\uCC44\uD305' \uD0ED\uC758 \uCC44\uD305\uBC29 \uBAA9\uB85D\uC5D0\uB294 \uD3F4\uB354 \uC774\uB984 \uC606\uC5D0 \uCE74\uD1A1\uC778\uC9C0 \uBC34\uB4DC\uC778\uC9C0 \uB098\uC635\uB2C8\uB2E4. \uC5EC\uAE30\uC11C \uCC44\uD305\uBC29\uB9C8\uB2E4 \uC124\uC815\uC744 \uACE0\uCE58\uAC70\uB098 '\uC774 \uCC44\uD305\uBC29 \uC78A\uAE30'\uB97C \uB204\uB97C \uC218 \uC788\uC2B5\uB2C8\uB2E4. '\uD30C\uC77C \uD0D0\uC0C9\uAE30\uC5D0\uC11C \uCC44\uD305\uBC29 \uB178\uD2B8 \uC228\uAE30\uAE30'\uB294 \uC774 \uAE30\uAE30\uC5D0\uB9CC \uC801\uC6A9\uB429\uB2C8\uB2E4.",
    "- **\uCC44\uD305 \uD3F4\uB354\uB97C \uB9CC\uB4E4 \uACF3\xB7\uCC44\uD305 \uD3F4\uB354 \uC774\uB984**: \uC0C8 \uCC44\uD305\uBC29 \uD3F4\uB354\uB97C \uB123\uC744 \uACF3\uACFC \uADF8 \uD3F4\uB354 \uC774\uB984\uC785\uB2C8\uB2E4. \uC774 \uD3F4\uB354\uAC00 \uC774\uBBF8 \uB2E4\uB978 \uCC44\uD305\uBC29\uC774\uBA74 \uAC00\uC838\uC624\uAE30 \uCC3D\uC774 \uBC29 \uC774\uB984\uC73C\uB85C \uB41C \uD3F4\uB354\uB97C \uC81C\uC548\uD569\uB2C8\uB2E4.",
    "- **\uC800\uC7A5 \uB2E8\uC704**: \uC77C\uBCC4(\uD558\uB8E8 \uD55C \uB178\uD2B8), \uC6D4\uBCC4, \uB144\uBCC4. \uB144\xB7\uC6D4 \uD3F4\uB354\uB85C \uB098\uB20C \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "- **\uAE30\uBCF8\uAC12 \uB530\uB974\uAE30**: \uCC44\uD305\uBC29\uB9C8\uB2E4 \uC800\uC7A5 \uB2E8\uC704\xB7\uB144\xB7\uC6D4 \uD3F4\uB354\xB7\uC774\uB984 \uD45C\uC2DC\xB7\uC774\uB984 \uBC14\uAFB8\uAE30\uB97C '\uAE30\uBCF8\uAC12 \uB530\uB974\uAE30'\uB85C \uB450\uBA74, \uCC44\uD305 \uD0ED\uC758 '\uC0C8 \uCC44\uD305\uBC29 \uAE30\uBCF8\uAC12'\uC744 \uBC14\uAFC0 \uB54C \uAC19\uC774 \uBC14\uB01D\uB2C8\uB2E4. \uBC29 \uC774\uB984\uACFC \uC800\uC7A5\uD560 \uC0AC\uB78C\uC740 \uCC44\uD305\uBC29\uB9C8\uB2E4 \uB530\uB85C\uC785\uB2C8\uB2E4. '\uBAA8\uB4E0 \uCC44\uD305\uBC29\uC744 \uAE30\uBCF8\uAC12 \uB530\uB974\uAE30\uB85C' \uBC84\uD2BC\uC73C\uB85C \uD55C \uBC88\uC5D0 \uB9DE\uCD9C \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "- **\uC800\uC7A5 \uB2E8\uC704\uAC00 \uBC14\uB00C\uBA74**: '\uC55E\uC73C\uB85C \uC800\uC7A5\uD560 \uAC83\uB9CC'\uC774\uBA74 \uC800\uC7A5\uB41C \uB178\uD2B8\uB294 \uADF8\uB300\uB85C \uB450\uACE0 \uC0C8\uB85C \uAC00\uC838\uC624\uB294 \uB0A0\uBD80\uD130 \uBC14\uB010 \uBAA8\uC591\uC73C\uB85C \uC800\uC7A5\uD569\uB2C8\uB2E4. '\uC800\uC7A5\uB41C \uB178\uD2B8\uB3C4 \uB2E4\uC2DC \uB098\uB204\uAE30'\uBA74 \uC124\uC815 \uCC3D\uC744 \uB2EB\uC744 \uB54C \uBB3C\uC5B4\uBCF4\uACE0 \uC800\uC7A5\uB41C \uB178\uD2B8\uB97C \uB2E4\uC2DC \uB098\uB215\uB2C8\uB2E4. \uAC19\uC740 \uBA54\uC2DC\uC9C0\uB294 \uBE14\uB85D ID\uAC00 \uAC19\uC544\uC11C \uCC45\uAC08\uD53C\uC640 \uB2F5\uC7A5 \uB9C1\uD06C\uB294 \uC0C8 \uB178\uD2B8\uB97C \uAC00\uB9AC\uD0A4\uAC8C \uACE0\uCCD0\uC9D1\uB2C8\uB2E4. \uBA85\uB839\uC5B4 '\uC800\uC7A5 \uB2E8\uC704\uC5D0 \uB9DE\uAC8C \uCC44\uD305 \uB178\uD2B8 \uB2E4\uC2DC \uB098\uB204\uAE30'\uB85C \uC5B8\uC81C\uB4E0 \uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "- **\uC774\uB984 \uD45C\uC2DC\xB7\uC774\uB984 \uBC14\uAFB8\uAE30\xB7\uC800\uC7A5\uD560 \uC0AC\uB78C**: \uC774\uB984\uC744 \uBE7C\uAC70\uB098, `\uC6D0\uB798\uC774\uB984=\uBC14\uAFC0\uC774\uB984`\uC73C\uB85C \uBC14\uAFB8\uAC70\uB098, \uBA87 \uC0AC\uB78C\uC758 \uB9D0\uB9CC \uC800\uC7A5\uD569\uB2C8\uB2E4.",
    "- **\uC2DC\uC791 \uB0A0\uC9DC\xB7\uB05D \uB0A0\uC9DC**\uB85C \uAE30\uAC04\uC744 \uC815\uD560 \uC218 \uC788\uACE0, **\uB9C8\uC9C0\uB9C9\uC73C\uB85C \uC800\uC7A5\uD55C \uB0A0\uBD80\uD130 \uC800\uC7A5**\uC744 \uCF1C \uB450\uBA74 \uC0C8 \uB300\uD654\uB9CC \uC774\uC5B4 \uBD99\uC785\uB2C8\uB2E4.",
    "- **\uC774\uBBF8 \uC800\uC7A5\uB41C \uB0A0\uC9DC**: \uAC74\uB108\uB6F0\uAE30(\uB298\uC5B4\uB09C \uBA54\uC2DC\uC9C0\uB9CC \uB4A4\uC5D0 \uBD99\uC784) \uB610\uB294 \uB36E\uC5B4\uC4F0\uAE30.",
    "- \uC591\uC2DD\uC740 \uC548\uB4DC\uB85C\uC774\uB4DC\xB7\uC544\uC774\uD3F0\xB7PC \uCE74\uD1A1, \uD55C\uAD6D\uC5B4\xB7\uC601\uC5B4, \uBC34\uB4DC \uCC44\uD305\uC744 \uC54C\uC544\uC11C \uC54C\uC544\uBD05\uB2C8\uB2E4.",
    "- \uBC34\uB4DC \uCC44\uD305 \uD30C\uC77C(`BAND_Chat_\uBC29\uC774\uB984.txt`)\uB3C4 \uAC19\uC740 \uBC29\uBC95\uC73C\uB85C \uB123\uC2B5\uB2C8\uB2E4. \uBC34\uB4DC \uD30C\uC77C\uC5D0\uB294 \uBC29 \uC774\uB984 \uC904\uC774 \uC5C6\uC5B4\uC11C \uD30C\uC77C \uC774\uB984\uC758 \uBC29\uC774\uB984\uC73C\uB85C \uCC44\uD305\uBC29\uC744 \uACE0\uB985\uB2C8\uB2E4. \uC0AC\uC9C4\xB7\uD30C\uC77C\xB7\uC74C\uC131\uC740 '\uC0AC\uC9C4\uC744 \uBCF4\uB0C8\uC2B5\uB2C8\uB2E4.' \uAC19\uC740 \uAE00\uC790\uB85C \uC800\uC7A5\uB429\uB2C8\uB2E4.",
    "",
    "## \uB9D0\uD48D\uC120 \uBCF4\uAE30",
    "",
    "\uD0A4\uBA54\uB77C\uAC00 \uC800\uC7A5\uD55C \uCC44\uD305 \uB178\uD2B8\uB97C \uC77D\uAE30 \uBAA8\uB4DC\uC5D0\uC11C \uCC44\uD305\uCC3D\uCC98\uB7FC \uBCF4\uC5EC \uC90D\uB2C8\uB2E4. \uD30C\uC77C \uB0B4\uC6A9\uC740 \uBC14\uAFB8\uC9C0 \uC54A\uACE0, \uD3B8\uC9D1 \uBAA8\uB4DC\uC5D0\uC11C\uB294 \uC6D0\uB798 \uAE00\uC790 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.",
    "",
    fence(EXAMPLE_LANG, [
      "[24.01.05]",
      "\uBCF4\uB77C: \uC544\uCE68 \uBB50 \uBA39\uC9C0",
      "\uB2EC: \uB5A1\uBCF6\uC774",
      "\uB9F5\uC9C0 \uC54A\uC740 \uAC78\uB85C",
      "\uB098: \uC88B\uC544"
    ]),
    "",
    "\uC124\uC815 '\uB9D0\uD48D\uC120\xB7\uCC45\uAC08\uD53C\xB7\uAC80\uC0C9' \uD0ED\uC5D0\uC11C \uBC14\uAFC9\uB2C8\uB2E4.",
    "",
    "- **\uC774\uB984**: \uCCB4\uD06C\uD55C \uB9D0\uB9CC \uB9D0\uD558\uB294 \uC0AC\uB78C\uC73C\uB85C \uBD05\uB2C8\uB2E4. \uCC44\uD305\uC744 \uAC00\uC838\uC624\uBA74 \uADF8 \uB300\uD654\uC758 \uC774\uB984\uC774 \uC790\uB3D9\uC73C\uB85C \uCCB4\uD06C\uB429\uB2C8\uB2E4. \uC544\uBB34\uAC83\uB3C4 \uCCB4\uD06C\uD558\uC9C0 \uC54A\uC73C\uBA74 \uD0A4\uBA54\uB77C\uAC00 \uC54C\uC544\uC11C \uD310\uB2E8\uD569\uB2C8\uB2E4.",
    "- **\uB0B4 \uC774\uB984**: \uC774 \uC774\uB984\uC758 \uB9D0\uC740 \uC624\uB978\uCABD, \uB098\uBA38\uC9C0\uB294 \uC67C\uCABD\uC5D0 \uB193\uC2B5\uB2C8\uB2E4.",
    "- **\uB2E4\uB978 \uB0B4 \uC774\uB984**: \uCE74\uD1A1\uACFC \uBC34\uB4DC\uCC98\uB7FC \uB300\uD654\uB9C8\uB2E4 \uB0B4 \uC774\uB984\uC774 \uB2E4\uB974\uBA74 \uC5EC\uAE30\uC5D0 \uB354\uD569\uB2C8\uB2E4. \uB354\uD55C \uC774\uB984\uC758 \uB9D0\uB3C4 \uC624\uB978\uCABD\uC5D0 \uB193\uC2B5\uB2C8\uB2E4. \uC774\uB984 \uC5C6\uC774 \uC4F4 \uB2F5\uC7A5\uC740 '\uB0B4 \uC774\uB984'\uC73C\uB85C \uBD05\uB2C8\uB2E4.",
    "- **\uB9D0\uD48D\uC120\uC744 \uBCF4\uC5EC \uC904 \uD3F4\uB354**, **\uCC44\uD305 \uB178\uD2B8\uB294 \uC77D\uAE30 \uBAA8\uB4DC\uB85C \uC5F4\uAE30**.",
    "- **\uC0AC\uC9C4**: \uB9D0\uD48D\uC120 \uC548\uC5D0 `![[\uC0AC\uC9C4.png]]`\uB97C \uC4F0\uBA74 \uC0AC\uC9C4\uC774 \uBCF4\uC785\uB2C8\uB2E4. \uD788\uB4DC\uB77C \uD50C\uB7EC\uADF8\uC778\uC744 \uCF1C \uB450\uBA74 \uD55C \uC7A5\uB3C4 \uB9D0\uD48D\uC120 \uD3ED\uC5D0 \uB9DE\uCDB0 \uBCF4\uC774\uACE0, \uC774\uC5B4 \uC4F4 \uC0AC\uC9C4\uC740 \uD55C \uBB36\uC74C\uC774 \uB418\uBA70, \uAC19\uC740 \uC904\uC5D0 \uC4F4 \uAE00\uC790\uB294 \uCC28\uB840\uB300\uB85C \uB0A8\uC2B5\uB2C8\uB2E4. \uD3B8\uC9D1 \uD654\uBA74(\uB77C\uC774\uBE0C \uD504\uB9AC\uBDF0)\uC5D0\uC11C\uB3C4 \uC0AC\uC9C4\uC740 \uBB36\uC74C\uC73C\uB85C \uBCF4\uC785\uB2C8\uB2E4. \uC0AC\uC9C4\uC744 \uACE8\uB77C \uB123\uAC70\uB098 \uAE30\uAE30 \uC0AC\uC9C4\uC744 \uAC00\uC838\uC624\uB294 \uAC83\uC740 \uD788\uB4DC\uB77C\uC5D0\uC11C \uD558\uACE0, `\uC774\uB984: `\uAE4C\uC9C0 \uC4F0\uACE0 \uB123\uC73C\uBA74 \uADF8 \uC0AC\uB78C\uC774 \uBCF4\uB0B8 \uC0AC\uC9C4\uC774 \uB429\uB2C8\uB2E4.",
    "",
    "### \uD14C\uB9C8",
    "",
    "\uC124\uC815 '\uD14C\uB9C8' \uD0ED\uC5D0\uC11C \uB9D0\uD48D\uC120 \uAC89\uBAA8\uC591\uC744 \uBBF8\uBBF9 \uBA54\uBAA8\uC7A5 \uD0ED\uCC98\uB7FC \uC815\uD569\uB2C8\uB2E4.",
    "",
    "- **\uD14C\uB9C8**: \uD0A4\uBA54\uB77C \uAE30\uBCF8(\uC635\uC2DC\uB514\uC5B8 \uD14C\uB9C8 \uC0C9), \uBBF8\uBBF9 \uAE30\uBCF8 \uB77C\uC774\uD2B8\xB7\uB2E4\uD06C, \uBBF8\uBBF9 \uBA54\uBAA8\uC7A5 \uD0ED\uC5D0\uC11C \uC9C0\uAE08 \uC4F0\uB294 \uAC89\uBAA8\uC591, mimic-themes \uD3F4\uB354\uC758 \uD14C\uB9C8 \uC911\uC5D0\uC11C \uACE0\uB974\uBA74 \uADF8 \uAC12\uC744 \uD55C \uBC88 \uC62E\uACA8 \uC635\uB2C8\uB2E4. \uBBF8\uBBF9 \uD14C\uB9C8\uB294 \uBA54\uBAA8\uC7A5 \uAC89\uBAA8\uC591\uC744 \uC4F0\uACE0, \uBA54\uBAA8\uC7A5 \uAC89\uBAA8\uC591\uC774 \uC5C6\uB294 \uD14C\uB9C8\uB294 \uCE74\uD1A1 \uAC89\uBAA8\uC591\uC744 \uC501\uB2C8\uB2E4. \uBA54\uBAA8 \uC0C1\uC790 \uC0C9\uACFC \uC904 \uC0C9\uC740 \uC62E\uAE30\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uBBF8\uBBF9\uC774 \uAE54\uB824 \uC788\uC9C0 \uC54A\uC544\uB3C4 \uD14C\uB9C8 \uD30C\uC77C\uB9CC \uC788\uC73C\uBA74 \uB429\uB2C8\uB2E4. \uCE78\uC744 \uC9C1\uC811 \uACE0\uCE58\uBA74 '\uC0AC\uC6A9\uC790 \uC124\uC815'\uC774 \uB429\uB2C8\uB2E4.",
    "- **\uB0B4 \uD14C\uB9C8**: '\uC9C0\uAE08 \uBAA8\uC591 \uC800\uC7A5'\uC73C\uB85C \uC9C0\uAE08 \uBAA8\uB4DC\xB7\uAE00\uAF34\xB7\uC0C9\xB7\uB9D0\uD48D\uC120 \uBAA8\uC591\xB7\uAE00\uC790 \uD06C\uAE30\xB7\uCD94\uAC00 CSS\uB97C \uC774\uB984 \uBD99\uC5EC \uC800\uC7A5\uD569\uB2C8\uB2E4. \uD14C\uB9C8 \uBAA9\uB85D \uB9E8 \uC704\uC5D0 '\uB0B4 \uD14C\uB9C8: \uC774\uB984'\uC73C\uB85C \uB098\uC624\uACE0, \uACE0\uB974\uBA74 \uC800\uC7A5\uD55C \uAC12\uC774 \uADF8\uB300\uB85C \uB3CC\uC544\uC635\uB2C8\uB2E4. \uAC19\uC740 \uC774\uB984\uC73C\uB85C \uC800\uC7A5\uD558\uBA74 \uB36E\uC5B4\uC4F8\uC9C0 \uBB3B\uC2B5\uB2C8\uB2E4. \uB0B4 \uD14C\uB9C8\uB97C \uACE0\uB978 \uC0C1\uD0DC\uC5D0\uC11C\uB9CC '\uC774\uB984 \uBC14\uAFB8\uAE30'\uC640 '\uC9C0\uC6B0\uAE30'\uAC00 \uB098\uC635\uB2C8\uB2E4. \uC0AC\uB78C\uB9C8\uB2E4 \uB9D0\uD48D\uC120 \uC0C9\uC740 \uB4E4\uC5B4\uAC00\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
    "- **\uC9C1\uC804 \uC0AC\uC6A9\uC790 \uC124\uC815**: \uC800\uC7A5\uD558\uC9C0 \uC54A\uC740 \uCC44\uB85C \uB2E4\uB978 \uD14C\uB9C8\uB97C \uACE0\uB974\uBA74 \uBC14\uB85C \uC804 \uAC12\uC744 '\uB0B4 \uD14C\uB9C8: \uC9C1\uC804 \uC0AC\uC6A9\uC790 \uC124\uC815'\uC73C\uB85C \uD558\uB098 \uB0A8\uAE41\uB2C8\uB2E4. \uC2E4\uC218\uB85C \uD14C\uB9C8\uB97C \uBC14\uAFE8\uC744 \uB54C \uD55C \uBC88 \uB418\uB3CC\uB9B4 \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "- **\uD14C\uB9C8\uB97C \uACE0\uB97C \uB54C \uAE00\uAF34\uB3C4 \uAC00\uC838\uC624\uAE30**: \uB044\uBA74 \uD14C\uB9C8\uB97C \uACE8\uB77C\uB3C4 \uC9C0\uAE08 \uAE00\uAF34\uC744 \uADF8\uB300\uB85C \uB461\uB2C8\uB2E4. \uB0B4 \uD14C\uB9C8\uB294 \uB298 \uC800\uC7A5\uD55C \uAE00\uAF34\uB85C \uB3CC\uC544\uAC11\uB2C8\uB2E4.",
    "- **\uCC44\uD305\uBC29\uB9C8\uB2E4 \uD14C\uB9C8**: \uC124\uC815 '\uCC44\uD305' \uD0ED\uC758 \uCC44\uD305\uBC29\uC744 \uD3BC\uCE58\uBA74 '\uD14C\uB9C8' \uCE78\uC774 \uC788\uC2B5\uB2C8\uB2E4. \uB0B4 \uD14C\uB9C8\uB098 \uBBF8\uBBF9 \uD14C\uB9C8\uB97C \uACE0\uB974\uBA74 \uADF8 \uCC44\uD305\uBC29 \uD3F4\uB354\uC758 \uCC44\uD305 \uB178\uD2B8\uB9CC \uADF8 \uD14C\uB9C8\uB85C \uBCF4\uC785\uB2C8\uB2E4. \uAE30\uBCF8\uC740 '\uD14C\uB9C8 \uD0ED \uB530\uB974\uAE30'\uC785\uB2C8\uB2E4. \uACE0\uB978 \uD14C\uB9C8\uB294 \uCC44\uD305\uBC29 \uB178\uD2B8\uC5D0 \uC801\uD600\uC11C \uB2E4\uB978 \uAE30\uAE30\uC5D0\uB3C4 \uB530\uB77C\uAC11\uB2C8\uB2E4. \uC0AC\uB78C\uB9C8\uB2E4 \uB9D0\uD48D\uC120 \uC0C9\uC740 \uD14C\uB9C8 \uD0ED \uAC12\uC744 \uAC19\uC774 \uC501\uB2C8\uB2E4. \uACE0\uB978 \uB0B4 \uD14C\uB9C8\uB97C \uC9C0\uC6B0\uBA74 \uADF8 \uCC44\uD305\uBC29\uC740 \uD14C\uB9C8 \uD0ED\uC744 \uB530\uB985\uB2C8\uB2E4.",
    "- **\uBAA8\uB4DC**: \uC0C9\uC744 \uACE0\uB974\uC9C0 \uC54A\uC740 \uCE78\uC5D0 \uC4F8 \uAE30\uBCF8\uC0C9\uC785\uB2C8\uB2E4. \uC635\uC2DC\uB514\uC5B8 \uD14C\uB9C8 \uC0C9, \uB610\uB294 \uBBF8\uBBF9 \uBA54\uBAA8\uC7A5 \uC0C9(\uC635\uC2DC\uB514\uC5B8 \uB530\uB77C \uB77C\uC774\uD2B8\xB7\uB2E4\uD06C, \uB77C\uC774\uD2B8, \uB2E4\uD06C).",
    "- **\uAE00\uAF34**: \uC635\uC2DC\uB514\uC5B8 \uAE00\uAF34, \uBBF8\uBBF9 \uACE0\uB515, \uBCFC\uD2B8 \uB9E8 \uC704 `fonts` \uD3F4\uB354(\uBBF8\uBBF9\uACFC \uAC19\uC740 \uD3F4\uB354)\uC758 \uAE00\uAF34 \uD30C\uC77C, CSS \uC2A4\uB2C8\uD3AB\uC5D0 `@font-face`\uB85C \uB123\uC740 \uAE00\uAF34, \uC9C1\uC811 \uC785\uB825. \uC2A4\uB2C8\uD3AB \uAE00\uAF34\uC740 \uADF8 \uC2A4\uB2C8\uD3AB\uC744 \uCF1C \uB46C\uC57C \uBCF4\uC774\uACE0, \uAEBC\uC838 \uC788\uC73C\uBA74 \uBAA9\uB85D\uC5D0 '\uC2A4\uB2C8\uD3AB\xB7\uAEBC\uC9D0'\uC73C\uB85C \uB098\uC635\uB2C8\uB2E4.",
    "- **\uBC30\uACBD\uC0C9**, **\uBC30\uACBD \uC5C6\uC74C**, **\uB9D0\uD48D\uC120 \uBAA8\uC591**(\uCC44\uC6C0\xB7\uD14C\uB450\uB9AC\uB9CC\xB7\uC811\uD78C \uB124\uBAA8), **\uB0B4 \uB9D0\uD48D\uC120 \uC0C9**, **\uC0C1\uB300 \uB9D0\uD48D\uC120 \uC0C9**.",
    "- **\uC0AC\uB78C\uB9C8\uB2E4 \uB9D0\uD48D\uC120 \uC0C9**: \uC774\uB984\uB9C8\uB2E4 \uB530\uB85C \uC815\uD569\uB2C8\uB2E4. \uD14C\uB9C8\uBCF4\uB2E4 \uBA3C\uC800 \uC801\uC6A9\uB429\uB2C8\uB2E4.",
    "- **\uB9D0\uD48D\uC120 \uAE00\uC790 \uD06C\uAE30**: \uBCF8\uBB38 \uAE00\uC790\uC5D0 \uB300\uD55C \uBE44\uC728(70~130%). \uBBF8\uBBF9 \uD14C\uB9C8\uC758 \uBC30\uC728\uB3C4 \uC5EC\uAE30\uB85C \uC62E\uACA8 \uC635\uB2C8\uB2E4.",
    "- **\uCD94\uAC00 CSS**: \uB9D0\uD48D\uC120 \uD654\uBA74 \uC548\uC5D0\uB9CC \uC801\uC6A9\uB429\uB2C8\uB2E4. \uBBF8\uBBF9 \uBA54\uBAA8\uC7A5\xB7\uCE74\uD1A1\uC6A9\uC73C\uB85C \uC4F4 CSS(`.mimic-memo-bubble`, `.mimic-kakao-bubble`, `--mm-mine`, `--mk-mine`, `&.is-dark` \uB4F1)\uB97C \uADF8\uB300\uB85C \uBD99\uC5EC \uB123\uC5B4\uB3C4 \uD0A4\uBA54\uB77C \uB9D0\uD48D\uC120\uC5D0 \uB9DE\uAC8C \uBC14\uAFD4 \uC501\uB2C8\uB2E4. \uD0A4\uBA54\uB77C\uC5D0 \uC5C6\uB294 \uD504\uB85C\uD544 \uC0AC\uC9C4\xB7\uC2DC\uAC04 \uAC19\uC740 \uAC83\uC740 \uC801\uC6A9\uB418\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uAD04\uD638\uAC00 \uB9DE\uC9C0 \uC54A\uAC70\uB098 `@import`\uAC00 \uC788\uC73C\uBA74 \uD1B5\uC9F8\uB85C \uC4F0\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
    "",
    "> [!note] \uC608\uC2DC \uB9D0\uD48D\uC120",
    "> \uC704 \uB9D0\uD48D\uC120\uC740 `" + EXAMPLE_LANG + "` \uCF54\uB4DC\uBE14\uB85D\uC73C\uB85C \uADF8\uB9B0 \uC608\uC2DC\uC785\uB2C8\uB2E4. \uB2E4\uB978 \uB178\uD2B8\uC5D0\uC11C\uB3C4 \uC774 \uCF54\uB4DC\uBE14\uB85D\uC5D0 `\uC774\uB984: \uB0B4\uC6A9`\uC744 \uC904\uB9C8\uB2E4 \uC4F0\uBA74 \uC791\uC740 \uB9D0\uD48D\uC120\uC73C\uB85C \uBCF4\uC785\uB2C8\uB2E4. `[24.01.05]`\uB294 \uB0A0\uC9DC, \uC774\uB984 \uC5C6\uB294 \uC904\uC740 \uBC14\uB85C \uC704 \uB9D0\uD48D\uC120\uC5D0 \uC774\uC5B4\uC9C0\uACE0, `\uB098`\uB098 \uC124\uC815\uC758 '\uB0B4 \uC774\uB984'\xB7'\uB2E4\uB978 \uB0B4 \uC774\uB984'\uC740 \uC624\uB978\uCABD\uC785\uB2C8\uB2E4. \uC9C4\uC9DC \uCC44\uD305 \uB178\uD2B8\uAC00 \uC544\uB2C8\uB77C\uC11C \uAC80\uC0C9\uC774\uB098 \uCC45\uAC08\uD53C\uC5D0\uB294 \uC7A1\uD788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.",
    "",
    "## \uCC45\uAC08\uD53C",
    "",
    "\uB9C8\uC74C\uC5D0 \uB4DC\uB294 \uB9D0\uD48D\uC120\uC744 \uBAA8\uC544 \uB461\uB2C8\uB2E4.",
    "",
    "1. \uC77D\uAE30 \uBAA8\uB4DC\uC5D0\uC11C \uB9D0\uD48D\uC120\uC744 \uC6B0\uD074\uB9AD(\uBAA8\uBC14\uC77C\uC740 \uAE38\uAC8C \uB204\uB974\uAE30)\uD569\uB2C8\uB2E4.",
    "2. **\uCC45\uAC08\uD53C\uC5D0 \uB123\uAE30**\uB97C \uACE0\uB974\uACE0 \uC774\uB984\uACFC \uBD84\uB958\uB97C \uC815\uD569\uB2C8\uB2E4. \uC774\uB984\uC744 \uBE44\uC6B0\uBA74 \uBA54\uC2DC\uC9C0 \uCCAB \uC904 \uC55E\uBD80\uBD84\uC774 \uB4E4\uC5B4\uAC11\uB2C8\uB2E4.",
    "",
    "- \uC124\uC815\uC758 **\uCC45\uAC08\uD53C \uD3F4\uB354**(\uAE30\uBCF8 `\uCC45\uAC08\uD53C`) \uC548\uC5D0 \uBD84\uB958\uB9C8\uB2E4 \uB178\uD2B8\uAC00 \uD558\uB098 \uC0DD\uAE30\uACE0, \uCC45\uAC08\uD53C\uAC00 \uADF8 \uBA54\uC2DC\uC9C0\uB85C \uAC00\uB294 \uB9C1\uD06C \uD55C \uC904\uB85C \uB4E4\uC5B4\uAC11\uB2C8\uB2E4.",
    "- \uAC19\uC740 \uBD84\uB958\uB07C\uB9AC \uBA54\uC2DC\uC9C0 \uC2DC\uAC04\uC21C\uC73C\uB85C \uBAA8\uC785\uB2C8\uB2E4. \uB178\uD2B8\uC5D0\uC11C \uC904\uC744 \uC62E\uAE30\uBA74 \uC21C\uC11C\uB97C \uC9C1\uC811 \uBC14\uAFC0 \uC218 \uC788\uACE0, \uC0C8 \uCC45\uAC08\uD53C\uB97C \uB123\uC5B4\uB3C4 \uBC14\uAFBC \uC21C\uC11C\uB294 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.",
    "- \uB2E4\uC2DC \uC2DC\uAC04\uC21C\uC73C\uB85C \uB3CC\uB9AC\uB824\uBA74 \uBD84\uB958 \uB178\uD2B8\uC758 \u22EF \uBA54\uB274(\uB610\uB294 \uD30C\uC77C \uD0D0\uC0C9\uAE30 \uC6B0\uD074\uB9AD)\uC5D0\uC11C '\uCC45\uAC08\uD53C \uC2DC\uAC04\uC21C\uC73C\uB85C \uC815\uB82C', \uC804\uBD80 \uD55C \uBC88\uC5D0 \uD558\uB824\uBA74 \uC124\uC815\uC758 '\uBAA8\uB450 \uC815\uB82C'\uC744 \uB204\uB985\uB2C8\uB2E4.",
    "- **\uCC45\uAC08\uD53C \uB9C1\uD06C \uBCF5\uC0AC**\uB294 \uB9C1\uD06C\uB9CC \uBCF5\uC0AC\uD574\uC11C \uC6D0\uD558\uB294 \uB178\uD2B8\uC5D0 \uBD99\uC77C \uC218 \uC788\uAC8C \uD569\uB2C8\uB2E4.",
    "",
    "## \uB2F5\uC7A5",
    "",
    "\uCC44\uD305 \uB178\uD2B8\uC5D0\uC11C \uBA54\uC2DC\uC9C0 \uBC14\uB85C \uC704(\uBE48 \uC904 \uC5C6\uC774)\uC5D0 \uBA54\uC2DC\uC9C0 \uB9C1\uD06C \uD55C \uC904(\uCC45\uAC08\uD53C \uB9C1\uD06C\uC640 \uAC19\uC740 \uBAA8\uC591)\uC744 \uB450\uBA74, \uADF8 \uBA54\uC2DC\uC9C0\uAC00 \uCE74\uD1A1 \uB2F5\uC7A5\uCC98\uB7FC \uBCF4\uC785\uB2C8\uB2E4. \uB9D0\uD48D\uC120 \uC704\uCABD\uC5D0 '\u25CB\u25CB\uC5D0\uAC8C \uB2F5\uC7A5'\uACFC \uC6D0\uB798 \uBA54\uC2DC\uC9C0 \uD55C \uC904\uC774 \uB098\uC624\uACE0, \uB204\uB974\uBA74 \uC6D0\uB798 \uBA54\uC2DC\uC9C0\uB85C \uAC11\uB2C8\uB2E4.",
    "",
    "```",
    "[[2024.01.05#^k240105-003]]",
    "\uBCF4\uB77C: \uC624 \uB9DB\uC788\uACA0\uB2E4",
    "```",
    "",
    "- \uB9C1\uD06C\uB97C \uC9C1\uC811 \uCC3E\uC744 \uD544\uC694\uB294 \uC5C6\uC2B5\uB2C8\uB2E4. \uD3B8\uC9D1 \uBAA8\uB4DC\uC5D0\uC11C \uC6B0\uD074\uB9AD(\uBAA8\uBC14\uC77C\uC740 \uAE38\uAC8C \uB204\uB974\uAE30) \uBA54\uB274\uC758 **\uB2F5\uC7A5 \uB123\uAE30**\uB098 \uBA85\uB839\uC5B4 '\uB2F5\uC7A5 \uB123\uAE30 (\uBA54\uC2DC\uC9C0 \uACE0\uB974\uAE30)'\uB97C \uC4F0\uBA74 \uADF8 \uCC44\uD305\uBC29\uC5D0 \uC800\uC7A5\uB41C \uBA54\uC2DC\uC9C0\uB97C \uD654\uC790\xB7\uB0A0\uC9DC\xB7\uB0B4\uC6A9\uC73C\uB85C \uCC3E\uC544 \uCEE4\uC11C\uAC00 \uC788\uB294 \uC904 \uC704\uC5D0 \uB123\uC5B4 \uC90D\uB2C8\uB2E4.",
    "- \uB2F5\uC7A5\uC744 \uB2E4\uB294 \uC790\uB9AC \uBC14\uB85C \uC55E \uBA54\uC2DC\uC9C0\uBD80\uD130 \uAC00\uAE4C\uC6B4 \uC21C\uC73C\uB85C \uBCF4\uC785\uB2C8\uB2E4. \uCC3E\uC744 \uB9D0\uC744 \uCCD0\uB3C4 \uAC19\uC740 \uC21C\uC11C\uC785\uB2C8\uB2E4. \uCC3E\uB294 \uBC29\uC2DD\uC740 \uD0A4\uBA54\uB77C \uAC80\uC0C9\uACFC \uAC19\uC544\uC11C, \uB744\uC5B4 \uC4F4 \uB0B1\uB9D0\uC774 \uBAA8\uB450 \uB4E0 \uBA54\uC2DC\uC9C0\uB9CC \uB098\uC635\uB2C8\uB2E4. \uCC45\uAC08\uD53C\uC5D0 \uB123\uC740 \uBA54\uC2DC\uC9C0\uB294 \uCC45\uAC08\uD53C \uC774\uB984\uC774 \uD568\uAED8 \uBCF4\uC5EC\uC11C \uC774\uB984\uC73C\uB85C\uB3C4 \uCC3E\uC744 \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "- \uC77D\uAE30 \uBAA8\uB4DC\uC5D0\uC11C\uB294 \uB2F5\uC7A5\uC73C\uB85C \uB9CC\uB4E4 \uB9D0\uD48D\uC120\uC744 \uC6B0\uD074\uB9AD(\uBAA8\uBC14\uC77C\uC740 \uAE38\uAC8C \uB204\uB974\uAE30)\uD558\uACE0 **\uB2F5\uC7A5\uC73C\uB85C \uB9CC\uB4E4\uAE30**\uB97C \uACE0\uB974\uBA74 \uB429\uB2C8\uB2E4.",
    "- \uC774\uB984 \uC5C6\uC774 \uC4F4 \uB2F5\uC7A5\uC740 \uB0B4 \uB9D0(\uC624\uB978\uCABD)\uB85C \uBCF4\uC785\uB2C8\uB2E4.",
    "- \uC800\uC7A5 \uB2E8\uC704\uB97C \uBC14\uAFD4 \uB178\uD2B8\uB97C \uB2E4\uC2DC \uB098\uB220\uB3C4 \uB2F5\uC7A5 \uB9C1\uD06C\uB294 \uAC19\uC740 \uBA54\uC2DC\uC9C0\uB97C \uAC00\uB9AC\uD0A4\uAC8C \uACE0\uCCD0\uC9D1\uB2C8\uB2E4.",
    "- '\uD0A4\uBA54\uB77C\uAC00 \uC774 \uB9D0\uD48D\uC120\uC744 \uBB3C \uC218 \uC5C6\uC2B5\uB2C8\uB2E4' \uC54C\uB9BC\uC774 \uB728\uBA74 \uC608\uC804 \uBC84\uC804\uC73C\uB85C \uC800\uC7A5\uD55C \uCC44\uD305 \uB178\uD2B8\uC785\uB2C8\uB2E4. '\uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8' \uD0ED\uC758 '\uC5C5\uB370\uC774\uD2B8'\uB97C \uBA3C\uC800 \uB20C\uB7EC \uC8FC\uC2ED\uC2DC\uC624.",
    "",
    "## \uAC80\uC0C9",
    "",
    "\uC2E4\uD589 \uCC3D\uC758 '\uAC80\uC0C9 > \uC5F4\uAE30'\uB85C \uC624\uB978\uCABD \uC0AC\uC774\uB4DC\uBC14\uC5D0 \uD0A4\uBA54\uB77C \uAC80\uC0C9 \uCC3D\uC744 \uC5FD\uB2C8\uB2E4.",
    "",
    "- \uB744\uC5B4 \uC4F4 \uB0B1\uB9D0\uC774 **\uBAA8\uB450** \uB4E4\uC5B4\uAC04 \uB9D0\uD48D\uC120\uC744 \uCC3E\uC2B5\uB2C8\uB2E4. \uB0B1\uB9D0\uB9C8\uB2E4 \uB744\uC5B4\uC4F0\uAE30\uB294 \uBB34\uC2DC\uD569\uB2C8\uB2E4(`\uC0AC\uACFC\uAC10\uC790`\uB85C \uCC3E\uC544\uB3C4 `\uC0AC\uACFC \uAC10\uC790`\uAC00 \uB098\uC635\uB2C8\uB2E4).",
    "- '\uC870\uAC74'\uC744 \uD3BC\uCE58\uBA74 \uD3F4\uB354, \uD654\uC790, \uAE30\uAC04\uC73C\uB85C \uC881\uD788\uACE0, \uD0A4\uBA54\uB77C\uAC00 \uC4F0\uC9C0 \uC54A\uC740 \uBCF4\uD1B5 \uAE00\uB3C4 \uAC19\uC774 \uCC3E\uC744 \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "- \uCC3E\uC744 \uB9D0 \uC5C6\uC774 \uAE30\uAC04\uB9CC \uACE0\uB974\uBA74 \uADF8 \uAE30\uAC04 \uBA54\uC2DC\uC9C0\uB97C \uC804\uBD80 \uBCF4\uC5EC \uC90D\uB2C8\uB2E4. '\uC870\uAC74'\uC758 **\uB0A0\uC9DC\uB85C \uAC80\uC0C9**\uC5D0\uC11C \uB0A0\uC9DC\uB97C \uACE0\uB974\uBA74 \uADF8\uB0A0 \uCCAB \uBA54\uC2DC\uC9C0\uB85C \uB370\uB824\uAC00\uACE0(\uCC44\uD305\uBC29\uC774 \uC5EC\uB7FF\uC774\uBA74 \uBAA9\uB85D\uC5D0\uC11C \uACE0\uB984), \uADF8\uB0A0 \uB300\uD654\uAC00 \uC5C6\uC73C\uBA74 \uAC00\uC7A5 \uAC00\uAE4C\uC6B4 \uB0A0\uB85C \uAC11\uB2C8\uB2E4.",
    "- \uCD5C\uADFC \uAC83\uBD80\uD130 \uBCF4\uC5EC \uC8FC\uACE0, \uACB0\uACFC\uB97C \uB204\uB974\uBA74 \uADF8 \uB178\uD2B8\uC758 \uCC3E\uC740 \uC790\uB9AC\uB85C \uB370\uB824\uAC11\uB2C8\uB2E4. \uC77D\uAE30 \uBAA8\uB4DC\uC5D0\uC11C\uB294 \uADF8 \uB9D0\uD48D\uC120\uC744 \uC7A0\uAE50 \uCE60\uD574 \uC90D\uB2C8\uB2E4.",
    "- \uC870\uAC74 \uC904 \uBC14\uB85C \uC704\uC5D0 **\uCD5C\uADFC \uAC80\uC0C9\uC5B4**\uAC00 \uB0A8\uC2B5\uB2C8\uB2E4(\uAE30\uBCF8 7\uAC1C, \uC774 \uAE30\uAE30\uC5D0\uB9CC). \uB204\uB974\uBA74 \uADF8 \uB9D0\uB85C \uB2E4\uC2DC \uCC3E\uACE0, \xD7\uB85C \uD558\uB098\uC529 \uC9C0\uC6C1\uB2C8\uB2E4. \uC124\uC815\uC5D0\uC11C \uAC1C\uC218\uB97C \uBC14\uAFB8\uAC70\uB098 \uB04C \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "",
    "## \uC0AD\uC81C\uC640 \uC5C5\uB370\uC774\uD2B8",
    "",
    "\uC124\uC815 '\uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8' \uD0ED\uC5D0 \uBAA8\uC5EC \uC788\uACE0, \uADF8 \uD0ED \uB9E8 \uC544\uB798\uC5D0\uC11C \uC774 \uC0AC\uC6A9\uBC95 \uB178\uD2B8\uB97C \uB2E4\uC2DC \uB9CC\uB4E4 \uC218 \uC788\uC2B5\uB2C8\uB2E4.",
    "",
    "- **\uBC31\uB9C1\uD06C \uC9C0\uC6B0\uAE30**, **\uC778\uB371\uC2A4 \uC9C0\uC6B0\uAE30**: \uD0A4\uBA54\uB77C\uAC00 \uD55C \uAC83\uB9CC \uB418\uB3CC\uB9AC\uAC70\uB098 \uD734\uC9C0\uD1B5\uC73C\uB85C \uBCF4\uB0C5\uB2C8\uB2E4.",
    "- **\uD0A4\uBA54\uB77C\uAC00 \uB9CC\uB4E0 \uCC44\uD305 \uC9C0\uC6B0\uAE30**: \uACE0\uB978 \uD3F4\uB354\uC5D0\uC11C \uD0A4\uBA54\uB77C\uAC00 \uC800\uC7A5\uD55C \uCC44\uD305 \uB178\uD2B8\uB97C \uD734\uC9C0\uD1B5\uC73C\uB85C \uBCF4\uB0C5\uB2C8\uB2E4. \uB9C1\uD06C\uB97C \uAC78\uC5B4 \uB454 \uB178\uD2B8\uB3C4 \uC9C0\uC6CC\uC9C0\uB2C8 \uD655\uC778\uCC3D\uC744 \uC798 \uBCF4\uC2ED\uC2DC\uC624.",
    "- **\uC5C5\uB370\uC774\uD2B8**: \uD0A4\uBA54\uB77C\uB97C \uC0C8 \uBC84\uC804\uC73C\uB85C \uC62C\uB9B0 \uB4A4 \uD55C \uBC88 \uB20C\uB7EC \uC8FC\uC2ED\uC2DC\uC624. \uC608\uC804 \uBC84\uC804\uC774 \uB0A8\uAE34 \uD45C\uC2DC\uC640 \uCC44\uD305 \uB178\uD2B8\uB97C \uC0C8 \uBAA8\uC591\uC73C\uB85C \uC62E\uAE41\uB2C8\uB2E4. \uC5EC\uB7EC \uBC88 \uB20C\uB7EC\uB3C4 \uB429\uB2C8\uB2E4.",
    "",
    "## \uD0A4\uBA54\uB77C\uAC00 \uB0A8\uAE30\uB294 \uD45C\uC2DC",
    "",
    "\uD0A4\uBA54\uB77C\uB294 \uAE30\uC5B5\uD560 \uAC83\uC744 \uB178\uD2B8 \uC18D\uC131\uC5D0 `chimaera-`\uB85C \uC2DC\uC791\uD558\uB294 \uC774\uB984\uC73C\uB85C \uC801\uC2B5\uB2C8\uB2E4(\uC608: `chimaera-count`). \uC774 \uC18D\uC131 \uC904\uC740 \uD654\uBA74\uC5D0\uC11C \uC228\uACA8\uC9C0\uACE0, \uC18C\uC2A4 \uBAA8\uB4DC\uC5D0\uC11C\uB9CC \uBCF4\uC785\uB2C8\uB2E4. \uC9C0\uC6B0\uAC70\uB098 \uACE0\uCE58\uBA74 \uD0A4\uBA54\uB77C\uAC00 \uADF8 \uB178\uD2B8\uB97C \uC54C\uC544\uBCF4\uC9C0 \uBABB\uD560 \uC218 \uC788\uC73C\uB2C8 \uADF8\uB300\uB85C \uB450\uC2ED\uC2DC\uC624.",
    ""
  ].join("\n");
}

// src/main.ts
var DEFAULTS = {
  linkEnabled: true,
  linkSourceFolders: [],
  linkSourceDeep: [],
  linkTargetFolders: [],
  linkTargetDeep: [],
  linkSourceOff: [],
  linkTargetOff: [],
  linkAliasProperty: "aliases",
  linkTitleExcludes: [],
  linkMode: "bottom",
  inlineLog: {},
  linkRenames: [],
  linkCheckFolders: [],
  linkCheckDeep: [],
  linkCheckOff: [],
  indexFolders: [],
  indexDeep: [],
  indexOff: [],
  kakaoEnabled: true,
  kakaoOutputFolder: "",
  kakaoUnit: "day",
  kakaoFolderName: "\uCC44\uD305",
  kakaoDateFolders: true,
  kakaoShowNames: true,
  kakaoNameMap: "",
  kakaoSpeakers: "",
  kakaoConflict: "skip",
  kakaoResplit: "keep",
  kakaoFrom: "",
  kakaoTo: "",
  kakaoDelFolders: [],
  kakaoDelDeep: [],
  kakaoDelOff: [],
  bubbleEnabled: true,
  bubbleFolders: [],
  bubbleDeep: [],
  bubbleOff: [],
  settingsTab: "link",
  bubbleMyName: "",
  bubbleMyOtherNames: [],
  bubbleMineColor: "",
  bubbleOtherColor: "",
  bubbleSpeakerColors: {},
  bubbleBgColor: "",
  bubbleFontScale: 100,
  bubbleLook: { ...DEFAULT_LOOK },
  bubbleThemeFont: true,
  savedLooks: [],
  bubbleOpenReading: false,
  chatNames: [],
  searchFolders: [],
  searchDeep: [],
  searchOff: [],
  searchHistory: true,
  searchHistoryMax: 7,
  bookmarkFolder: "\uCC45\uAC08\uD53C",
  bookmarkLastCategory: ""
};
var ICON_ID = "chimaera-apple";
var ICON_SVG = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><g class="apple"> <path d="M7.2 10.4C5.6 11.4 5 13 5 15c0 .9.15 1.7.4 2.4"/> <path d="M8.3 21.1c1.2.5 2.6.3 3.7-.2 1.1.5 2.5.7 3.7.2 1.9-.9 3.3-3.3 3.3-6.1 0-2-.6-3.6-2.2-4.6"/> <path d="M9.6 13.3v.9M14.4 13.3v.9"/> </g> <g class="hat"> <path d="M8.2 9.2 11 3.8c.9-1.7 3.2-2.3 4.9-.8"/> <path d="M12.8 4.6 16 9.2"/> <path d="M3 10.2c2.5-1.6 15.5-1.6 18 0-2.5 1.2-15.5 1.2-18 0z"/> </g> <g class="bone" fill="currentColor" stroke="none"> <rect x="9.2" y="17.3" width="5.6" height="1.5" rx=".4"/> <circle cx="9.2" cy="17.25" r=".95"/><circle cx="9.2" cy="18.85" r=".95"/> <circle cx="14.8" cy="17.25" r=".95"/><circle cx="14.8" cy="18.85" r=".95"/> </g> <g class="cream"> <path d="M7.4 18.9c.8.5.9 1.6.3 2.2-.3 1.2-1.7 1.6-2.6 1-1 .3-1.9-.6-1.5-1.6-.4-.9.4-1.8 1.3-1.6.6-.8 1.8-.7 2.5 0z" fill="currentColor" stroke-width="1"/> <path d="M4.2 22.2v.9" stroke-width="1.2"/> </g></g>`;
var say = (msg, ms = 6e3) => new import_obsidian3.Notice(msg, ms);
var warn = (msg) => new import_obsidian3.Notice(msg, 9e3);
var UNKNOWN_FORMAT = "\uD0A4\uBA54\uB77C\uAC00 \uC77D\uC744 \uC218 \uC788\uB294 \uC5B8\uC5B4\uAC00 \uC544\uB2D9\uB2C8\uB2E4. (\uCE74\uD1A1\xB7\uBC34\uB4DC \uD30C\uC77C\uC774 \uB9DE\uB294\uB370\uB3C4 \uC774 \uC54C\uB9BC\uC774 \uB72C\uB2E4\uBA74 \uD30C\uC77C \uC55E \uC5F4 \uC904\uC744 \uAC1C\uBC1C\uC790\uC5D0\uAC8C \uBCF4\uB0B4 \uC8FC\uC2ED\uC2DC\uC624)";
var nameWarning = (bad) => `\uD0A4\uBA54\uB77C\uAC00 \uADF8 \uC774\uB984\uC73C\uB85C\uB294 \uB465\uC9C0\uB97C \uC9C0\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. (\uD3F4\uB354 \uC774\uB984\uC5D0 \uC4F8 \uC218 \uC5C6\uB294 \uBB38\uC790: ${bad.join(" ")})`;
var BIG_FILE = 50 * 1024 * 1024;
var sleep = (ms) => new Promise((r) => window.setTimeout(r, ms));
async function* fileLines(file) {
  const reader = file.stream().getReader();
  const decoder = new TextDecoder("utf-8");
  let buf = "";
  let first = true;
  while (true) {
    const { value, done } = await reader.read();
    buf += decoder.decode(value ?? new Uint8Array(), { stream: !done });
    if (first) {
      buf = buf.replace(/^\uFEFF/, "");
      first = false;
    }
    let i;
    while ((i = buf.indexOf("\n")) !== -1) {
      yield buf.slice(0, i).replace(/\r$/, "");
      buf = buf.slice(i + 1);
    }
    if (buf.length > 1e6) {
      yield buf;
      buf = "";
    }
    if (done) break;
  }
  if (buf) yield buf.replace(/\r$/, "");
}
async function* textLines(text) {
  for (const l of text.split("\n")) yield l.replace(/\r$/, "");
}
function confirmBig(app, file) {
  return new Promise((resolve) => {
    const m = new import_obsidian3.Modal(app);
    let answered = false;
    m.titleEl.setText("\uD0A4\uBA54\uB77C\uAC00 \uBC30\uD0C8\uC774 \uB0A0 \uC218\uB3C4 \uC788\uC2B5\uB2C8\uB2E4");
    m.contentEl.createEl("p", { text: `\uD30C\uC77C\uC774 ${(file.size / 1024 / 1024).toFixed(1)}MB\uB85C \uAF64 \uD07D\uB2C8\uB2E4. \uADF8\uB798\uB3C4 \uBA39\uC774\uC2DC\uACA0\uC2B5\uB2C8\uAE4C?` });
    new import_obsidian3.Setting(m.contentEl).addButton((b) => b.setButtonText("\uADF8\uB9CC\uB450\uAE30").onClick(() => {
      answered = true;
      m.close();
      resolve(false);
    })).addButton((b) => b.setButtonText("\uBA39\uC774\uAE30").setCta().onClick(() => {
      answered = true;
      m.close();
      resolve(true);
    }));
    m.onClose = () => {
      if (!answered) resolve(false);
    };
    m.open();
  });
}
function confirmResplit(app, rooms) {
  return new Promise((resolve) => {
    const m = new import_obsidian3.Modal(app);
    let answered = false;
    m.titleEl.setText("\uD0A4\uBA54\uB77C\uAC00 \uCC44\uD305\uC744 \uB2E4\uC2DC \uC18C\uD654\uD569\uB2C8\uB2E4");
    m.contentEl.createEl("p", { text: "\uC800\uC7A5 \uB2E8\uC704\uB098 \uB144\xB7\uC6D4 \uD3F4\uB354\uAC00 \uBC14\uB010 \uCC44\uD305\uBC29\uC774 \uC788\uC2B5\uB2C8\uB2E4. \uC800\uC7A5\uB41C \uB178\uD2B8\uB97C \uBC14\uB010 \uBAA8\uC591\uC73C\uB85C \uB2E4\uC2DC \uB098\uB204\uACA0\uC2B5\uB2C8\uAE4C?" });
    const ul = m.contentEl.createEl("ul");
    for (const r of rooms) ul.createEl("li", { text: `${r.name}: ${r.unit}\uB85C (\uB178\uD2B8 ${r.notes}\uAC1C\uB97C \uB2E4\uC2DC \uB098\uB214)` });
    m.contentEl.createEl("p", { cls: "setting-item-description", text: "\uB2E4 \uB098\uB208 \uC61B \uB178\uD2B8\uB294 \uD734\uC9C0\uD1B5\uC73C\uB85C \uAC11\uB2C8\uB2E4. \uCC45\uAC08\uD53C\uC640 \uB2F5\uC7A5 \uB9C1\uD06C\uB294 \uC0C8 \uB178\uD2B8\uB97C \uAC00\uB9AC\uD0A4\uAC8C \uACE0\uCE69\uB2C8\uB2E4." });
    new import_obsidian3.Setting(m.contentEl).addButton((b) => b.setButtonText("\uB098\uC911\uC5D0").onClick(() => {
      answered = true;
      m.close();
      resolve(false);
    })).addButton((b) => b.setButtonText("\uB2E4\uC2DC \uB098\uB204\uAE30").setCta().onClick(() => {
      answered = true;
      m.close();
      resolve(true);
    }));
    m.onClose = () => {
      if (!answered) resolve(false);
    };
    m.open();
  });
}
function askLookName(app, title, start, names, renaming) {
  return new Promise((resolve) => {
    const m = new import_obsidian3.Modal(app);
    let answered = false;
    let value = start;
    m.titleEl.setText(title);
    const note = m.contentEl.createEl("p", { cls: "setting-item-description" });
    let ok = null;
    const refresh = () => {
      const n = value.trim();
      const taken = names.includes(n) && n !== renaming;
      note.setText(!n ? "\uC774\uB984\uC744 \uB123\uC5B4 \uC8FC\uC2ED\uC2DC\uC624." : taken ? renaming ? "\uAC19\uC740 \uC774\uB984\uC758 \uD14C\uB9C8\uAC00 \uC774\uBBF8 \uC788\uC2B5\uB2C8\uB2E4." : "\uAC19\uC740 \uC774\uB984\uC758 \uD14C\uB9C8\uAC00 \uC788\uC2B5\uB2C8\uB2E4. \uC800\uC7A5\uD558\uBA74 \uB36E\uC5B4\uC501\uB2C8\uB2E4." : "");
      ok?.setButtonText(taken && !renaming ? "\uB36E\uC5B4\uC4F0\uAE30" : renaming ? "\uBC14\uAFB8\uAE30" : "\uC800\uC7A5");
      ok?.setDisabled(!n || taken && !!renaming);
    };
    const done = () => {
      const n = value.trim();
      if (!n || renaming && names.includes(n) && n !== renaming) return;
      answered = true;
      m.close();
      resolve(n);
    };
    new import_obsidian3.Setting(m.contentEl).setName("\uC774\uB984").addText((t) => {
      t.setValue(start).onChange((v) => {
        value = v;
        refresh();
      });
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          done();
        }
      });
      window.setTimeout(() => {
        t.inputEl.focus();
        t.inputEl.select();
      }, 0);
    });
    new import_obsidian3.Setting(m.contentEl).addButton((b) => b.setButtonText("\uADF8\uB9CC\uB450\uAE30").onClick(() => {
      answered = true;
      m.close();
      resolve(null);
    })).addButton((b) => {
      ok = b;
      b.setCta().onClick(done);
    });
    refresh();
    m.onClose = () => {
      if (!answered) resolve(null);
    };
    m.open();
  });
}
function confirmDeleteLook(app, name) {
  return new Promise((resolve) => {
    const m = new import_obsidian3.Modal(app);
    let answered = false;
    m.titleEl.setText("\uB0B4 \uD14C\uB9C8 \uC9C0\uC6B0\uAE30");
    m.contentEl.createEl("p", { text: `'${name}' \uD14C\uB9C8\uB97C \uC9C0\uC6B0\uACA0\uC2B5\uB2C8\uAE4C? \uC9C0\uAE08 \uB9D0\uD48D\uC120 \uBAA8\uC591\uC740 \uADF8\uB300\uB85C \uB461\uB2C8\uB2E4.` });
    new import_obsidian3.Setting(m.contentEl).addButton((b) => b.setButtonText("\uADF8\uB9CC\uB450\uAE30").onClick(() => {
      answered = true;
      m.close();
      resolve(false);
    })).addButton((b) => b.setButtonText("\uC9C0\uC6B0\uAE30").setWarning().onClick(() => {
      answered = true;
      m.close();
      resolve(true);
    }));
    m.onClose = () => {
      if (!answered) resolve(false);
    };
    m.open();
  });
}
function confirmDelete(app, n) {
  return new Promise((resolve) => {
    const m = new import_obsidian3.Modal(app);
    let answered = false;
    m.titleEl.setText("\uD0A4\uBA54\uB77C\uAC00 \uCC44\uD305\uC744 \uD1A0\uD574 \uB0C5\uB2C8\uB2E4");
    m.contentEl.createEl("p", { text: `\uD0A4\uBA54\uB77C\uAC00 \uB9CC\uB4E0 \uCC44\uD305 \uB178\uD2B8 ${n}\uAC1C\uB97C \uD734\uC9C0\uD1B5\uC73C\uB85C \uBCF4\uB0C5\uB2C8\uB2E4. \uB9C1\uD06C\uB97C \uAC78\uC5B4 \uB454 \uD30C\uC77C\uB3C4 \uAC19\uC774 \uC9C0\uC6CC\uC9D1\uB2C8\uB2E4.` });
    new import_obsidian3.Setting(m.contentEl).addButton((b) => b.setButtonText("\uADF8\uB9CC\uB450\uAE30").onClick(() => {
      answered = true;
      m.close();
      resolve(false);
    })).addButton((b) => b.setButtonText("\uC9C0\uC6B0\uAE30").setWarning().onClick(() => {
      answered = true;
      m.close();
      resolve(true);
    }));
    m.onClose = () => {
      if (!answered) resolve(false);
    };
    m.open();
  });
}
var OLD_INDEX_MARKER = "<!--chimaera-index-->";
var lines = (s) => s.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
var folderOf = (f) => f.parent && f.parent.path !== "/" ? f.parent.path : "";
var isRoomNote = (f) => f.basename === ROOM_NOTE;
var DATE_FOLDER = /^\d{4}(\.\d{2})?$/;
var OS_JUNK = /* @__PURE__ */ new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);
var joinPath = (...parts) => (0, import_obsidian3.normalizePath)(parts.filter((x) => x).join("/")).replace(/^\/$/, "");
var _Chimaera = class _Chimaera extends import_obsidian3.Plugin {
  constructor() {
    super(...arguments);
    this.lookEl = null;
    // ── 채팅방마다 테마 (3.5.0) ──
    // 채팅방 노트 속성(chimaera-room)의 theme에 테마 id를 적음 (테마 탭 목록과 같은 id). 비면 테마 탭을 따름.
    // 겉모양은 말풍선 상자의 data-chimaera-look으로 나눔: 테마 탭은 "g", 채팅방 테마는 lookKey(id)
    /** mimic-themes 폴더 테마 파일을 읽어 둔 것 (경로 → 겉모양, 못 읽으면 null) */
    this.themeFileLooks = /* @__PURE__ */ new Map();
    this.themeFileLoading = /* @__PURE__ */ new Set();
    /** 채팅방마다 고른 테마 (경로=id). 바뀌었는지 보려고 */
    this.roomLookSig = "";
    this.roomLookTimer = 0;
    this.snippetFontList = [];
    this.resplitAsking = false;
    this.readingDone = /* @__PURE__ */ new WeakMap();
  }
  /** 카톡이 실제로 저장될 폴더 */
  kakaoBase() {
    const name = this.settings.kakaoFolderName.trim();
    const parent = this.settings.kakaoOutputFolder;
    return (0, import_obsidian3.normalizePath)([parent, name].filter((x) => x).join("/")).replace(/^\/$/, "");
  }
  // ── 채팅방 기억 (2.2.0) ─────────────────────────────
  /** 새 채팅방에 쓸 저장 설정: 채팅 탭의 '새 채팅방 기본값' */
  defaultRoomConf() {
    const s = this.settings;
    return { names: [], unit: s.kakaoUnit, dateFolders: s.kakaoDateFolders, showNames: s.kakaoShowNames, nameMap: s.kakaoNameMap, speakers: s.kakaoSpeakers, follow: [...FOLLOW_KEYS] };
  }
  /** 볼트에서 채팅방 노트를 모두 찾음 (폴더 경로 순) */
  async rooms() {
    const def = this.defaultRoomConf();
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!isRoomNote(f)) continue;
      const conf = readRoom(await this.app.vault.cachedRead(f), def);
      if (conf) out.push({ file: f, folder: folderOf(f), conf, eff: resolveRoom(conf, def) });
    }
    return out.sort((a, b) => a.folder.localeCompare(b.folder, "ko", { numeric: true }));
  }
  /** 폴더 안(하위 포함) 키메라 카톡 노트 중 가장 늦은 날 YYYY.MM.DD. 없으면 null */
  lastSavedDay(folder) {
    const prefix = folder ? folder + "/" : "";
    const files = this.app.vault.getMarkdownFiles();
    const deeper = files.filter(isRoomNote).map(folderOf).filter((r) => r !== folder && r.startsWith(prefix));
    let best = null;
    for (const f of files) {
      if (prefix && !f.path.startsWith(prefix)) continue;
      if (deeper.some((r) => f.path.startsWith(r + "/"))) continue;
      const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
      for (const d of savedDays(f.basename, fm, titleDate)) if (!best || d > best) best = d;
    }
    return best;
  }
  /** 새 채팅방 폴더 기본값: 채팅 탭 저장 위치. 거기가 이미 다른 채팅방이면 그 옆에 방 이름으로 */
  newRoomFolder(name, rooms) {
    const used = new Set(rooms.map((r) => r.folder));
    const base = this.kakaoBase();
    if (!used.has(base)) return base;
    const stem = (name ?? "").replace(/[\[\]#^|*"\\/<>:?]/g, "").replace(/^\.+/, "").trim() || this.settings.kakaoFolderName.trim() || "\uCC44\uD305";
    let cand = joinPath(this.settings.kakaoOutputFolder, stem);
    for (let i = 2; used.has(cand); i++) cand = joinPath(this.settings.kakaoOutputFolder, `${stem} ${i}`);
    return cand;
  }
  /** 채팅방 설정 저장. 기본값을 따르는 항목은 지금 기본값을 같이 적음 (3.0 이하 키메라도 같은 값으로 읽게) */
  async saveRoom(file, conf) {
    await this.app.vault.process(file, (t) => roomText(resolveRoom(conf, this.defaultRoomConf()), t));
  }
  /** 채팅방 노트를 만들거나(이미 있으면 설정만 바꿈) 방 이름을 더함 */
  async rememberRoom(plan, fmt) {
    const names = plan.addName && !plan.conf.names.includes(plan.addName) ? [...plan.conf.names, plan.addName] : plan.conf.names;
    const app = fmt === "band" ? "band" : "kakao";
    const conf = { ...plan.conf, names, app };
    const file = plan.room ?? this.app.vault.getAbstractFileByPath(joinPath(plan.folder, `${ROOM_NOTE}.md`));
    if (file instanceof import_obsidian3.TFile) {
      if (names !== plan.conf.names || plan.conf.app !== app || !plan.room) await this.saveRoom(file, conf);
      return;
    }
    await this.ensureFolder(plan.folder);
    await this.app.vault.create(joinPath(plan.folder, `${ROOM_NOTE}.md`), roomText(conf));
  }
  /**
   * 2.1까지 저장한 카톡 폴더를 채팅방으로 등록 (업데이트 버튼).
   * 노트 경로로 채팅방 폴더·저장 단위·날짜 폴더를 짐작하고, 나머지 설정은 지금 채팅 탭 값.
   * 방 이름은 옛 노트에 없어서 비워 둠 → 다음에 가져올 때 그 채팅방을 한 번 고르면 기억함.
   * 이미 채팅방 안인 폴더, 볼트 맨 바깥은 건너뜀. 만든 개수를 돌려줌
   */
  async roomsFromOldNotes(guesses) {
    const taken = (await this.rooms()).map((r) => r.folder);
    const inside = (f, r) => r === "" || f === r || f.startsWith(r + "/");
    const depth = (f) => f.split("/").length;
    let made = 0;
    for (const g of mergeGuesses(guesses).sort((a, b) => depth(b.folder) - depth(a.folder))) {
      if (g.folder === "" || taken.some((r) => inside(g.folder, r))) continue;
      const def = this.defaultRoomConf();
      const follow = def.follow.filter((k) => k === "unit" ? g.unit === def.unit : k === "dateFolders" ? g.dateFolders === def.dateFolders : true);
      const conf = { ...def, unit: g.unit, dateFolders: g.dateFolders, follow };
      await this.app.vault.create(joinPath(g.folder, `${ROOM_NOTE}.md`), roomText(conf));
      taken.push(g.folder);
      made++;
    }
    return made;
  }
  get roomNotesHidden() {
    return this.app.loadLocalStorage?.(_Chimaera.HIDE_ROOMS_KEY) !== "show";
  }
  setRoomNotesHidden(hidden) {
    this.app.saveLocalStorage?.(_Chimaera.HIDE_ROOMS_KEY, hidden ? null : "show");
    this.applyRoomNoteHiding();
  }
  /** styles.css의 가리기 규칙은 body.chimaera-hide-rooms 아래에서만 켜짐 */
  applyRoomNoteHiding() {
    document.body?.toggleClass("chimaera-hide-rooms", this.roomNotesHidden);
  }
  onunload() {
    document.body?.removeClass("chimaera-hide-rooms");
    window.clearTimeout(this.roomLookTimer);
    this.lookEl?.remove();
  }
  /** 오른쪽에 둘 내 이름 전부 (내 이름 + 다른 내 이름) */
  myNames() {
    const s = this.settings;
    return new Set([s.bubbleMyName, ...s.bubbleMyOtherNames].map((x) => x.trim()).filter((x) => x));
  }
  /** 상자에 직접 칠할 말풍선 색·배경색: 고른 색만. 나머지는 CSS(테마 탭 모드·테마 CSS)가 채움 */
  chatColors() {
    const s = this.settings;
    return lookColors(s.bubbleLook, { bg: s.bubbleBgColor, mine: s.bubbleMineColor, other: s.bubbleOtherColor });
  }
  /** 테마 탭의 글꼴·추가 CSS로 만든 스타일. badCss면 추가 CSS는 괄호가 안 맞아 뺐음 */
  lookCss() {
    return lookStyle(this.settings.bubbleLook, (path) => this.fontUrl(path));
  }
  fontUrl(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof import_obsidian3.TFile ? this.app.vault.getResourcePath(f) : null;
  }
  /** 테마 id → 미믹 겉모양 값. 아직 안 읽은 테마 파일이면 undefined (읽고 나서 다시 그림) */
  mimicLookOf(id) {
    if (id === "default:light") return { mode: "light" };
    if (id === "default:dark") return { mode: "dark" };
    if (id === "tab") {
      const sk = this.app.plugins?.plugins?.[MIMIC_PLUGIN_ID]?.settings?.skins;
      return pickMimicLook({ memo: sk?.memo?.look }) ?? pickMimicLook({ kakao: sk?.kakao?.look }) ?? null;
    }
    if (!isMimicThemePath(id)) return null;
    if (this.themeFileLooks.has(id)) return this.themeFileLooks.get(id);
    if (!this.themeFileLoading.has(id)) {
      this.themeFileLoading.add(id);
      const f = this.app.vault.getAbstractFileByPath(id);
      void (f instanceof import_obsidian3.TFile ? this.app.vault.cachedRead(f).then((t) => readMimicTheme(t, f.path)?.look ?? null) : Promise.resolve(null)).catch(() => null).then((look) => {
        this.themeFileLoading.delete(id);
        this.themeFileLooks.set(id, look);
        if (look) this.refreshRoomLooks(true);
      });
    }
    return void 0;
  }
  /** 테마 id와 그 미믹 겉모양 → 키메라 겉모양 묶음. 못 찾으면 null */
  bundleFrom(id, look) {
    const s = this.settings;
    if (id.startsWith(SAVED_PREFIX)) {
      const m = s.savedLooks.find((x) => SAVED_PREFIX + x.name === id);
      return m ? { look: { ...m.look, theme: id }, colors: { ...m.colors }, scale: m.scale } : null;
    }
    if (id === "chimaera") return { look: { ...DEFAULT_LOOK, theme: id, font: s.bubbleThemeFont ? "" : s.bubbleLook.font }, colors: { bg: "", mine: "", other: "" }, scale: 100 };
    if (!look) return null;
    const t = lookFromMimic(look, s.bubbleThemeFont, s.bubbleLook.font);
    return { look: { ...t.look, theme: id }, colors: t.colors, scale: t.scale ?? s.bubbleFontScale };
  }
  /** 채팅방 테마 id → 겉모양 묶음. 비었거나 못 찾은 테마(지운 내 테마 등)면 null = 테마 탭 따르기 */
  themeBundle(id) {
    if (!id) return null;
    if (id.startsWith(SAVED_PREFIX) || id === "chimaera") return this.bundleFrom(id, null);
    const look = this.mimicLookOf(id);
    return look ? this.bundleFrom(id, look) : null;
  }
  /** 노트가 든 채팅방의 채팅방 노트 (그 폴더부터 바깥으로 가장 가까운 것). 없으면 null */
  roomNoteOf(path) {
    let dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    for (; ; ) {
      const f = this.app.vault.getAbstractFileByPath(joinPath(dir, `${ROOM_NOTE}.md`));
      if (f instanceof import_obsidian3.TFile) return f;
      if (!dir) return null;
      dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "";
    }
  }
  /** 채팅방 노트에 적힌 테마 id (옵시디언이 읽어 둔 속성). 없으면 "" */
  roomThemeId(room) {
    const v = this.app.metadataCache.getFileCache(room)?.frontmatter?.[P_ROOM]?.theme;
    return typeof v === "string" ? v : "";
  }
  /** 그 노트에 입힐 겉모양: 채팅방 테마가 있으면 그것, 없으면 테마 탭 */
  lookFor(path) {
    const room = path ? this.roomNoteOf(path) : null;
    const id = room ? this.roomThemeId(room) : "";
    const b = this.themeBundle(id);
    return b ? { key: lookKey(id), b } : { key: GLOBAL_LOOK, b: this.currentLook() };
  }
  /** 지금 쓰는 겉모양 전부 (테마 탭 + 채팅방마다 고른 테마) */
  looksInUse() {
    const out = [{ key: GLOBAL_LOOK, b: this.currentLook() }];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!isRoomNote(f)) continue;
      const id = this.roomThemeId(f);
      const b = this.themeBundle(id);
      if (b && !out.some((x) => x.key === lookKey(id))) out.push({ key: lookKey(id), b });
    }
    return out;
  }
  /** 겉모양 하나의 상자 표시 이름 */
  lookClassesOf(b) {
    return lookClasses(b.look, !!lookColors(b.look, b.colors).bg);
  }
  /** 겉모양마다 만드는 스타일: 배경색 변수, 글꼴·추가 CSS (그 겉모양의 상자에만) */
  lookSheet() {
    const parts = [];
    for (const { key, b } of this.looksInUse()) {
      const c = lookColors(b.look, b.colors);
      const vars = [];
      if (c.bg) vars.push(`--chimaera-chat-bg: ${c.bg};`, `--chimaera-chat-fg: ${textOn(c.bg) || "inherit"};`);
      const userBg = b.look.mode && !b.look.transparent ? b.colors.bg : "";
      if (userBg) vars.push(`--mimic-bg-user: ${userBg};`);
      if (vars.length) parts.push(`${chatRoot(key)} { ${vars.join(" ")} }`);
      const st = lookStyle(b.look, (path) => this.fontUrl(path), key).css;
      if (st) parts.push(st);
    }
    return parts.join("\n");
  }
  /** 화면에 남은 말풍선 상자의 겉모양 표시를 지금 값으로 */
  repaintBoxes() {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
    const cls = new Map(this.looksInUse().map((x) => [x.key, this.lookClassesOf(x.b)]));
    const on = this.settings.bubbleEnabled;
    document.querySelectorAll(".chimaera-chat[data-chimaera-look]").forEach((box) => {
      const key = box.getAttribute("data-chimaera-look") ?? GLOBAL_LOOK;
      paintLook(box, key, on ? cls.get(key) ?? [] : []);
    });
  }
  /** 테마 탭·채팅방 테마 값을 화면에 입힘: 말풍선 모양 표시, 배경색, 글꼴·추가 CSS */
  applyLook() {
    this.repaintBoxes();
    if (typeof document === "undefined" || !document.head) return;
    const css = this.settings.bubbleEnabled ? this.lookSheet() : "";
    if (!css) {
      this.lookEl?.remove();
      this.lookEl = null;
      return;
    }
    if (!this.lookEl) {
      this.lookEl = document.createElement("style");
      this.lookEl.id = "chimaera-look";
      document.head.appendChild(this.lookEl);
    }
    this.lookEl.textContent = css;
  }
  /** 채팅방 테마가 바뀌었으면(force면 늘) 다시 입히고 다시 그림 */
  refreshRoomLooks(force = false) {
    const sig = this.app.vault.getMarkdownFiles().filter(isRoomNote).map((f) => `${f.path}=${this.roomThemeId(f)}`).sort().join("\n");
    if (!force && sig === this.roomLookSig) return;
    this.roomLookSig = sig;
    window.clearTimeout(this.roomLookTimer);
    this.roomLookTimer = window.setTimeout(() => {
      this.applyLook();
      this.rerenderPreviews();
    }, 200);
  }
  // 스니펫 CSS의 @font-face (설정 화면을 열 때 읽음)
  /** 스니펫 폴더의 CSS에서 @font-face 글꼴 이름만 읽어 둠 (미믹과 같은 방식). 글꼴이 없는 스니펫은 건너뜀 */
  async loadSnippetFonts() {
    const out = [];
    try {
      const vault = this.app.vault;
      const dir = (0, import_obsidian3.normalizePath)(`${vault.configDir ?? ".obsidian"}/snippets`);
      const adapter = vault.adapter;
      if (typeof adapter?.list !== "function" || !await adapter.exists(dir)) return this.snippetFontList = out;
      const { files } = await adapter.list(dir);
      for (const path of [...files].sort()) {
        if (!/\.css$/i.test(path)) continue;
        try {
          for (const f of snippetFonts(await adapter.read(path), path.replace(/^.*\//, ""))) if (!out.some((x) => x.family === f.family)) out.push(f);
        } catch (e) {
          console.error("[\uD0A4\uBA54\uB77C] \uC2A4\uB2C8\uD3AB\uC744 \uC77D\uC9C0 \uBABB\uD568", path, e);
        }
      }
    } catch (e) {
      console.error("[\uD0A4\uBA54\uB77C] \uC2A4\uB2C8\uD3AB \uBAA9\uB85D\uC744 \uBABB \uBC1B\uC74C", e);
    }
    return this.snippetFontList = out;
  }
  /** 그 스니펫이 켜져 있는지 (옵시디언이 안 알려 주면 null) */
  snippetOn(file) {
    const set = this.app.customCss?.enabledSnippets;
    return set && typeof set.has === "function" ? set.has(file.replace(/\.css$/i, "")) : null;
  }
  /** 미믹 fonts 폴더의 글꼴 파일 */
  fontFiles() {
    return this.app.vault.getFiles().filter((f) => f.path.startsWith(FONT_FOLDER + "/") && FONT_EXT.test(f.path)).sort((a, b) => a.path.localeCompare(b.path));
  }
  /** 테마 목록: 키메라 기본, 미믹 기본 라이트·다크, 미믹 메모장(없으면 카톡) 탭에서 지금 쓰는 것, mimic-themes 폴더의 테마 파일 */
  async mimicLooks() {
    const out = [
      { id: "chimaera", label: "\uD0A4\uBA54\uB77C \uAE30\uBCF8 (\uC635\uC2DC\uB514\uC5B8 \uD14C\uB9C8 \uC0C9)", look: null },
      { id: "default:light", label: "\uBBF8\uBBF9 \uAE30\uBCF8 (\uB77C\uC774\uD2B8)", look: { mode: "light" } },
      { id: "default:dark", label: "\uBBF8\uBBF9 \uAE30\uBCF8 (\uB2E4\uD06C)", look: { mode: "dark" } }
    ];
    const mimic = this.app.plugins?.plugins?.[MIMIC_PLUGIN_ID];
    const sk = mimic?.settings?.skins;
    const memoTab = pickMimicLook({ memo: sk?.memo?.look });
    const tab = memoTab ?? pickMimicLook({ kakao: sk?.kakao?.look });
    if (tab) out.push({ id: "tab", label: memoTab ? "\uBBF8\uBBF9 \uBA54\uBAA8\uC7A5 \uD0ED\uC5D0\uC11C \uC9C0\uAE08 \uC4F0\uB294 \uAC89\uBAA8\uC591" : "\uBBF8\uBBF9 \uCE74\uD1A1 \uD0ED\uC5D0\uC11C \uC9C0\uAE08 \uC4F0\uB294 \uAC89\uBAA8\uC591", look: tab });
    const files = this.app.vault.getFiles().filter((f) => isMimicThemePath(f.path)).sort((a, b) => a.path.localeCompare(b.path));
    for (const f of files) {
      try {
        const t = readMimicTheme(await this.app.vault.cachedRead(f), f.path);
        if (t) out.push({ id: f.path, label: `\uD14C\uB9C8: ${t.name}`, look: t.look });
        this.themeFileLooks.set(f.path, t?.look ?? null);
      } catch (e) {
        console.error("[\uD0A4\uBA54\uB77C] \uBBF8\uBBF9 \uD14C\uB9C8 \uD30C\uC77C\uC744 \uBABB \uC77D\uC74C", f.path, e);
      }
    }
    return out;
  }
  /** 지금 겉모양 (내 테마로 저장할 값) */
  currentLook() {
    const s = this.settings;
    return {
      look: { ...s.bubbleLook, theme: "" },
      colors: { bg: s.bubbleBgColor, mine: s.bubbleMineColor, other: s.bubbleOtherColor },
      scale: s.bubbleFontScale
    };
  }
  /** 저장하지 않은 사용자 설정이면 '직전 사용자 설정'으로 남김. 처음 겉모양이거나 이미 저장된 것과 같으면 남기지 않음 */
  keepLastCustom() {
    const s = this.settings;
    if (s.bubbleLook.theme !== "") return;
    const now = this.currentLook();
    if (sameLook(now, { look: { ...DEFAULT_LOOK }, colors: { bg: "", mine: "", other: "" }, scale: 100 })) return;
    if (s.savedLooks.some((x) => sameLook(x, now))) return;
    s.savedLooks = putSavedLook(s.savedLooks, { name: LAST_CUSTOM, ...now });
  }
  /** 지금 겉모양을 내 테마로 저장 (같은 이름이면 덮어씀) */
  async saveLook(name) {
    const s = this.settings;
    const n = name.trim();
    if (!n) return;
    s.savedLooks = putSavedLook(s.savedLooks, { name: n, ...this.currentLook() });
    s.bubbleLook = { ...s.bubbleLook, theme: SAVED_PREFIX + n };
    await this.saveSettings();
    this.refreshRoomLooks(true);
    say(`\uD0A4\uBA54\uB77C\uAC00 '${n}' \uD14C\uB9C8\uB97C \uC800\uC7A5\uD588\uC2B5\uB2C8\uB2E4.`);
  }
  /** 내 테마 이름 바꾸기. 새 이름이 비었거나 이미 있으면 false */
  async renameLook(from, to) {
    const s = this.settings;
    const next = renameSavedLook(s.savedLooks, from, to);
    if (!next) return false;
    s.savedLooks = next;
    if (s.bubbleLook.theme === SAVED_PREFIX + from) s.bubbleLook = { ...s.bubbleLook, theme: SAVED_PREFIX + to.trim() };
    await this.saveSettings();
    for (const r of await this.rooms()) {
      if (r.conf.theme === SAVED_PREFIX + from) await this.saveRoom(r.file, { ...r.conf, theme: SAVED_PREFIX + to.trim() });
    }
    this.refreshRoomLooks(true);
    return true;
  }
  /** 내 테마 지우기. 지금 입은 값은 그대로 두고 '사용자 설정'으로 */
  async deleteLook(name) {
    const s = this.settings;
    s.savedLooks = dropSavedLook(s.savedLooks, name);
    if (s.bubbleLook.theme === SAVED_PREFIX + name) s.bubbleLook = { ...s.bubbleLook, theme: "" };
    await this.saveSettings();
    this.refreshRoomLooks(true);
    say(`\uD0A4\uBA54\uB77C\uAC00 '${name}' \uD14C\uB9C8\uB97C \uC9C0\uC6E0\uC2B5\uB2C8\uB2E4.`);
  }
  /** 테마를 골라 테마 탭 값을 한 번에 바꿈 (사람마다 정한 색은 그대로). 키메라 기본은 처음 겉모양으로, 내 테마는 저장한 값 그대로 */
  async useMimicLook(id, label, look) {
    const s = this.settings;
    const pick = this.bundleFrom(id, look);
    if (!pick) return;
    this.keepLastCustom();
    s.bubbleLook = { ...pick.look, theme: id };
    s.bubbleMineColor = pick.colors.mine;
    s.bubbleOtherColor = pick.colors.other;
    s.bubbleBgColor = pick.colors.bg;
    s.bubbleFontScale = pick.scale;
    await this.saveSettings();
    this.applyLook();
    this.rerenderPreviews();
    say(`\uD0A4\uBA54\uB77C\uAC00 '${label}' \uD14C\uB9C8\uB97C \uC785\uD614\uC2B5\uB2C8\uB2E4.`);
  }
  /** 채팅방 잊기: 채팅방 노트만 휴지통으로 (카톡 노트는 그대로) */
  async forgetRoom(file) {
    await this.app.fileManager.trashFile(file);
    say("\uD0A4\uBA54\uB77C\uAC00 \uC774 \uCC44\uD305\uBC29\uC744 \uC78A\uC5C8\uC2B5\uB2C8\uB2E4. (\uC800\uC7A5\uB41C \uCC44\uD305 \uB178\uD2B8\uB294 \uADF8\uB300\uB85C)");
  }
  /** 모든 채팅방을 기본값 따르기로. 바꾼 채팅방 수 */
  async followAll() {
    let n = 0;
    for (const r of await this.rooms()) {
      if (FOLLOW_KEYS.every((k) => r.conf.follow.includes(k))) continue;
      await this.saveRoom(r.file, { ...r.conf, follow: [...FOLLOW_KEYS] });
      n++;
    }
    return n;
  }
  /**
   * 설정 창을 닫은 뒤: 기본값을 따르는 채팅방 노트에 지금 기본값을 적어 두고(3.0 이하 키메라용),
   * '저장된 노트도 다시 나누기'면 모양이 안 맞는 채팅방을 알려 주고 고르면 다시 나눔
   */
  async afterRoomSettings() {
    const rooms = await this.rooms();
    for (const r of rooms) {
      if (r.conf.follow.some((k) => r.conf[k] !== r.eff[k])) await this.saveRoom(r.file, r.conf);
    }
    if (this.settings.kakaoResplit !== "resplit" || this.resplitAsking) return;
    await this.offerResplit(rooms);
  }
  /** 모양이 안 맞는 채팅방을 알려 주고 고르면 다시 나눔. 그런 채팅방이 없으면 false */
  async offerResplit(rooms) {
    const list = (rooms ?? await this.rooms()).map((r) => ({ r, move: this.resplitTargets(r).move })).filter((x) => x.move.length);
    if (!list.length) return false;
    this.resplitAsking = true;
    try {
      const ok = await confirmResplit(this.app, list.map(({ r, move }) => ({ name: r.conf.names[0] ?? (r.folder || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65"), unit: UNIT_LABEL[r.eff.unit], notes: move.length })));
      if (!ok) return true;
      for (const { r } of list) await this.resplitRoom(r);
    } finally {
      this.resplitAsking = false;
    }
    return true;
  }
  /** 채팅방의 카톡 노트 (안쪽 다른 채팅방 것 빼고) */
  roomNotes(room) {
    const prefix = room.folder ? room.folder + "/" : "";
    const files = this.app.vault.getMarkdownFiles();
    const deeper = files.filter(isRoomNote).map(folderOf).filter((r) => r !== room.folder && r.startsWith(prefix));
    return files.filter((f) => {
      if (prefix && !f.path.startsWith(prefix)) return false;
      if (isRoomNote(f) || deeper.some((r) => f.path.startsWith(r + "/"))) return false;
      const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
      return !!fm && noteKind(f.basename, fm) !== null;
    });
  }
  /**
   * 다시 나눌 노트(move)와 그대로 둘 노트(stay).
   * 저장 단위가 다르면 다시 나눔. 단위가 같으면 년·월 폴더 설정만 반대인 자리(가져오기가 만드는 모양)에 있을 때 옮김.
   * 직접 다른 곳에 정리해 둔 노트는 그대로 둠
   */
  resplitTargets(room) {
    const { unit, dateFolders } = room.eff;
    const move = [];
    const stay = [];
    for (const f of this.roomNotes(room)) {
      const fm = this.app.metadataCache.getFileCache(f).frontmatter;
      const kind = noteKind(f.basename, fm);
      const day = kind === "day" ? titleDate(f.basename) : null;
      if (kind !== unit) {
        if (kind !== "day" || day) move.push(f);
        else stay.push(f);
        continue;
      }
      const key = kind === "day" ? day : f.basename;
      const flipped = key !== null && f.path !== layoutPath(room.folder, unit, dateFolders, key) && f.path === layoutPath(room.folder, unit, !dateFolders, key);
      (flipped ? move : stay).push(f);
    }
    return { move, stay };
  }
  /** 채팅방 노트를 지금 저장 단위·년월 폴더 모양으로 다시 나눔. 링크(책갈피·답장)는 새 노트로 고침 */
  async resplitRoom(room) {
    const { unit, dateFolders } = room.eff;
    const { move, stay } = this.resplitTargets(room);
    if (!move.length) return false;
    const label = room.conf.names[0] ?? (room.folder || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65");
    const moveSet = new Set(move.map((f) => f.path));
    const stayAt = new Map(stay.map((f) => [f.path, f]));
    const buckets = /* @__PURE__ */ new Map();
    const bucket = (path) => {
      let b = buckets.get(path);
      if (!b) buckets.set(path, b = { days: /* @__PURE__ */ new Map(), links: [], inline: [], props: [] });
      return b;
    };
    const add = (path, parts, pieces) => {
      const b = bucket(path);
      for (const p of pieces) {
        const had = b.days.get(p.key);
        b.days.set(p.key, had ? mergePieces(had, p) : p);
      }
      b.links.push(...parts.links);
      b.inline.push(...parts.inline);
      b.props.push(parts.props);
    };
    const dayTarget = /* @__PURE__ */ new Map();
    const firstTarget = /* @__PURE__ */ new Map();
    const targetOf = (day) => layoutPath(room.folder, unit, dateFolders, unitKey(unit, day));
    const moved = [];
    for (const f of move) {
      const parts = splitNote(await this.app.vault.read(f), f.basename);
      if (!parts) continue;
      moved.push(f);
      const by = /* @__PURE__ */ new Map();
      for (const p of parts.days) {
        const t = targetOf(p.key);
        dayTarget.set(p.key, t);
        by.set(t, [...by.get(t) ?? [], p]);
      }
      firstTarget.set(f.path, targetOf(parts.days[0].key));
      for (const [t, pieces] of by) add(t, parts, pieces);
    }
    for (const path of buckets.keys()) {
      const there = this.app.vault.getAbstractFileByPath(path);
      if (!there) continue;
      const ours = there instanceof import_obsidian3.TFile && stayAt.has(path);
      if (!ours && !moveSet.has(path)) {
        warn(`\uD0A4\uBA54\uB77C\uAC00 '${label}' \uCC44\uD305\uBC29\uC744 \uB2E4\uC2DC \uB098\uB204\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (${path} \uC790\uB9AC\uC5D0 \uB2E4\uB978 \uD30C\uC77C\uC774 \uC788\uC74C)`);
        return false;
      }
      if (ours) {
        const parts = splitNote(await this.app.vault.read(there), there.basename);
        if (parts) add(path, parts, parts.days);
      }
    }
    const linkMaps = /* @__PURE__ */ new Map();
    for (const f of this.app.vault.getMarkdownFiles()) {
      const cache2 = this.app.metadataCache.getFileCache(f);
      for (const l of [...cache2?.links ?? [], ...cache2?.embeds ?? []]) {
        const lp = l.link.replace(/#.*$/, "");
        const dest = this.app.metadataCache.getFirstLinkpathDest(lp, f.path);
        if (!dest || !moveSet.has(dest.path) || !firstTarget.has(dest.path)) continue;
        let m = linkMaps.get(f.path);
        if (!m) linkMaps.set(f.path, m = /* @__PURE__ */ new Map());
        m.set(lp, dest.path);
      }
    }
    const written = [];
    for (const [path, b] of [...buckets].sort(([a], [c]) => a.localeCompare(c))) {
      const days = [...b.days.values()].sort((x, y) => x.key.localeCompare(y.key));
      const text = buildNote(unit, days, b.links, b.inline, mergeProps(b.props));
      if (text === null) continue;
      const there = this.app.vault.getAbstractFileByPath(path);
      if (there instanceof import_obsidian3.TFile) {
        await this.app.vault.modify(there, text);
        written.push(there);
      } else {
        const i = path.lastIndexOf("/");
        if (i > 0) await this.ensureFolder(path.slice(0, i));
        await this.app.vault.create(path, text);
        const made = this.app.vault.getAbstractFileByPath(path);
        if (made instanceof import_obsidian3.TFile) written.push(made);
      }
    }
    const writtenPaths = new Set(written.map((f) => f.path));
    const trashed = moved.filter((f) => !writtenPaths.has(f.path)).map((f) => f.path);
    for (const f of moved) if (!writtenPaths.has(f.path)) await this.app.fileManager.trashFile(f);
    await this.dropEmptyDateFolders(room.folder, trashed);
    await this.refreshIndexes([...trashed, ...writtenPaths]);
    const roomMap = /* @__PURE__ */ new Map();
    for (const f of moved) for (const [lp, old] of linkMaps.get(f.path) ?? []) roomMap.set(lp, old);
    const fix = async (file, map, own = false) => {
      if (!map.size && !own) return;
      await this.app.vault.process(file, (text) => relink(text, (h) => {
        if (own && h.path === "") {
          const day2 = subDate(h.sub);
          const path2 = day2 ? dayTarget.get(day2) : void 0;
          const target3 = path2 && path2 !== file.path ? this.app.vault.getAbstractFileByPath(path2) : null;
          if (!(target3 instanceof import_obsidian3.TFile)) return null;
          return (h.embed ? "!" : "") + this.app.fileManager.generateMarkdownLink(target3, file.path, h.sub, h.wiki ? h.alias ?? void 0 : h.alias || void 0);
        }
        const old = map.get(h.path);
        if (!old) return null;
        const day = subDate(h.sub);
        const path = day && dayTarget.get(day) || firstTarget.get(old);
        const target2 = path ? this.app.vault.getAbstractFileByPath(path) : null;
        if (!(target2 instanceof import_obsidian3.TFile)) return null;
        const oldBase = old.replace(/^.*\//, "").replace(/\.md$/, "");
        const alias = h.wiki ? h.alias ?? void 0 : h.alias && h.alias !== oldBase ? h.alias : void 0;
        return (h.embed ? "!" : "") + this.app.fileManager.generateMarkdownLink(target2, file.path, h.sub, alias);
      }));
    };
    for (const f of written) await fix(f, roomMap, true);
    let fixed = 0;
    for (const [path, map] of linkMaps) {
      if (moveSet.has(path)) continue;
      const f = this.app.vault.getAbstractFileByPath(path);
      if (f instanceof import_obsidian3.TFile) {
        await fix(f, map);
        fixed++;
      }
    }
    say(`\uD0A4\uBA54\uB77C\uAC00 '${label}' \uCC44\uD305\uBC29\uC744 ${UNIT_LABEL[unit]}\uB85C \uB2E4\uC2DC \uB098\uB234\uC2B5\uB2C8\uB2E4. (\uC61B \uB178\uD2B8 ${moved.length}\uAC1C \u2192 \uB178\uD2B8 ${written.length}\uAC1C${fixed ? `, \uB9C1\uD06C\uB97C \uACE0\uCE5C \uB178\uD2B8 ${fixed}\uAC1C` : ""})`);
    return true;
  }
  /**
   * 다시 나눈 뒤 옛 노트가 있던 년·월 폴더 중 빈 것은 휴지통으로.
   * 채팅방 폴더 바로 아래 년(2024)·월(2024.01) 폴더만 보고, 다른 파일이 하나라도 남은 폴더와 채팅방 폴더는 그대로 둠
   */
  async dropEmptyDateFolders(base, oldPaths) {
    const prefix = base ? base + "/" : "";
    const dirs = /* @__PURE__ */ new Set();
    for (const p of oldPaths) {
      if (!p.startsWith(prefix)) continue;
      const parts = p.slice(prefix.length).split("/").slice(0, -1);
      for (let i = 0; i < parts.length && DATE_FOLDER.test(parts[i]); i++) dirs.add(prefix + parts.slice(0, i + 1).join("/"));
    }
    await this.dropChimaeraFolders(dirs);
  }
  /**
   * 카톡을 지운 뒤 키메라가 만든 폴더 정리: 지운 노트 위로 이어진 년·월 폴더와 그 위 채팅방 폴더.
   * 키메라가 만든 것(채팅방 노트, 빈 폴더)만 남은 폴더는 휴지통으로. 지운 폴더 수
   */
  async dropKakaoFolders(deleted) {
    const dirs = /* @__PURE__ */ new Set();
    for (const p of deleted) {
      let dir = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
      while (dir && DATE_FOLDER.test(dir.slice(dir.lastIndexOf("/") + 1))) {
        dirs.add(dir);
        dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "";
      }
      if (dir && this.app.vault.getAbstractFileByPath(`${dir}/${ROOM_NOTE}.md`) instanceof import_obsidian3.TFile) dirs.add(dir);
    }
    return this.dropChimaeraFolders(dirs, true);
  }
  /**
   * 폴더들 중 비었거나(roomNote면 채팅방 노트만 남은) 것을 깊은 것부터 휴지통으로.
   * 숨은 파일까지 보고, 키메라가 만들지 않은 파일이 하나라도 있으면 그대로. 지운 폴더 수
   */
  async dropChimaeraFolders(dirs, roomNote = false) {
    const deepFirst = [...dirs].sort((a, b) => b.split("/").length - a.split("/").length || b.localeCompare(a));
    let n = 0;
    for (const dir of deepFirst) {
      const f = this.app.vault.getAbstractFileByPath(dir);
      if (!(f instanceof import_obsidian3.TFolder)) continue;
      const ls = await this.app.vault.adapter.list(dir).catch(() => null);
      if (!ls || ls.folders.length) continue;
      const room = `${dir}/${ROOM_NOTE}.md`;
      const idx = this.app.vault.getAbstractFileByPath(`${dir}/${f.name}.md`);
      const ourIdx = idx instanceof import_obsidian3.TFile && await this.isOurIndex(idx) ? idx : null;
      const left = ls.files.filter((p) => !OS_JUNK.has(p.slice(p.lastIndexOf("/") + 1)) && !(roomNote && p === room) && !(ourIdx && p === ourIdx.path));
      if (left.length) continue;
      const note = this.app.vault.getAbstractFileByPath(room);
      if (roomNote && note instanceof import_obsidian3.TFile) await this.app.fileManager.trashFile(note);
      if (ourIdx) await this.app.fileManager.trashFile(ourIdx);
      await this.app.fileManager.trashFile(f);
      n++;
    }
    return n;
  }
  /** 폴더 이름에 쓸 수 없는 문자 (모든 기기 공통 + 윈도우) */
  static badNameChars(name) {
    const bad = /* @__PURE__ */ new Set();
    for (const ch of name) if ('[]#^|*"\\/<>:?'.includes(ch)) bad.add(ch);
    if (name.trim().startsWith(".")) bad.add("\uB9E8 \uC55E\uC758 .");
    return [...bad];
  }
  async onload() {
    const saved = await this.loadData() ?? {};
    if (typeof saved.linkSourceFolders === "string") saved.linkSourceFolders = lines(saved.linkSourceFolders);
    if (typeof saved.linkTitleExcludes === "string") saved.linkTitleExcludes = [];
    if (!saved.linkSourceDeep && Array.isArray(saved.linkSourceFolders)) saved.linkSourceDeep = [...saved.linkSourceFolders];
    if (!saved.linkTargetFolders && saved.linkTargetFolder) {
      saved.linkTargetFolders = [saved.linkTargetFolder];
      saved.linkTargetDeep = [saved.linkTargetFolder];
    }
    delete saved.linkTargetFolder;
    delete saved.bubbleNotNames;
    delete saved.indexEnabled;
    if (saved.bubbleSpeakerColors && (typeof saved.bubbleSpeakerColors !== "object" || Array.isArray(saved.bubbleSpeakerColors))) delete saved.bubbleSpeakerColors;
    if (saved.bubbleMyOtherNames !== void 0 && !Array.isArray(saved.bubbleMyOtherNames)) delete saved.bubbleMyOtherNames;
    else if (saved.bubbleMyOtherNames) saved.bubbleMyOtherNames = saved.bubbleMyOtherNames.filter((x) => typeof x === "string" && x.trim());
    saved.bubbleLook = cleanLook(saved.bubbleLook);
    saved.savedLooks = cleanSavedLooks(saved.savedLooks);
    this.settings = Object.assign({}, DEFAULTS, saved);
    this.settingTab = new ChimaeraSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    const folderChanged = () => this.settingTab?.refresh();
    this.registerEvent(this.app.vault.on("create", (f) => {
      if (f instanceof import_obsidian3.TFolder) folderChanged();
    }));
    this.registerEvent(this.app.vault.on("delete", (f) => {
      const gone = f instanceof import_obsidian3.TFolder ? outside(f.path) : (p) => p !== f.path;
      let dirty = this.keepPathPicks(gone);
      if (f instanceof import_obsidian3.TFolder) {
        if (this.keepFolderPicks(gone)) dirty = true;
        folderChanged();
      }
      if (dirty) void this.saveSettings();
    }));
    (0, import_obsidian3.addIcon)(ICON_ID, ICON_SVG);
    this.addRibbonIcon(ICON_ID, "\uD0A4\uBA54\uB77C", () => new ChimaeraModal(this.app, this).open());
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (file instanceof import_obsidian3.TFile && this.isBookmarkNote(file)) {
          menu.addItem(
            (item) => item.setTitle("\uCC45\uAC08\uD53C \uC2DC\uAC04\uC21C\uC73C\uB85C \uC815\uB82C").setIcon("arrow-down-wide-narrow").onClick(() => void this.sortBookmarkNote(file))
          );
          return;
        }
        if (file instanceof import_obsidian3.TFolder && file.path === (this.settings.bookmarkFolder || "/")) {
          menu.addItem(
            (item) => item.setTitle("\uCC45\uAC08\uD53C \uBAA8\uB450 \uC2DC\uAC04\uC21C\uC73C\uB85C \uC815\uB82C").setIcon("arrow-down-wide-narrow").onClick(() => void this.sortAllBookmarks())
          );
        }
        if (!(file instanceof import_obsidian3.TFolder)) return;
        menu.addItem(
          (item) => item.setTitle("\uC774 \uD3F4\uB354\uC5D0 \uC778\uB371\uC2A4 \uB9CC\uB4E4\uAE30").setIcon("list").onClick(() => this.runIndex([file.path]))
        );
        menu.addItem(
          (item) => item.setTitle("\uC774 \uD3F4\uB354 \uC778\uB371\uC2A4 \uC9C0\uC6B0\uAE30").setIcon("trash").onClick(() => this.removeIndex([file.path]))
        );
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", async (file, oldPath) => {
        const s = this.settings;
        const log = s.inlineLog;
        let dirty = false;
        if (log[oldPath]) {
          log[file.path] = log[oldPath];
          delete log[oldPath];
          dirty = true;
        }
        if (file instanceof import_obsidian3.TFolder) {
          const move = (p) => p === oldPath ? file.path : p.startsWith(oldPath + "/") ? file.path + p.slice(oldPath.length) : p;
          s.linkSourceFolders = s.linkSourceFolders.map(move);
          s.indexFolders = s.indexFolders.map(move);
          s.indexDeep = s.indexDeep.map(move);
          s.linkTitleExcludes = s.linkTitleExcludes.map(move);
          s.linkTargetFolders = s.linkTargetFolders.map(move);
          s.linkSourceDeep = s.linkSourceDeep.map(move);
          s.linkTargetDeep = s.linkTargetDeep.map(move);
          s.linkSourceOff = s.linkSourceOff.map(move);
          s.linkTargetOff = s.linkTargetOff.map(move);
          s.indexOff = s.indexOff.map(move);
          s.linkCheckFolders = s.linkCheckFolders.map(move);
          s.linkCheckDeep = s.linkCheckDeep.map(move);
          s.linkCheckOff = s.linkCheckOff.map(move);
          s.kakaoDelFolders = s.kakaoDelFolders.map(move);
          s.kakaoDelDeep = s.kakaoDelDeep.map(move);
          s.kakaoDelOff = s.kakaoDelOff.map(move);
          s.searchFolders = s.searchFolders.map(move);
          s.searchDeep = s.searchDeep.map(move);
          s.searchOff = s.searchOff.map(move);
          s.bubbleFolders = s.bubbleFolders.map(move);
          s.bubbleDeep = s.bubbleDeep.map(move);
          s.bubbleOff = s.bubbleOff.map(move);
          s.kakaoOutputFolder = move(s.kakaoOutputFolder);
          s.bookmarkFolder = move(s.bookmarkFolder);
          for (const r of s.linkRenames) r.path = move(r.path);
          for (const k of Object.keys(log)) {
            const nk = move(k);
            if (nk !== k) {
              log[nk] = log[k];
              delete log[k];
            }
          }
          dirty = true;
          this.settingTab?.refresh();
        }
        if (file instanceof import_obsidian3.TFile && file.extension === "md") {
          const i = s.linkTitleExcludes.indexOf(oldPath);
          if (i !== -1) {
            s.linkTitleExcludes[i] = file.path;
            dirty = true;
          }
          const prev = s.linkRenames.find((r) => r.path === oldPath);
          if (prev) {
            prev.path = file.path;
            dirty = true;
          }
          if (this.inEffective(file, s.linkSourceFolders, s.linkSourceDeep, s.linkSourceOff)) {
            const oldBase = oldPath.replace(/^.*\//, "").replace(/\.md$/, "");
            const oldLinks = [oldBase, oldPath.replace(/\.md$/, "")];
            if (prev) prev.from.push(...oldLinks.filter((l) => !prev.from.includes(l)));
            else s.linkRenames.push({ from: oldLinks, path: file.path });
            dirty = true;
          }
        }
        if (dirty) await this.saveSettings();
      })
    );
    this.addCommand({ id: "open-panel", name: "\uD0A4\uBA54\uB77C \uC5F4\uAE30", callback: () => new ChimaeraModal(this.app, this).open() });
    this.addCommand({ id: "link-characters", name: "\uBC31\uB9C1\uD06C \uAC78\uAE30", callback: () => this.runLinks() });
    this.addCommand({ id: "unlink-characters", name: "\uBC31\uB9C1\uD06C \uC9C0\uC6B0\uAE30", callback: () => this.removeLinks() });
    this.addCommand({ id: "make-index", name: "\uC778\uB371\uC2A4 \uB9CC\uB4E4\uAE30", callback: () => this.runIndex() });
    this.addCommand({ id: "remove-index", name: "\uC778\uB371\uC2A4 \uC9C0\uC6B0\uAE30", callback: () => this.removeIndex() });
    this.addCommand({ id: "import-kakao", name: "\uCC44\uD305 \uD30C\uC77C \uAC00\uC838\uC624\uAE30", callback: () => this.pickKakaoFile() });
    this.addCommand({ id: "open-search", name: "\uD0A4\uBA54\uB77C \uAC80\uC0C9", callback: () => this.openSearch() });
    this.addCommand({ id: "make-guide", name: "\uC0AC\uC6A9\uBC95 \uB178\uD2B8 \uB9CC\uB4E4\uAE30", callback: () => void this.makeGuide() });
    this.addCommand({
      id: "sort-bookmarks",
      name: "\uCC45\uAC08\uD53C \uC2DC\uAC04\uC21C\uC73C\uB85C \uC815\uB82C",
      checkCallback: (checking) => {
        const f = this.app.workspace.getActiveFile();
        const ok = !!f && this.isBookmarkNote(f);
        if (ok && !checking) void this.sortBookmarkNote(f);
        return ok;
      }
    });
    this.addCommand({ id: "sort-all-bookmarks", name: "\uCC45\uAC08\uD53C \uBAA8\uB450 \uC2DC\uAC04\uC21C\uC73C\uB85C \uC815\uB82C", callback: () => this.sortAllBookmarks() });
    this.addCommand({ id: "insert-reply", name: "\uB2F5\uC7A5 \uB123\uAE30 (\uBA54\uC2DC\uC9C0 \uACE0\uB974\uAE30)", editorCallback: (editor, ctx) => {
      if (ctx.file) void this.insertReply(editor, ctx.file.path);
    } });
    this.registerEvent(this.app.workspace.on("editor-menu", (menu, editor, info) => {
      if (!info.file || !this.isKakaoNote(info.file)) return;
      const path = info.file.path;
      menu.addItem((i) => i.setTitle("\uB2F5\uC7A5 \uB123\uAE30").setIcon("reply").onClick(() => void this.insertReply(editor, path)));
    }));
    this.addCommand({ id: "resplit-rooms", name: "\uC800\uC7A5 \uB2E8\uC704\uC5D0 \uB9DE\uAC8C \uCC44\uD305 \uB178\uD2B8 \uB2E4\uC2DC \uB098\uB204\uAE30", callback: async () => {
      if (!await this.offerResplit()) say("\uD0A4\uBA54\uB77C\uAC00 \uB2E4\uC2DC \uB098\uB20C \uCC44\uD305\uBC29\uC744 \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (\uBAA8\uB4E0 \uCC44\uD305\uBC29 \uB178\uD2B8\uAC00 \uC800\uC7A5 \uB2E8\uC704\uC5D0 \uB9DE\uC74C)");
    } });
    this.chatIndex = new ChatIndex(this.app, () => new Set(this.settings.chatNames), () => this.settings.bubbleMyName);
    this.registerView(SEARCH_VIEW, (leaf) => new ChimaeraSearchView(leaf, this));
    this.registerMarkdownPostProcessor(bubbleProcessor((path) => this.bubbleOptions(path)));
    this.registerMarkdownCodeBlockProcessor(EXAMPLE_LANG, exampleProcessor(() => ({
      myName: this.settings.bubbleMyName,
      myNames: this.myNames(),
      mineColor: this.chatColors().mine,
      otherColor: this.chatColors().other,
      speakerColors: this.settings.bubbleSpeakerColors,
      bgColor: this.chatColors().bg,
      lookKey: GLOBAL_LOOK,
      lookCls: this.settings.bubbleEnabled ? this.lookClassesOf(this.currentLook()) : []
    })));
    this.applyRoomNoteHiding();
    this.applyLook();
    this.app.workspace.onLayoutReady(() => this.refreshRoomLooks(true));
    this.registerEvent(this.app.metadataCache.on("changed", (f) => {
      if (isRoomNote(f)) this.refreshRoomLooks();
    }));
    this.registerEvent(this.app.vault.on("delete", (f) => {
      if (f instanceof import_obsidian3.TFile && isRoomNote(f)) this.refreshRoomLooks();
    }));
    this.registerEvent(this.app.vault.on("rename", (f) => {
      if (f instanceof import_obsidian3.TFile && isRoomNote(f)) this.refreshRoomLooks();
    }));
    this.registerEvent(this.app.vault.on("modify", (f) => {
      if (!this.themeFileLooks.has(f.path)) return;
      this.themeFileLooks.delete(f.path);
      this.refreshRoomLooks(true);
    }));
    const forget = (f) => {
      if (f instanceof import_obsidian3.TFile) this.chatIndex.forget(f.path);
    };
    this.registerEvent(this.app.vault.on("modify", forget));
    this.registerEvent(this.app.vault.on("delete", forget));
    this.registerEvent(this.app.vault.on("rename", (f, old) => {
      this.chatIndex.forget(old);
      forget(f);
    }));
    this.registerEvent(this.app.workspace.on("file-open", (f) => this.openReadingIfKakao(f)));
    this.register(watchBlockLinks(import_obsidian3.MarkdownView.prototype, (v, id) => {
      if (v instanceof import_obsidian3.MarkdownView) void this.followBlock(v, id);
    }));
    this.app.workspace.onLayoutReady?.(() => {
      const folderThere = (p) => this.app.vault.getAbstractFileByPath(p) instanceof import_obsidian3.TFolder;
      const picks = this.keepFolderPicks(folderThere);
      const paths = this.keepPathPicks((p) => this.app.vault.getAbstractFileByPath(p) !== null);
      if (picks || paths) void this.saveSettings();
      this.chatIndex.load().then(() => this.rerenderPreviews());
    });
  }
  /**
   * 폴더 고르기 칸 말고 경로 하나·노트 목록으로 남긴 설정에서 keep이 거짓인 경로를 뺌 (3.3.0). 바뀐 게 있으면 참.
   * 카톡 폴더를 만들 곳이 없어지면 볼트 맨 바깥(고르는 칸에 보이는 대로). 책갈피 폴더는 넣을 때 다시 만드니 그대로
   */
  keepPathPicks(keep) {
    const s = this.settings;
    let changed = false;
    const ex = s.linkTitleExcludes.filter(keep);
    if (ex.length !== s.linkTitleExcludes.length) {
      s.linkTitleExcludes = ex;
      changed = true;
    }
    if (s.kakaoOutputFolder && !keep(s.kakaoOutputFolder)) {
      s.kakaoOutputFolder = "";
      changed = true;
    }
    return changed;
  }
  /** 설정의 폴더 고르기 칸마다 keep이 거짓인 경로를 뺌. 바뀐 게 있으면 참 */
  keepFolderPicks(keep) {
    const s = this.settings;
    const picks = [
      ["linkSourceFolders", "linkSourceDeep", "linkSourceOff"],
      ["linkTargetFolders", "linkTargetDeep", "linkTargetOff"],
      ["linkCheckFolders", "linkCheckDeep", "linkCheckOff"],
      ["indexFolders", "indexDeep", "indexOff"],
      ["kakaoDelFolders", "kakaoDelDeep", "kakaoDelOff"],
      ["bubbleFolders", "bubbleDeep", "bubbleOff"],
      ["searchFolders", "searchDeep", "searchOff"]
    ];
    let changed = false;
    const rec = s;
    for (const [a, b, c] of picks) {
      const cur = { selected: rec[a] ?? [], deep: rec[b] ?? [], off: rec[c] ?? [] };
      const next = keepFolders(cur, keep);
      if (next.selected.length + next.deep.length + next.off.length === cur.selected.length + cur.deep.length + cur.off.length) continue;
      rec[a] = next.selected;
      rec[b] = next.deep;
      rec[c] = next.off;
      changed = true;
    }
    return changed;
  }
  /** 말풍선을 그릴 값. path를 주면 그 노트가 든 채팅방의 테마로 (3.5.0) */
  bubbleOptions(path) {
    const s = this.settings;
    if (!s.bubbleEnabled) return null;
    const { key, b } = this.lookFor(path);
    const c = lookColors(b.look, b.colors);
    return {
      myName: s.bubbleMyName,
      myNames: this.myNames(),
      mineColor: c.mine,
      otherColor: c.other,
      speakerColors: s.bubbleSpeakerColors,
      fontScale: b.scale,
      lookKey: key,
      lookCls: this.lookClassesOf(b),
      known: this.chatIndex.known,
      names: new Set(s.chatNames),
      inScope: (path2) => this.inBubbleScope(path2),
      onMenu: (x, y, id, sourcePath, text, line, idLine) => this.bubbleMenu(x, y, id, sourcePath, text, line, idLine),
      quote: (link, sourcePath) => this.quoteOf(link, sourcePath),
      openLink: (link, sourcePath) => {
        void this.replySource(link, sourcePath).then((hit) => {
          const t = replyTarget(link);
          if (hit) void this.app.workspace.openLinkText(`${hit.file.path.replace(/\.md$/, "")}#^${hit.id}`, sourcePath);
          else if (t) void this.app.workspace.openLinkText(`${t.path}#^${t.id}`, sourcePath);
        });
      }
    };
  }
  /** 답장 링크 → 원래 메시지 화자와 글자 (인용 상자용) */
  async quoteOf(link, sourcePath) {
    const hit = await this.replySource(link, sourcePath);
    return hit ? { speaker: hit.m.speaker, text: hit.m.lines.join(" ").replace(/\s+/g, " ").trim() } : null;
  }
  /**
   * 답장 링크가 가리키는 원래 메시지와 그 노트. 같은 노트 안 링크([[#^ID]])는 이 노트에서 찾음.
   * 링크의 노트에 없으면(저장 단위를 바꿔 다시 나눴거나 노트가 옮겨짐) 같은 채팅방 노트에서 블록 ID로 찾음. 그 날짜 노트부터
   */
  async replySource(link, sourcePath) {
    const t = replyTarget(link);
    if (!t) return null;
    const known = this.chatIndex.known;
    const names = new Set(this.settings.chatNames);
    const look = async (f) => {
      const m = findMessage(splitFrontmatter(await this.app.vault.cachedRead(f)).body.split("\n"), t.id, known, names);
      return m ? { file: f, id: t.id, m } : null;
    };
    const first = t.path ? this.app.metadataCache.getFirstLinkpathDest(t.path, sourcePath) : this.app.vault.getAbstractFileByPath(sourcePath);
    if (first instanceof import_obsidian3.TFile) {
      const hit = await look(first);
      if (hit) return hit;
    }
    const day = subDate("#^" + t.id);
    const near = (f) => day && day.startsWith(f.basename) ? 0 : 1;
    const rest = (await this.roomNotesOf(sourcePath)).filter((f) => f !== first).sort((a, b) => near(a) - near(b));
    for (const f of rest) {
      const hit = await look(f);
      if (hit) return hit;
    }
    return null;
  }
  /** 책갈피 폴더의 책갈피 전부 (답장 고르기용): 이름, 분류, 메시지가 있는 노트, 블록 ID */
  async bookmarkItems() {
    const dir = this.app.vault.getAbstractFileByPath(this.settings.bookmarkFolder || "/");
    if (!(dir instanceof import_obsidian3.TFolder)) return [];
    const out = [];
    for (const note of dir.children) {
      if (!(note instanceof import_obsidian3.TFile) || note.extension !== "md") continue;
      for (const line of (await this.app.vault.cachedRead(note)).split("\n")) {
        if (!isBookmarkLine(line)) continue;
        relink(line, (h) => {
          const id = /^#\^([A-Za-z0-9-]+)$/.exec(h.sub)?.[1];
          const file = id ? this.app.metadataCache.getFirstLinkpathDest(h.path, note.path) : null;
          if (id && file instanceof import_obsidian3.TFile && !out.some((o) => o.file === file && o.id === id && o.category === note.basename))
            out.push({ label: h.alias || file.basename, category: note.basename, file, id });
          return null;
        });
      }
    }
    return out;
  }
  /** 그 노트가 든 채팅방의 카톡 노트. 채팅방이 없으면 그 노트 하나 */
  async roomNotesOf(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    for (const room of (await this.rooms()).sort((a, b) => b.folder.length - a.folder.length)) {
      const notes = this.roomNotes(room);
      if (notes.some((n) => n.path === path)) return notes;
    }
    return f instanceof import_obsidian3.TFile ? [f] : [];
  }
  /**
   * 답장 고르기 목록: 그 채팅방 메시지 전부. 답장을 달 자리(line) 바로 앞 메시지부터 가까운 순, 그다음 뒤.
   * 책갈피에 넣은 메시지는 그 줄에 책갈피 이름·분류가 붙어 이름으로도 찾힘. 메시지를 못 찾은 책갈피는 맨 아래.
   * live: 편집 중인 그 노트의 지금 글 (저장 전이어도 줄 번호가 맞게)
   */
  async replyItems(sourcePath, line, live) {
    const notes = await this.roomNotesOf(sourcePath);
    const inRoom = new Set(notes.map((n) => n.path));
    const known = this.chatIndex.known;
    const names = new Set(this.settings.chatNames);
    const msgs = [];
    for (const n of notes) {
      const text = live !== void 0 && n.path === sourcePath ? live : await this.app.vault.cachedRead(n);
      msgs.push(...replyMessages(n.path, n.basename, text, known, names));
    }
    const keys = new Set(msgs.map((m) => m.path + "#" + m.id));
    const marks = (await this.bookmarkItems()).filter((b) => inRoom.has(b.file.path));
    const markOf = /* @__PURE__ */ new Map();
    for (const b of marks) {
      const k = b.file.path + "#" + b.id;
      const e = markOf.get(k) ?? { labels: [], cats: [] };
      if (!e.labels.includes(b.label)) e.labels.push(b.label);
      if (!e.cats.includes(b.category)) e.cats.push(b.category);
      markOf.set(k, e);
    }
    const files = new Map(notes.map((n) => [n.path, n]));
    const rest = orderReplies(msgs, line === null ? null : { path: sourcePath, line }).map((m) => {
      const mk = markOf.get(m.path + "#" + m.id);
      return { label: mk?.labels.join(", ") ?? "", category: mk?.cats.join(", ") ?? "", file: files.get(m.path), id: m.id, speaker: m.speaker, date: m.date, text: m.text };
    });
    const lost = marks.filter((b) => !keys.has(b.file.path + "#" + b.id)).map((b) => ({ ...b, speaker: null, date: "", text: "" }));
    return [...rest, ...lost];
  }
  /** 메시지를 골라 답장 링크 한 줄을 만듦. line: 답장을 다는 메시지 첫 줄(또는 커서 줄). 고르지 않으면 null */
  pickReply(sourcePath, line = null, live) {
    return this.replyItems(sourcePath, line, live).then((items) => new Promise((resolve) => {
      if (!items.length) {
        warn("\uD0A4\uBA54\uB77C\uAC00 \uC774 \uCC44\uD305\uBC29\uC5D0\uC11C \uB2F5\uC7A5\uC73C\uB85C \uACE0\uB97C \uBA54\uC2DC\uC9C0\uB97C \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (\uC608\uC804 \uBC84\uC804\uC73C\uB85C \uC800\uC7A5\uD55C \uB178\uD2B8\uBA74 \uC124\uC815 > \uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8 \uD0ED\uC758 '\uC5C5\uB370\uC774\uD2B8'\uB97C \uBA3C\uC800 \uB20C\uB7EC \uC8FC\uC2ED\uC2DC\uC624)");
        resolve(null);
        return;
      }
      new ReplyPicker(this.app, items, (it) => resolve(it ? this.app.fileManager.generateMarkdownLink(it.file, sourcePath, "#^" + it.id) : null)).open();
    }));
  }
  /** 편집 화면: 커서가 있는 줄 위에 답장 링크 (빈 줄이면 그 자리에).
   *  바로 윗줄 끝에 블록 ID(^…)가 있으면 빈 줄을 하나 두어, 링크가 윗 메시지 문단에 붙어 그 ID가 깨지지 않게 */
  async insertReply(editor, sourcePath) {
    const link = await this.pickReply(sourcePath, editor.getCursor().line, editor.getValue());
    if (!link) return;
    const line = editor.getCursor().line;
    const text = editor.getLine(line);
    const gap = line > 0 && endsWithBlockId(editor.getLine(line - 1)) ? "\n" : "";
    if (text.trim() === "") editor.replaceRange(gap + link, { line, ch: 0 }, { line, ch: text.length });
    else editor.replaceRange(gap + link + "\n", { line, ch: 0 });
  }
  /** 말풍선 메뉴의 답장 달기: 그 메시지 바로 위에 답장 링크 (이미 있으면 바꿈).
   *  말풍선의 줄 번호는 그릴 때 값이라, 그 위에 줄이 늘거나 줄었으면 어긋남 → 쓰기 직전에 블록 ID로 지금 자리를 다시 찾음 */
  async replyAt(sourcePath, line, id = null, idLine = -1) {
    const f = this.app.vault.getAbstractFileByPath(sourcePath);
    if (!(f instanceof import_obsidian3.TFile)) return;
    const link = await this.pickReply(sourcePath, line);
    if (!link) return;
    let lost = false;
    await this.app.vault.process(f, (old) => {
      const at = currentMessageLine(old.split("\n"), line, id, idLine);
      if (at < 0) {
        lost = true;
        return old;
      }
      return insertReplyLine(old, at, link);
    });
    if (lost) warn("\uB2F5\uC7A5\uD560 \uBA54\uC2DC\uC9C0 \uC790\uB9AC\uB97C \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. \uB178\uD2B8\uB97C \uB2E4\uC2DC \uC5F0 \uB4A4 \uD574 \uC8FC\uC2ED\uC2DC\uC624.");
  }
  /** 말풍선 우클릭·길게 누르기 메뉴 (2.2.0) */
  bubbleMenu(x, y, id, sourcePath, text = "", line = -1, idLine = -1) {
    const menu = new import_obsidian3.Menu();
    const sel = window.getSelection()?.toString() ?? "";
    if (sel) menu.addItem((i) => i.setTitle("\uBCF5\uC0AC").setIcon("copy").onClick(() => void navigator.clipboard.writeText(sel)));
    menu.addItem((i) => i.setTitle("\uCC45\uAC08\uD53C\uC5D0 \uB123\uAE30").setIcon("bookmark-plus").onClick(() => this.openBookmarkModal(id, sourcePath, text)));
    menu.addItem((i) => i.setTitle("\uCC45\uAC08\uD53C \uB9C1\uD06C \uBCF5\uC0AC").setIcon("bookmark").onClick(() => void this.copyBookmark(id, sourcePath)));
    if (line >= 0) menu.addItem((i) => i.setTitle("\uB2F5\uC7A5\uC73C\uB85C \uB9CC\uB4E4\uAE30").setIcon("reply").onClick(() => void this.replyAt(sourcePath, line, id, idLine)));
    menu.showAtPosition({ x, y });
  }
  /** 그 메시지 블록 링크([[노트#^ID]])를 클립보드에. 링크 모양은 옵시디언 설정(위키링크·경로) 그대로 */
  async copyBookmark(id, sourcePath) {
    if (!id) {
      warn("\uD0A4\uBA54\uB77C\uAC00 \uC774 \uB9D0\uD48D\uC120\uC744 \uBB3C \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. (\uC608\uC804 \uCC44\uD305 \uB178\uD2B8: \uC124\uC815 > \uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8 \uD0ED\uC758 '\uC5C5\uB370\uC774\uD2B8'\uB97C \uBA3C\uC800 \uB20C\uB7EC \uC8FC\uC2ED\uC2DC\uC624)");
      return;
    }
    const f = this.app.vault.getAbstractFileByPath(sourcePath);
    if (!(f instanceof import_obsidian3.TFile)) return;
    const link = this.app.fileManager.generateMarkdownLink(f, "", "#^" + id);
    await navigator.clipboard.writeText(link);
    say(`\uD0A4\uBA54\uB77C\uAC00 \uCC45\uAC08\uD53C\uB97C \uBB3C\uC5B4 \uC654\uC2B5\uB2C8\uB2E4. (${link} \uBCF5\uC0AC\uB428)`);
  }
  /** 책갈피 폴더의 분류 노트들 (이름순) */
  bookmarkCategories() {
    const dir = this.settings.bookmarkFolder;
    const f = this.app.vault.getAbstractFileByPath(dir || "/");
    if (!(f instanceof import_obsidian3.TFolder)) return [];
    return f.children.filter((c) => c instanceof import_obsidian3.TFile && c.extension === "md").map((c) => c.basename).sort((a, b) => a.localeCompare(b, "ko"));
  }
  /** 책갈피에 넣기 창 (2.3.0) */
  openBookmarkModal(id, sourcePath, text) {
    if (!id) {
      warn("\uD0A4\uBA54\uB77C\uAC00 \uC774 \uB9D0\uD48D\uC120\uC744 \uBB3C \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. (\uC608\uC804 \uCC44\uD305 \uB178\uD2B8: \uC124\uC815 > \uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8 \uD0ED\uC758 '\uC5C5\uB370\uC774\uD2B8'\uB97C \uBA3C\uC800 \uB20C\uB7EC \uC8FC\uC2ED\uC2DC\uC624)");
      return;
    }
    new BookmarkModal(this.app, this, id, sourcePath, text).open();
  }
  /**
   * 책갈피 폴더의 분류 노트에 그 메시지 링크 한 줄을 시간순 자리에 넣음. 분류 노트·폴더가 없으면 만듦.
   * name이 비면 메시지 첫 줄 앞부분. 넣었으면 "added", 이미 있으면 "dup", 분류 이름이 잘못됐으면 "bad"
   */
  async addBookmark(id, sourcePath, name, category, text = "") {
    const s = this.settings;
    const cat = category.trim();
    if (!cat) {
      warn("\uD0A4\uBA54\uB77C\uAC00 \uCC45\uAC08\uD53C\uB97C \uC5B4\uB514\uC5D0 \uBB3B\uC744\uC9C0 \uBAA8\uB985\uB2C8\uB2E4. (\uBD84\uB958 \uC774\uB984\uC744 \uC801\uC5B4 \uC8FC\uC2ED\uC2DC\uC624)");
      return "bad";
    }
    const bad = _Chimaera.badNameChars(cat);
    if (bad.length) {
      warn(`\uD0A4\uBA54\uB77C\uAC00 \uADF8 \uC774\uB984\uC73C\uB85C\uB294 \uCC45\uAC08\uD53C\uB97C \uBB3B\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. (\uBD84\uB958 \uC774\uB984\uC5D0 \uC4F8 \uC218 \uC5C6\uB294 \uBB38\uC790: ${bad.join(" ")})`);
      return "bad";
    }
    const src = this.app.vault.getAbstractFileByPath(sourcePath);
    if (!(src instanceof import_obsidian3.TFile)) return "bad";
    const label = cleanBookmarkName(name) || cleanBookmarkName(defaultBookmarkName(text)) || src.basename;
    const notePath = joinPath(s.bookmarkFolder, `${cat}.md`);
    const link = this.app.fileManager.generateMarkdownLink(src, notePath, "#^" + id, label);
    const line = `- ${link}`;
    if (s.bookmarkFolder) await this.ensureFolder(s.bookmarkFolder);
    const note = this.app.vault.getAbstractFileByPath(notePath);
    let added = true;
    if (note instanceof import_obsidian3.TFile) {
      await this.app.vault.process(note, (old) => {
        const r = addBookmarkLine(old, line);
        added = r.added;
        return r.text;
      });
    } else {
      await this.app.vault.create(notePath, line + "\n");
    }
    if (s.bookmarkLastCategory !== cat) {
      s.bookmarkLastCategory = cat;
      await this.saveSettings();
    }
    if (added) say(`\uD0A4\uBA54\uB77C\uAC00 \uCC45\uAC08\uD53C\uB97C '${cat}'\uC5D0 \uBB3B\uC5B4 \uB450\uC5C8\uC2B5\uB2C8\uB2E4. (${label})`);
    else say(`\uD0A4\uBA54\uB77C\uAC00 \uC774\uBBF8 '${cat}'\uC5D0 \uBB3B\uC5B4 \uB454 \uCC45\uAC08\uD53C\uC785\uB2C8\uB2E4. (\uADF8\uB300\uB85C \uB460)`);
    return added ? "added" : "dup";
  }
  /** 지금 연 분류 노트의 책갈피 줄을 시간순으로 다시 늘어놓기 */
  async sortBookmarkNote(f) {
    if (!f || f.extension !== "md") return;
    let moved = false;
    await this.app.vault.process(f, (old) => {
      const t = sortBookmarks(old);
      moved = t !== old;
      return t;
    });
    say(moved ? "\uD0A4\uBA54\uB77C\uAC00 \uCC45\uAC08\uD53C\uB97C \uC2DC\uAC04\uC21C\uC73C\uB85C \uB2E4\uC2DC \uBB3B\uC5C8\uC2B5\uB2C8\uB2E4." : "\uD0A4\uBA54\uB77C\uAC00 \uC62E\uAE38 \uCC45\uAC08\uD53C\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4. (\uC774\uBBF8 \uC2DC\uAC04\uC21C)");
  }
  /** 책갈피 폴더 바로 안의 노트(= 분류 노트)인지 */
  isBookmarkNote(f) {
    return f.extension === "md" && (f.parent?.path ?? "/") === (this.settings.bookmarkFolder || "/");
  }
  /** 책갈피 폴더의 분류 노트 전부를 시간순으로 */
  async sortAllBookmarks() {
    const dir = this.app.vault.getAbstractFileByPath(this.settings.bookmarkFolder || "/");
    const notes = dir instanceof import_obsidian3.TFolder ? dir.children.filter((c) => c instanceof import_obsidian3.TFile && c.extension === "md") : [];
    if (!notes.length) {
      say("\uD0A4\uBA54\uB77C\uAC00 \uC815\uB82C\uD560 \uCC45\uAC08\uD53C\uB97C \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (\uCC45\uAC08\uD53C \uD3F4\uB354\uC5D0 \uBD84\uB958 \uB178\uD2B8 \uC5C6\uC74C)");
      return;
    }
    let moved = 0;
    for (const f of notes) {
      await this.app.vault.process(f, (old) => {
        const t = sortBookmarks(old);
        if (t !== old) moved++;
        return t;
      });
    }
    say(moved ? `\uD0A4\uBA54\uB77C\uAC00 \uCC45\uAC08\uD53C\uB97C \uC2DC\uAC04\uC21C\uC73C\uB85C \uB2E4\uC2DC \uBB3B\uC5C8\uC2B5\uB2C8\uB2E4. (\uBD84\uB958 ${moved}\uAC1C \uC815\uB82C)` : "\uD0A4\uBA54\uB77C\uAC00 \uC62E\uAE38 \uCC45\uAC08\uD53C\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4. (\uC774\uBBF8 \uC2DC\uAC04\uC21C)");
  }
  /** 말풍선을 보여 줄 폴더 안인지 (아무 폴더도 안 고르면 키메라 카톡 노트 전부) */
  inBubbleScope(path) {
    const s = this.settings;
    if (!s.bubbleFolders.length && !s.bubbleDeep.length) return true;
    const i = path.lastIndexOf("/");
    return folderIn(i === -1 ? "/" : path.slice(0, i), s.bubbleFolders, s.bubbleDeep, s.bubbleOff);
  }
  /** 읽기 모드 화면을 새로 그림 (말풍선 설정이 바뀌었을 때) */
  rerenderPreviews() {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const v = leaf.view;
      if (v instanceof import_obsidian3.MarkdownView) v.previewMode?.rerender(true);
    }
  }
  /** 키메라 카톡 노트인지 (옵시디언이 읽어 둔 속성, 없으면 검색 색인의 판정 = 1.0.0 옛 주석 표시도 포함) */
  isKakaoNote(f) {
    const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
    if (fm && (typeof fm["chimaera-count"] === "number" || Array.isArray(fm["chimaera-days"]))) return true;
    return this.chatIndex.isKakao(f.path) === true;
  }
  /** 카톡 노트를 열면 읽기 모드로. 같은 탭에서 같은 노트로 돌아올 때는 사용자가 고른 모드 그대로 */
  openReadingIfKakao(f) {
    if (!f || !this.settings.bubbleOpenReading) return;
    const view = this.app.workspace.getActiveViewOfType(import_obsidian3.MarkdownView);
    if (!view || view.file !== f) return;
    const leaf = view.leaf;
    if (this.readingDone.get(leaf) === f.path) return;
    this.readingDone.set(leaf, f.path);
    if (!this.isKakaoNote(f) || !this.inBubbleScope(f.path) || view.getMode() === "preview") return;
    const st = leaf.getViewState();
    leaf.setViewState({ ...st, state: { ...st.state, mode: "preview" } });
  }
  searchHistory() {
    if (!this.settings.searchHistory) return [];
    const v = this.app.loadLocalStorage?.(_Chimaera.SEARCH_HISTORY_KEY);
    const list = Array.isArray(v) ? v.filter((x) => typeof x === "string" && !!x.trim()) : [];
    return list.slice(0, this.settings.searchHistoryMax);
  }
  setSearchHistory(list) {
    this.app.saveLocalStorage?.(_Chimaera.SEARCH_HISTORY_KEY, list.length ? list : null);
    for (const leaf of this.app.workspace.getLeavesOfType(SEARCH_VIEW)) leaf.view.showHistory?.();
  }
  addSearchHistory(query) {
    if (!this.settings.searchHistory || !query.trim()) return;
    const next = pushHistory(this.searchHistory(), query, this.settings.searchHistoryMax);
    if (JSON.stringify(next) !== JSON.stringify(this.searchHistory())) this.setSearchHistory(next);
  }
  removeSearchHistory(query) {
    this.setSearchHistory(this.searchHistory().filter((x) => x !== query));
  }
  clearSearchHistory() {
    this.setSearchHistory([]);
  }
  /** 노트 경로 → 그 노트가 든 채팅방 이름 (방 이름이 없으면 채팅방 폴더 이름, 채팅방 밖이면 노트가 든 폴더 이름) */
  async roomLabels(paths) {
    const rooms = await this.rooms();
    const out = /* @__PURE__ */ new Map();
    for (const p of paths) {
      const r = rooms.filter((x) => x.folder === "" || p.startsWith(x.folder + "/")).sort((a, b) => b.folder.length - a.folder.length)[0];
      const dir = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
      const name = r ? r.conf.names[0] || r.folder.replace(/^.*\//, "") : dir.replace(/^.*\//, "");
      out.set(p, name || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65");
    }
    return out;
  }
  async openSearch() {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(SEARCH_VIEW)[0];
    if (!leaf) {
      leaf = ws.getRightLeaf(false) ?? ws.getLeaf("split");
      await leaf.setViewState({ type: SEARCH_VIEW, active: true });
    }
    ws.revealLeaf(leaf);
    leaf.view.focusInput?.();
  }
  /** 검색 결과 줄로 데려가기. 이미 열린 탭이 있으면 그 탭, 없으면 가운데 최근 탭 */
  async jumpTo(hit, query) {
    const ws = this.app.workspace;
    const file = this.app.vault.getAbstractFileByPath(hit.path);
    if (!(file instanceof import_obsidian3.TFile)) return;
    let leaf = ws.getLeavesOfType("markdown").find((l) => l.view.file?.path === hit.path && l.getRoot() === ws.rootSplit);
    const reuse = !!leaf;
    if (!leaf) {
      const recent = ws.getMostRecentLeaf(ws.rootSplit);
      leaf = recent && !recent.getViewState().pinned ? recent : ws.getLeaf("tab");
      const reading = this.settings.bubbleOpenReading && this.isKakaoNote(file) && this.inBubbleScope(file.path);
      if (reading) this.readingDone.set(leaf, file.path);
      await leaf.openFile(file, { active: true, state: reading ? { mode: "preview" } : void 0 });
    }
    ws.setActiveLeaf(leaf, { focus: true });
    if (reuse) ws.revealLeaf(leaf);
    const view = leaf.view;
    if (!(view instanceof import_obsidian3.MarkdownView)) return;
    const line = hit.line;
    if (view.getMode() === "source") {
      const ed = view.editor;
      const text = ed.getLine(line) ?? "";
      const re = tokenRegex(tokens(query));
      const m = re ? re.exec(text) : null;
      const from = { line, ch: m ? m.index : 0 };
      const to = { line, ch: m ? m.index + m[0].length : text.length };
      ed.setSelection(from, to);
      ed.scrollIntoView({ from, to }, true);
      return;
    }
    this.revealInPreview(view, line, () => view.previewMode.containerEl.querySelector(`[data-line="${line}"]`), String(hit.start));
  }
  /**
   * 블록 링크로 열린 카톡 노트: 읽기 모드면 그 말풍선까지 맞춤.
   * 키메라가 읽기 모드로 바꾸는 중이면 바뀔 때까지 잠깐 기다림. 편집 모드는 옵시디언이 알아서 맞춤
   */
  async followBlock(view, id) {
    const file = view.file;
    if (!file || !this.settings.bubbleEnabled || !this.isKakaoNote(file) || !this.inBubbleScope(file.path)) return;
    const line = this.app.metadataCache.getFileCache(file)?.blocks?.[id.toLowerCase()]?.position.start.line;
    if (typeof line !== "number") return;
    for (let i = 0; i < 10 && view.getMode() !== "preview" && this.settings.bubbleOpenReading; i++) await new Promise((r) => window.setTimeout(r, 80));
    if (view.getMode() !== "preview" || view.file !== file) return;
    const root = view.previewMode.containerEl;
    const find = () => root.querySelector(`.chimaera-bubble[data-block="${id}"]`) ?? root.querySelector(`[data-line="${line}"]`);
    const el = find();
    const bubble = el?.closest(".chimaera-bubble") ?? null;
    this.revealInPreview(view, line, find, bubble?.dataset.msg ?? null);
  }
  /** 읽기 모드에서 그 줄로 옮긴 뒤, 늦게 그려져 자리가 밀려도 가운데에 멈출 때까지 맞추고 말풍선을 잠깐 칠함 */
  revealInPreview(view, line, find, msg) {
    const root = view.previewMode.containerEl;
    if (!find()) view.setEphemeralState({ line });
    settleScroll(root, find, {
      nudge: () => view.setEphemeralState({ line }),
      done: (found) => {
        const el = found;
        const at = msg ?? el.closest(".chimaera-bubble")?.dataset.msg ?? null;
        const pieces = at ? Array.from(root.querySelectorAll(`.chimaera-bubble[data-msg="${at}"]`)) : [];
        const targets = pieces.length ? pieces : [el.closest(".chimaera-bubble") ?? el];
        for (const t of targets) {
          t.removeClass("chimaera-flash");
          void t.offsetWidth;
          t.addClass("chimaera-flash");
          window.setTimeout(() => t.removeClass("chimaera-flash"), 1600);
        }
      }
    });
  }
  /** 검색 범위에 드는 파일인지 (아무 폴더도 안 고르면 볼트 전체) */
  inSearchScope(f) {
    const s = this.settings;
    if (!s.searchFolders.length && !s.searchDeep.length) return true;
    return folderIn(f.parent?.path ?? "", s.searchFolders, s.searchDeep, s.searchOff);
  }
  folderTree(parent, expanded, opt) {
    return new FolderTree(this.app, parent, expanded, opt);
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  openSettings() {
    const setting = this.app.setting;
    setting?.open();
    setting?.openTabById(this.manifest.id);
  }
  closeSettings() {
    this.app.setting?.close();
  }
  /** 사용법 노트를 볼트 맨 위에 만들고 읽기 모드로 엶 (같은 이름이 있으면 번호, 있던 노트는 안 덮어씀) (3.0.0) */
  async makeGuide() {
    let path = `${GUIDE_NAME}.md`;
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = `${GUIDE_NAME} ${n}.md`;
    await this.app.vault.create(path, guideText());
    const file = this.app.vault.getAbstractFileByPath(path);
    this.closeSettings();
    if (file instanceof import_obsidian3.TFile) await this.app.workspace.getLeaf(true).openFile(file, { state: { mode: "preview" } });
    return path;
  }
  allFolders() {
    return this.app.vault.getAllLoadedFiles().filter((f) => f instanceof import_obsidian3.TFolder && f.path !== "/" && !f.path.split("/").some((p) => p.startsWith("."))).map((f) => f.path).sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
  }
  /** 헷갈림 없이 그 파일을 가리키는 링크 글자 (옵시디언 설정 따름) */
  linkTextFor(file, sourcePath = "") {
    return this.app.metadataCache.fileToLinktext(file, sourcePath, true);
  }
  // ── 공통 ───────────────────────────────────────────
  /** 체크한 폴더 + 하위까지 켠 폴더의 안쪽 폴더들 - 뺀 폴더 (실제로 있는 것만). 규칙은 folders.ts */
  effectiveFolders(selected, deep, off) {
    return new Set(this.allFolders().filter((f) => folderIn(f, selected, deep, off)));
  }
  inEffective(file, selected, deep, off) {
    return folderIn(file.parent?.path ?? "", selected, deep, off);
  }
  /** 고른 폴더들 안의 노트 (하위는 하위까지 켠 경우만) */
  notesIn(selected, deep, off) {
    const set = this.effectiveFolders(selected, deep, off);
    return this.app.vault.getMarkdownFiles().filter((f) => set.has(f.parent?.path ?? "") && !isRoomNote(f));
  }
  async ensureFolder(path) {
    if (path === "") return;
    let cur = "";
    for (const p of path.split("/")) {
      cur = cur ? `${cur}/${p}` : p;
      if (!this.app.vault.getAbstractFileByPath(cur)) await this.app.vault.createFolder(cur);
    }
  }
  async writeFile(path, content) {
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof import_obsidian3.TFile) await this.app.vault.modify(existing, content);
    else await this.app.vault.create(path, content);
  }
  // ── 1. 백링크 ──────────────────────────────────────
  /** 고른 인물 폴더 안 인물 파일들 (대상 폴더 안 파일은 제외) */
  characterFiles() {
    const s = this.settings;
    const targets = this.effectiveFolders(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff);
    return this.notesIn(s.linkSourceFolders, s.linkSourceDeep, s.linkSourceOff).filter((f) => !targets.has(f.parent?.path ?? "")).sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
  }
  collectCharacters() {
    const excludes = new Set(this.settings.linkTitleExcludes);
    const prop = this.settings.linkAliasProperty.trim();
    const chars = [];
    for (const file of this.characterFiles()) {
      const terms = [];
      if (!excludes.has(file.path)) terms.push(file.basename);
      const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
      const raw = prop ? fm?.[prop] : void 0;
      const aliases = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
      for (const a of aliases) {
        const t = String(a).trim();
        if (t && !terms.includes(t)) terms.push(t);
      }
      if (terms.length > 0) chars.push({ path: file.path, linkText: this.linkTextFor(file), name: file.basename, terms });
    }
    return chars;
  }
  async runLinks() {
    const s = this.settings;
    if (s.linkSourceFolders.length + s.linkSourceDeep.length === 0 || s.linkTargetFolders.length + s.linkTargetDeep.length === 0) {
      warn("\uD0A4\uBA54\uB77C\uB294 \uB2F9\uC2E0\uC744 \uC8FD\uC77C \uAC83\uC785\uB2C8\uB2E4. (\uB9C1\uD06C\uD560 \uB178\uD2B8/\uAE00 \uD3F4\uB354 \uBBF8\uC9C0\uC815)");
      this.openSettings();
      return;
    }
    const targetNotes = this.notesIn(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff);
    if (this.effectiveFolders(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff).size === 0) {
      warn(`\uD0A4\uBA54\uB77C\uAC00 \uB300\uC0C1 \uD3F4\uB354\uB97C \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (\uB9C1\uD06C\uB97C \uB2EC \uAE00 \uD3F4\uB354: ${[...s.linkTargetFolders, ...s.linkTargetDeep].join(", ")})`);
      return;
    }
    await this.applyRenames();
    const chars = this.collectCharacters();
    let changed = 0;
    for (const file of targetNotes) {
      const resolve = (lt) => this.app.metadataCache.getFirstLinkpathDest(lt, file.path)?.path ?? null;
      const legacy = s.inlineLog[file.path];
      let did = false;
      await this.app.vault.process(file, (data) => {
        let base = data;
        if (legacy) base = removeAll(base, legacy).text ?? base;
        const next = (s.linkMode === "inline" ? applyInline(base, chars, resolve) : applyBottom(base, chars)) ?? base;
        if (next === data) return data;
        did = true;
        return next;
      });
      if (legacy) delete s.inlineLog[file.path];
      if (did) changed++;
    }
    await this.saveSettings();
    say(
      changed ? `\uD0A4\uBA54\uB77C\uAC00 \uAE00 ${changed}\uAC1C\uC5D0 \uBC1C\uC790\uAD6D\uC744 \uB0A8\uACBC\uC2B5\uB2C8\uB2E4. (\uB178\uD2B8 ${chars.length}\uAC1C \uAE30\uC900, \uB9C1\uD06C \uAC74 \uAE00 ${changed}\uAC1C)` : "\uD0A4\uBA54\uB77C\uAC00 \uB0A8\uAE38 \uBC1C\uC790\uAD6D\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. (\uBC14\uB010 \uAE00 \uC5C6\uC74C)"
    );
  }
  /** 키메라가 건 링크만 지움 (볼트 전체에서 키메라 표시가 있는 글만) */
  async removeLinks() {
    const s = this.settings;
    let changed = 0;
    let missing = 0;
    await this.applyRenames();
    for (const file of this.app.vault.getMarkdownFiles()) {
      const legacy = s.inlineLog[file.path] ?? [];
      const cached = await this.app.vault.cachedRead(file);
      if (!legacy.length && !hasOurMarks(cached)) continue;
      let did = false;
      await this.app.vault.process(file, (data) => {
        const r = removeAll(data, legacy);
        missing += r.left;
        if (r.text === null) return data;
        if (r.text !== migrate(data)) did = true;
        return r.text;
      });
      if (did) changed++;
    }
    s.inlineLog = {};
    await this.saveSettings();
    say(
      `\uD0A4\uBA54\uB77C\uAC00 \uBC1C\uC790\uAD6D\uC744 \uD565\uC544 \uC9C0\uC6E0\uC2B5\uB2C8\uB2E4. (\uC815\uB9AC\uD55C \uAE00 ${changed}\uAC1C)` + (missing ? `
\uD0A4\uBA54\uB77C\uAC00 \uB2F9\uC2E0\uC758 \uBC1C\uC790\uAD6D\uC744 \uAD6C\uACBD\uD558\uACE0 \uC654\uC2B5\uB2C8\uB2E4. (\uC190\uC73C\uB85C \uACE0\uCCD0\uC838 \uBABB \uCC3E\uC740 \uB9C1\uD06C ${missing}\uAC1C)` : ""),
      missing ? 9e3 : 6e3
    );
  }
  /**
   * 적어 둔 인물 이름 바뀜을 글마다 남긴 기록(제자리·맨 아래 줄)에 반영.
   * 이름이 바뀐 직후가 아니라 걸기·지우기 직전에 해야 옵시디언의 링크 자동 고침이 끝난 뒤라 안전하고,
   * 링크 글자도 옵시디언이 본문에 써 넣는 모양(멍뭉)과 같게 나옴
   */
  async applyRenames() {
    const s = this.settings;
    if (s.linkRenames.length === 0) return;
    const jobs = [];
    for (const r of s.linkRenames) {
      const f = this.app.vault.getAbstractFileByPath(r.path);
      if (f instanceof import_obsidian3.TFile) jobs.push({ from: r.from, to: this.linkTextFor(f) });
    }
    if (jobs.length) {
      for (const note of this.app.vault.getMarkdownFiles()) {
        const t = await this.app.vault.cachedRead(note);
        if (!hasOurMarks(t)) continue;
        await this.app.vault.process(note, (d) => jobs.reduce((x, j) => renameInRecords(x, j.from, j.to) ?? x, d));
      }
    }
    s.linkRenames = [];
    await this.saveSettings();
  }
  // ── 2. 인덱스 ──────────────────────────────────────
  async runIndex(folders = this.indexTargets()) {
    if (folders.length === 0) {
      warn("\uD0A4\uBA54\uB77C\uAC00 \uC778\uB371\uC2A4 \uD3F4\uB354\uB97C \uBA39\uACE0 \uC2F6\uC5B4 \uD569\uB2C8\uB2E4. (\uC778\uB371\uC2A4 \uD3F4\uB354 \uBBF8\uC9C0\uC815)");
      this.openSettings();
      return;
    }
    let made = 0;
    const blocked = [];
    const depth = (p) => p.split("/").length;
    const ordered = [...folders].sort((a, b) => depth(b) - depth(a));
    for (const path of ordered) {
      const folder = this.app.vault.getAbstractFileByPath(path);
      if (!(folder instanceof import_obsidian3.TFolder)) continue;
      const r = await this.writeIndex(folder);
      if (r === "made") made++;
      else if (r === "blocked") blocked.push((0, import_obsidian3.normalizePath)(`${folder.path}/${folder.name}.md`));
    }
    let msg = made ? `\uD0A4\uBA54\uB77C\uAC00 \uD3F4\uB354 ${made}\uAC1C\uB97C \uB465\uC9C0\uC5D0 \uBCF4\uAD00\uD588\uC2B5\uB2C8\uB2E4. (\uC778\uB371\uC2A4 ${made}\uAC1C \uC0DD\uC131)` : "\uD0A4\uBA54\uB77C \uB465\uC9C0\uC5D0 \uB123\uC744 \uAC8C \uC5C6\uC2B5\uB2C8\uB2E4. (\uBE48 \uD3F4\uB354)";
    if (blocked.length) msg += `
\uD0A4\uBA54\uB77C\uB294 \uB0A8\uC758 \uB465\uC9C0\uB97C \uAC74\uB4DC\uB9AC\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. (\uAC19\uC740 \uC774\uB984 \uD30C\uC77C\uC774 \uC788\uC5B4 \uAC74\uB108\uB700: ${blocked.join(", ")})`;
    say(msg, blocked.length ? 12e3 : 6e3);
  }
  indexTargets() {
    return [...this.effectiveFolders(this.settings.indexFolders, this.settings.indexDeep, this.settings.indexOff)];
  }
  /** 키메라가 만든 인덱스인지 (표시가 있는지) */
  /** 폴더 하나의 인덱스(폴더이름.md)를 씀. 넣을 게 없으면 empty, 같은 이름의 남의 파일이 있으면 blocked */
  async writeIndex(folder) {
    const indexName = `${folder.name}.md`;
    const subfolders = folder.children.filter((c) => c instanceof import_obsidian3.TFolder && !c.name.startsWith(".")).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
    const notes = folder.children.filter((c) => c instanceof import_obsidian3.TFile && c.extension === "md" && c.name !== indexName && !isRoomNote(c)).sort((a, b) => a.basename.localeCompare(b.basename, "ko", { numeric: true }));
    if (subfolders.length === 0 && notes.length === 0) return "empty";
    const out = [`# ${folder.name}`, ""];
    if (subfolders.length) {
      out.push("## \u{1F4C1} \uD558\uC704 \uD3F4\uB354", "");
      for (const sf of subfolders) {
        const idx = this.app.vault.getAbstractFileByPath((0, import_obsidian3.normalizePath)(`${sf.path}/${sf.name}.md`));
        out.push(idx instanceof import_obsidian3.TFile ? `- [[${this.linkTextFor(idx, `${folder.path}/${indexName}`)}|\u{1F4C1} ${sf.name}]]` : `- \u{1F4C1} ${sf.name}`);
      }
      out.push("");
    }
    if (notes.length) {
      out.push("## \u{1F4C4} \uB178\uD2B8", "");
      for (const n of notes) {
        const lt = this.linkTextFor(n, `${folder.path}/${indexName}`);
        out.push(lt === n.basename ? `- [[${lt}]]` : `- [[${lt}|${n.basename}]]`);
      }
      out.push("");
    }
    const indexPath = (0, import_obsidian3.normalizePath)(`${folder.path}/${indexName}`);
    const existing = this.app.vault.getAbstractFileByPath(indexPath);
    if (existing instanceof import_obsidian3.TFile && !await this.isOurIndex(existing)) {
      return "blocked";
    }
    await this.writeFile(indexPath, setProps(out.join("\n").replace(/\s+$/, "") + "\n", { [P_INDEX]: true }));
    return "made";
  }
  /**
   * 키메라가 노트를 지우거나 옮긴 뒤, 그 위쪽 폴더에 키메라 인덱스가 이미 있으면 다시 씀 (3.3.0).
   * 인덱스가 없던 폴더에는 새로 만들지 않음. 넣을 게 없어진 인덱스는 휴지통으로. 알림 없음
   */
  async refreshIndexes(paths) {
    const dirs = /* @__PURE__ */ new Set();
    for (const p of paths) {
      let d = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
      while (d) {
        dirs.add(d);
        d = d.includes("/") ? d.slice(0, d.lastIndexOf("/")) : "";
      }
    }
    const deepFirst = [...dirs].sort((a, b) => b.split("/").length - a.split("/").length);
    for (const dir of deepFirst) {
      const folder = this.app.vault.getAbstractFileByPath(dir);
      if (!(folder instanceof import_obsidian3.TFolder)) continue;
      const idx = this.app.vault.getAbstractFileByPath((0, import_obsidian3.normalizePath)(`${dir}/${folder.name}.md`));
      if (!(idx instanceof import_obsidian3.TFile) || !await this.isOurIndex(idx)) continue;
      if (await this.writeIndex(folder) === "empty") await this.app.fileManager.trashFile(idx);
    }
  }
  async isOurIndex(file) {
    const text = await this.app.vault.cachedRead(file);
    return text.includes(OLD_INDEX_MARKER) || readProps(text)[P_INDEX] === true;
  }
  async removeIndex(folders = this.indexTargets()) {
    let removed = 0;
    for (const path of folders) {
      const folder = this.app.vault.getAbstractFileByPath(path);
      if (!(folder instanceof import_obsidian3.TFolder)) continue;
      const f = this.app.vault.getAbstractFileByPath((0, import_obsidian3.normalizePath)(`${folder.path}/${folder.name}.md`));
      if (f instanceof import_obsidian3.TFile && await this.isOurIndex(f)) {
        await this.app.fileManager.trashFile(f);
        removed++;
      }
    }
    say(`\uD0A4\uBA54\uB77C\uAC00 \uC778\uB371\uC2A4 ${removed}\uAC1C\uB97C \uBA39\uC5B4 \uCE58\uC6E0\uC2B5\uB2C8\uB2E4. (\uD734\uC9C0\uD1B5\uC73C\uB85C \uC774\uB3D9)`);
  }
  // ── 링크 없는 글 찾기 ──────────────────────────────
  /** 고른 폴더 안에서 나가는 위키링크가 하나도 없는 글 */
  unlinkedIn(selected, deep, off) {
    return this.notesIn(selected, deep, off).filter((f) => !this.app.metadataCache.getFileCache(f)?.links?.length).sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
  }
  showUnlinked() {
    const s = this.settings;
    if (s.linkCheckFolders.length + s.linkCheckDeep.length === 0) {
      warn("\uD0A4\uBA54\uB77C\uAC00 \uC0B4\uD3B4\uBCFC \uD3F4\uB354\uB97C \uBAA8\uB985\uB2C8\uB2E4. (\uB9C1\uD06C \uC5C6\uB294 \uAE00 \uCC3E\uC744 \uD3F4\uB354 \uBBF8\uC9C0\uC815)");
      return;
    }
    const files = this.unlinkedIn(s.linkCheckFolders, s.linkCheckDeep, s.linkCheckOff);
    if (files.length === 0) {
      say("\uD0A4\uBA54\uB77C\uAC00 \uB9C1\uD06C \uC5C6\uB294 \uAE00\uC744 \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (\uBAA8\uB4E0 \uAE00\uC5D0 \uB9C1\uD06C \uC788\uC74C)");
      return;
    }
    new FileListModal(this.app, this, `\uB9C1\uD06C \uC5C6\uB294 \uAE00 ${files.length}\uAC1C`, files).open();
  }
  // ── 키메라가 만든 카톡 지우기 ──────────────────────
  /** 고른 폴더 안의 키메라 카톡 파일 (위키링크를 걸어 둔 파일도 포함) */
  async kakaoFilesIn(selected, deep, off) {
    const out = [];
    for (const f of this.notesIn(selected, deep, off)) if (isKakaoFile(await this.app.vault.cachedRead(f))) out.push(f);
    return out;
  }
  async deleteKakao(files) {
    const paths = files.map((f) => f.path);
    for (const f of files) await this.app.fileManager.trashFile(f);
    const dirs = await this.dropKakaoFolders(paths);
    await this.refreshIndexes(paths);
    say(`\uD0A4\uBA54\uB77C\uAC00 \uCC44\uD305 \uB178\uD2B8 ${files.length}\uAC1C\uB97C \uD1A0\uD574 \uB0C8\uC2B5\uB2C8\uB2E4. (\uD734\uC9C0\uD1B5\uC73C\uB85C \uC774\uB3D9${dirs ? `, \uBE48 \uD3F4\uB354 ${dirs}\uAC1C\uB3C4` : ""})`);
  }
  async pickDeleteKakao() {
    const s = this.settings;
    if (s.kakaoDelFolders.length + s.kakaoDelDeep.length === 0) {
      warn("\uD0A4\uBA54\uB77C\uAC00 \uCE58\uC6B8 \uD3F4\uB354\uB97C \uBAA8\uB985\uB2C8\uB2E4. (\uC9C0\uC6B8 \uCC44\uD305 \uD3F4\uB354 \uBBF8\uC9C0\uC815)");
      return;
    }
    const files = await this.kakaoFilesIn(s.kakaoDelFolders, s.kakaoDelDeep, s.kakaoDelOff);
    if (files.length === 0) {
      say("\uD0A4\uBA54\uB77C\uAC00 \uCE58\uC6B8 \uCC44\uD305\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. (\uD0A4\uBA54\uB77C\uAC00 \uB9CC\uB4E0 \uCC44\uD305 \uB178\uD2B8 \uC5C6\uC74C)");
      return;
    }
    if (await confirmDelete(this.app, files.length)) await this.deleteKakao(files);
  }
  // ── 업데이트 ───────────────────────────────────────
  /**
   * 옛 버전이 남긴 것을 지금 형식으로 옮김. 여러 번 눌러도 됨(옮길 게 없으면 아무것도 안 바꿈).
   * 지금 하는 일: 1.0.0까지의 주석 표시 → 속성, 2.1까지의 카톡 노트 → 메시지 단위 블록(2.2.0),
   * 2.1까지의 카톡 폴더 → 채팅방(2.2.0).
   * 다음에 형식이 또 바뀌면 여기에 줄을 더함.
   */
  async runUpdate() {
    let moved = 0;
    let split = 0;
    let seen = 0;
    await this.applyRenames();
    await this.chatIndex.load();
    const known = this.chatIndex.known;
    const names = new Set(this.settings.chatNames);
    const guesses = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (++seen % 50 === 0) await sleep(0);
      const cur = await this.app.vault.cachedRead(file);
      const old = hasOldMarks(cur);
      const kakao = isKakaoFile(cur);
      if (!old && !kakao) continue;
      let didMove = false;
      let didSplit = false;
      await this.app.vault.process(file, (data) => {
        const m = migrate(data);
        didMove = m !== data;
        const b = isKakaoFile(m) ? toBlocks(m, titleDate(file.basename), known, names) : m;
        didSplit = b !== m;
        const g = guessRoom(file.path, readProps(b));
        if (g) guesses.push(g);
        return b;
      });
      if (didMove) moved++;
      if (didSplit) split++;
    }
    const rooms = await this.roomsFromOldNotes(guesses);
    const parts = [
      moved ? `\uC61B \uD45C\uC2DC\uB97C \uC18D\uC131\uC73C\uB85C \uC62E\uAE34 \uD30C\uC77C ${moved}\uAC1C` : "",
      split ? `\uBA54\uC2DC\uC9C0 \uB2E8\uC704\uB85C \uB098\uB208 \uCC44\uD305 \uB178\uD2B8 ${split}\uAC1C` : "",
      rooms ? `\uCC44\uD305\uBC29\uC73C\uB85C \uAE30\uC5B5\uD55C \uD3F4\uB354 ${rooms}\uAC1C` : ""
    ].filter((x) => x);
    if (!parts.length) say("\uD0A4\uBA54\uB77C\uC5D0\uAC8C \uBE60\uC9C8 \uD138\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. (\uC62E\uAE38 \uC61B \uD45C\uC2DC \uC5C6\uC74C)");
    else if (rooms) say(`\uD0A4\uBA54\uB77C\uAC00 \uD138\uAC08\uC774\uB97C \uB9C8\uCCE4\uC2B5\uB2C8\uB2E4. (${parts.join(", ")})
\uCC44\uD305\uBC29\uC758 \uBC29 \uC774\uB984\uC740 \uB2E4\uC74C\uC5D0 \uCC44\uD305\uC744 \uAC00\uC838\uC62C \uB54C \uADF8 \uCC44\uD305\uBC29\uC744 \uD55C \uBC88 \uACE0\uB974\uBA74 \uAE30\uC5B5\uD569\uB2C8\uB2E4.`, 12e3);
    else say(`\uD0A4\uBA54\uB77C\uAC00 \uD138\uAC08\uC774\uB97C \uB9C8\uCCE4\uC2B5\uB2C8\uB2E4. (${parts.join(", ")})`);
  }
  // ── 3. 카톡 ────────────────────────────────────────
  pickKakaoFile() {
    new KakaoImportModal(this.app, this).open();
  }
  kakaoNameOk() {
    const bad = _Chimaera.badNameChars(this.settings.kakaoFolderName);
    if (bad.length) warn(nameWarning(bad));
    return bad.length === 0;
  }
  /** 채팅방 폴더 경로 검사 (칸마다) */
  folderOk(folder) {
    const bad = [...new Set(folder.split("/").flatMap((seg) => _Chimaera.badNameChars(seg)))];
    if (bad.length) warn(nameWarning(bad));
    return bad.length === 0;
  }
  /**
   * 고르거나 끌어다 놓은 파일 처리 (조금씩 잘라 읽음).
   * plan: 가져오기 창에서 고른 채팅방. 없으면 채팅 탭 설정 그대로 (채팅방 기억 안 함)
   */
  async importKakaoFile(file, plan) {
    if (plan ? !this.folderOk(plan.folder) : !this.kakaoNameOk()) return;
    try {
      const fmt = detectFormat(await file.slice(0, 65536).text());
      if (!fmt) {
        warn(UNKNOWN_FORMAT);
        return;
      }
      if (file.size > BIG_FILE && !await confirmBig(this.app, file)) return;
      if (plan) await this.rememberRoom(plan, fmt);
      await this.importKakaoLines(fmt, () => fileLines(file), file.name, plan);
    } catch (e) {
      console.error("[\uD0A4\uBA54\uB77C] \uCE74\uD1A1 \uAC00\uC838\uC624\uAE30 \uC2E4\uD328", e);
      warn("\uD0A4\uBA54\uB77C\uAC00 \uCC44\uD305 \uD30C\uC77C\uC744 \uD0C8\uCDE8\uB2F9\uD588\uC2B5\uB2C8\uB2E4. (\uCC44\uD305 \uAC00\uC838\uC624\uAE30 \uC2E4\uD328)");
    }
  }
  /** 글자 통째로 받는 쪽 (작은 파일·테스트용) */
  async importKakao(raw) {
    if (!this.kakaoNameOk()) return;
    const text = raw.replace(/^﻿/, "");
    const fmt = detectFormat(text.slice(0, 65536));
    if (!fmt) {
      warn(UNKNOWN_FORMAT);
      return;
    }
    await this.importKakaoLines(fmt, () => textLines(text), "");
  }
  async importKakaoLines(fmt, open2, label, plan) {
    const s = this.settings;
    const c = plan ? resolveRoom(plan.conf, this.defaultRoomConf()) : this.defaultRoomConf();
    const base = plan ? plan.folder : this.kakaoBase();
    const nameMap = /* @__PURE__ */ new Map();
    for (const l of lines(c.nameMap)) {
      const i = l.indexOf("=");
      if (i > 0) nameMap.set(l.slice(0, i).trim(), l.slice(i + 1).trim());
    }
    const opt = { showNames: c.showNames, nameMap, speakers: new Set(lines(c.speakers)) };
    let from = s.kakaoFrom ? s.kakaoFrom.replace(/-/g, ".") : "";
    const to = s.kakaoTo ? s.kakaoTo.replace(/-/g, ".") : "";
    const fromLast = plan?.fromLast && plan.fromLast > from ? plan.fromLast : null;
    if (fromLast) from = fromLast;
    const unit = c.unit;
    const folderFor = (y, m) => {
      if (!c.dateFolders) return base;
      const parts2 = [base, `${y}`];
      if (m !== void 0) parts2.push(monthKey(y, m));
      return parts2.filter((x) => x).join("/");
    };
    const at = async (folder, name) => {
      await this.ensureFolder(folder);
      return (0, import_obsidian3.normalizePath)(folder ? `${folder}/${name}.md` : `${name}.md`);
    };
    let cancelled = false;
    let days = 0;
    const frag = document.createDocumentFragment();
    const text = frag.createSpan({ text: `\uD0A4\uBA54\uB77C\uAC00 \uC5B8\uC5B4\uB97C \uBC30\uC6B0\uACE0 \uC788\uC2B5\uB2C8\uB2E4.${label ? ` (${label})` : ""}` });
    const countEl = frag.createDiv({ cls: "chimaera-progress", text: "\uC0BC\uD0AC \uC900\uBE44 \uC911" });
    const stopBtn = frag.createEl("button", { text: "\uADF8\uB9CC", cls: "chimaera-stop" });
    stopBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      cancelled = true;
      stopBtn.disabled = true;
      countEl.setText("\uC774\uBC88 \uB0A0\uAE4C\uC9C0\uB9CC \uC0BC\uD0A4\uACE0 \uBA48\uCDA5\uB2C8\uB2E4");
    });
    void text;
    const progress = new import_obsidian3.Notice(frag, 0);
    let lastPaint = 0;
    const paint = () => {
      const now = Date.now();
      if (cancelled || now - lastPaint < 200) return;
      lastPaint = now;
      countEl.setText(`${days}\uC77C\uC9F8 \uC0BC\uD0A4\uB294 \uC911`);
    };
    let added = 0;
    let extended = 0;
    let skipped = 0;
    let inRange = 0;
    const saved = /* @__PURE__ */ new Set();
    const writeDay = async (b) => {
      const path = await at(folderFor(b.year, b.month), b.key);
      const existing = this.app.vault.getAbstractFileByPath(path);
      if (existing instanceof import_obsidian3.TFile && s.kakaoConflict === "skip") {
        const r = mergeDayFile(await this.app.vault.read(existing), b, opt);
        if (r.text !== null) await this.app.vault.modify(existing, r.text);
        if (r.extended) extended++;
        else skipped++;
        return;
      }
      const content = buildDayFile(b, opt);
      if (content === null) return;
      await this.writeFile(path, content);
      added++;
    };
    const writeGroup = async (key, gb) => {
      const u = unit;
      const path = await at(u === "month" ? folderFor(gb[0].year) : base, key);
      const existing = this.app.vault.getAbstractFileByPath(path);
      if (existing instanceof import_obsidian3.TFile && s.kakaoConflict === "skip") {
        const r = mergePeriodFile(await this.app.vault.read(existing), gb, opt, u);
        added += r.added;
        extended += r.extended;
        skipped += r.skipped;
        if (r.text !== null) await this.app.vault.modify(existing, r.text);
        return;
      }
      const content = buildPeriodFile(gb, opt, u);
      if (content === null) return;
      await this.writeFile(path, content);
      added += gb.length;
    };
    const elsewhere = /* @__PURE__ */ new Map();
    if (plan?.room) {
      const room = { file: plan.room, folder: base, conf: c, eff: c };
      for (const f of this.roomNotes(room)) {
        const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
        for (const d of savedDays(f.basename, fm, titleDate)) {
          if (f.path !== layoutPath(base, unit, c.dateFolders, unitKey(unit, d))) elsewhere.set(d, f);
        }
      }
    }
    const writeElsewhere = async (f, b) => {
      const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
      const kind = fm ? noteKind(f.basename, fm) : null;
      const cur = await this.app.vault.read(f);
      if (kind === "day") {
        const r2 = mergeDayFile(cur, b, opt);
        if (r2.text !== null) await this.app.vault.modify(f, r2.text);
        if (r2.extended) extended++;
        else skipped++;
        return;
      }
      const r = mergePeriodFile(cur, [b], opt, kind === "year" ? "year" : "month");
      added += r.added;
      extended += r.extended;
      skipped += r.skipped;
      if (r.text !== null) await this.app.vault.modify(f, r.text);
    };
    let group = null;
    const flushDay = async (b) => {
      days++;
      const other = elsewhere.get(b.key);
      if (other) await writeElsewhere(other, b);
      else if (unit === "day") await writeDay(b);
      else {
        const key = unit === "month" ? monthKey(b.year, b.month) : `${b.year}`;
        if (group && group.key !== key) {
          await writeGroup(group.key, group.blocks);
          group = null;
        }
        if (!group) group = { key, blocks: [] };
        group.blocks.push(b);
      }
      paint();
      if (days % 10 === 0) await sleep(0);
    };
    try {
      const speakers = /* @__PURE__ */ new Set();
      if (fmt === "pc-ko" || fmt === "pc-en") {
        for await (const l of open2()) {
          if (cancelled) break;
          const sp = pcSpeaker(fmt, l);
          if (sp) speakers.add(sp);
        }
      }
      const reader = new KakaoReader(fmt, speakers);
      let day = null;
      const take = async (m) => {
        const key = dayKey(m.year, m.month, m.day);
        if (from && key < from || to && key > to) return;
        inRange++;
        if (opt.showNames && (opt.speakers.size === 0 || opt.speakers.has(m.sender))) saved.add(nameMap.get(m.sender) ?? m.sender);
        if (day && day.key !== key) {
          await flushDay(day);
          day = null;
        }
        if (!day) day = { key, year: m.year, month: m.month, day: m.day, msgs: [] };
        day.msgs.push(m);
      };
      for await (const l of open2()) {
        if (cancelled) break;
        const m = reader.feed(l);
        if (m) await take(m);
      }
      const last = reader.end();
      if (last && !cancelled) await take(last);
      if (day) await flushDay(day);
      if (group) await writeGroup(group.key, group.blocks);
    } finally {
      progress.hide();
    }
    const newNames = [...saved].filter((n) => !s.chatNames.includes(n));
    if (newNames.length) {
      const wasEmpty = s.chatNames.length === 0;
      s.chatNames = [...s.chatNames, ...newNames];
      await this.saveSettings();
      this.settingTab?.refresh();
      await this.chatIndex.load();
      this.rerenderPreviews();
      if (wasEmpty && this.chatIndex.candidates.some(([n]) => !s.chatNames.includes(n)))
        say("\uD0A4\uBA54\uB77C\uAC00 \uC774 \uB300\uD654\uC758 \uC774\uB984\uC744 \uC678\uC6E0\uC2B5\uB2C8\uB2E4. \uC608\uC804 \uCC44\uD305 \uB178\uD2B8\uC758 \uC774\uB984\uC740 \uC124\uC815 > \uB9D0\uD48D\uC120\xB7\uCC45\uAC08\uD53C\xB7\uAC80\uC0C9 \uD0ED\uC758 '\uC774\uB984'\uC5D0\uC11C \uACE8\uB77C \uC8FC\uC2ED\uC2DC\uC624.", 12e3);
    }
    if (inRange === 0 && !cancelled) {
      warn(fromLast ? `\uD0A4\uBA54\uB77C\uAC00 \uC0C8\uB85C \uC0BC\uD0AC \uB9D0\uC744 \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (\uB9C8\uC9C0\uB9C9\uC73C\uB85C \uC800\uC7A5\uD55C \uB0A0 ${fromLast} \uB4A4\uB85C \uC0C8 \uB300\uD654 \uC5C6\uC74C)` : "\uD0A4\uBA54\uB77C\uAC00 \uACE0\uB978 \uAE30\uAC04\uC5D0\uC11C \uC0BC\uD0AC \uB9D0\uC744 \uCC3E\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. (\uAE30\uAC04 \uC124\uC815 \uD655\uC778)");
      return;
    }
    const parts = [`\uC0C8\uB85C ${added}\uC77C\uCE58`];
    if (fromLast) parts.unshift(`${fromLast}\uBD80\uD130`);
    if (extended) parts.push(`\uC774\uC5B4 \uBD99\uC778 \uB0A0 ${extended}\uC77C`);
    if (skipped) parts.push(`\uC774\uBBF8 \uC788\uC5B4 \uAC74\uB108\uB6F4 \uB0A0 ${skipped}\uC77C`);
    if (cancelled) say(`\uD0A4\uBA54\uB77C\uAC00 \uC0BC\uD0A4\uB2E4 \uB9D0\uC558\uC2B5\uB2C8\uB2E4. (${parts.join(", ")}, \uAC19\uC740 \uD30C\uC77C\uC744 \uB2E4\uC2DC \uB123\uC73C\uBA74 \uC774\uC5B4\uC11C \uC0BC\uD0B5\uB2C8\uB2E4)`, 9e3);
    else say(`\uD0A4\uBA54\uB77C\uAC00 \uC5B8\uC5B4\uB97C... \uC0BC\uCF30\uC2B5\uB2C8\uB2E4! (${parts.join(", ")})`);
  }
};
// 채팅방 노트를 파일 탐색기에서 가릴지: 기기마다 (옵시디언 볼트별 localStorage, 동기화 안 됨). 기본은 가림
_Chimaera.HIDE_ROOMS_KEY = "chimaera-room-notes";
// ── 최근 검색어 (3.1.0): 기기마다 다른 게 자연스러워서 볼트 설정이 아니라 앱 저장소(loadLocalStorage)에 둠
_Chimaera.SEARCH_HISTORY_KEY = "chimaera-search-history";
var Chimaera = _Chimaera;
var ChimaeraModal = class extends import_obsidian3.Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    const { contentEl } = this;
    const pl = this.plugin;
    const s = pl.settings;
    contentEl.empty();
    this.modalEl.addClass("chimaera-modal");
    this.titleEl.setText("\uD0A4\uBA54\uB77C");
    const run = (fn) => () => {
      fn();
      this.close();
    };
    if (s.linkEnabled) {
      new import_obsidian3.Setting(contentEl).setName("\uBC31\uB9C1\uD06C").setDesc(`\uB9C1\uD06C\uB97C \uB2EC \uAE00 \uD3F4\uB354 ${pl.effectiveFolders(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff).size}\uAC1C`).addButton((b) => b.setButtonText("\uAC78\uAE30").setCta().onClick(run(() => pl.runLinks())));
    }
    new import_obsidian3.Setting(contentEl).setName("\uC778\uB371\uC2A4").setDesc(`\uB300\uC0C1 \uD3F4\uB354 ${pl.indexTargets().length}\uAC1C`).addButton((b) => b.setButtonText("\uB9CC\uB4E4\uAE30").setCta().onClick(run(() => pl.runIndex())));
    if (s.kakaoEnabled) {
      new import_obsidian3.Setting(contentEl).setName("\uCC44\uD305").setDesc("\uCE74\uD1A1\uC774\uB098 \uBC34\uB4DC\uC5D0\uC11C \uB0B4\uBCF4\uB0B8 txt \uD30C\uC77C\uC744 \uCC44\uD305\uBC29 \uD3F4\uB354\uC5D0 \uC800\uC7A5\uD569\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uAC00\uC838\uC624\uAE30").setCta().onClick(run(() => pl.pickKakaoFile())));
    }
    new import_obsidian3.Setting(contentEl).setName("\uAC80\uC0C9").setDesc("\uC624\uB978\uCABD \uC0AC\uC774\uB4DC\uBC14\uC5D0 \uAC80\uC0C9 \uCC3D\uC744 \uC5FD\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uC5F4\uAE30").setCta().onClick(run(() => pl.openSearch())));
    new import_obsidian3.Setting(contentEl).setName("\uC0AC\uC6A9\uBC95").setDesc("\uAE30\uB2A5\uB9C8\uB2E4 \uC4F0\uB294 \uBC95\uC774 \uB4E0 \uB178\uD2B8\uB97C \uBCFC\uD2B8 \uB9E8 \uC704\uC5D0 \uB9CC\uB4E4\uACE0 \uC5FD\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uB9CC\uB4E4\uAE30").onClick(run(() => void pl.makeGuide())));
    new import_obsidian3.Setting(contentEl).addButton(
      (b) => b.setButtonText("\uC124\uC815 \uC5F4\uAE30").onClick(() => {
        this.close();
        pl.openSettings();
      })
    );
  }
  onClose() {
    this.contentEl.empty();
  }
};
var NEW_CATEGORY = "\0new";
var keyboardEventsSeen = false;
function replyItemText(it) {
  const msg = [it.speaker ?? "", it.date ? shortDate(it.date) : "", (it.text ?? "").slice(0, 60)].filter((x) => x);
  return [...it.label ? [it.label, it.category] : [], ...msg].join(" \xB7 ");
}
function replyItemHay(it) {
  return [it.label, it.category, it.speaker ?? "", it.date ?? "", it.date ? shortDate(it.date) : "", it.text ?? ""].join("\n");
}
var ReplyPicker = class extends import_obsidian3.FuzzySuggestModal {
  constructor(app, items, done) {
    super(app);
    this.items = items;
    this.done = done;
    this.chosen = false;
    this.setPlaceholder("\uB2F5\uC7A5\uD560 \uBA54\uC2DC\uC9C0\uB97C \uD654\uC790\xB7\uB0A0\uC9DC\xB7\uB0B4\uC6A9\xB7\uCC45\uAC08\uD53C \uC774\uB984\uC73C\uB85C \uCC3E\uAE30 (\uAC00\uAE4C\uC6B4 \uBA54\uC2DC\uC9C0\uBD80\uD130)");
  }
  getItems() {
    return this.items;
  }
  getItemText(it) {
    return replyItemText(it);
  }
  // 키메라 검색과 같은 규칙으로 거르고, 옵시디언 점수로 다시 섞지 않고 가까운 순 그대로
  getSuggestions(query) {
    return filterInOrder(this.items, query, replyItemHay, replyItemText);
  }
  onChooseItem(it) {
    this.chosen = true;
    this.done(it);
  }
  onClose() {
    window.setTimeout(() => {
      if (!this.chosen) this.done(null);
    }, 0);
  }
};
var endsWithBlockId = (line) => splitBlockId(line).id !== null;
function insertReplyLine(text, line, link) {
  const lines2 = text.split("\n");
  if (line < 0 || line > lines2.length) return text;
  let at = line;
  if (line > 0 && replyTarget(lines2[line - 1])) {
    lines2[line - 1] = link;
    at = line - 1;
  } else lines2.splice(line, 0, link);
  if (at > 0 && endsWithBlockId(lines2[at - 1])) lines2.splice(at, 0, "");
  return lines2.join("\n");
}
function currentMessageLine(lines2, line, id, idLine) {
  let at = line;
  if (id && idLine >= 0) {
    let now = -1;
    lines2.forEach((l, j) => {
      if (splitBlockId(l).id === id && (now < 0 || Math.abs(j - idLine) < Math.abs(now - idLine))) now = j;
    });
    if (now < 0) return -1;
    at = line + (now - idLine);
  }
  const t = lines2[at];
  if (t === void 0 || t.trim() === "" || replyTarget(t)) return -1;
  return at;
}
var BookmarkModal = class extends import_obsidian3.Modal {
  constructor(app, plugin, id, sourcePath, text) {
    super(app);
    this.plugin = plugin;
    this.id = id;
    this.sourcePath = sourcePath;
    this.text = text;
    this.unfit = null;
  }
  onOpen() {
    const { contentEl } = this;
    const pl = this.plugin;
    const s = pl.settings;
    contentEl.empty();
    this.modalEl.addClass("chimaera-bookmark-modal");
    this.containerEl.addClass("chimaera-bookmark-container");
    this.titleEl.setText("\uCC45\uAC08\uD53C\uC5D0 \uB123\uAE30");
    this.fitKeyboard();
    const fallback = defaultBookmarkName(this.text);
    let name = "";
    new import_obsidian3.Setting(contentEl).setName("\uC774\uB984").setDesc("\uBE44\uC6CC \uB450\uBA74 \uBA54\uC2DC\uC9C0 \uCCAB \uC904 \uC55E\uBD80\uBD84\uC774 \uB4E4\uC5B4\uAC11\uB2C8\uB2E4.").addText((t) => {
      t.setPlaceholder(fallback || "\uCC45\uAC08\uD53C \uC774\uB984").onChange((v) => name = v);
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          void submit();
        }
      });
      window.setTimeout(() => t.inputEl.focus(), 0);
    });
    const cats = pl.bookmarkCategories();
    let picked = cats.includes(s.bookmarkLastCategory) ? s.bookmarkLastCategory : cats[0] ?? NEW_CATEGORY;
    let fresh = "";
    let newRow = null;
    let newInput = null;
    new import_obsidian3.Setting(contentEl).setName("\uBD84\uB958").setDesc(`\uCC45\uAC08\uD53C \uD3F4\uB354(${s.bookmarkFolder || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65"}) \uC548\uC758 \uB178\uD2B8\uC785\uB2C8\uB2E4. \uAC19\uC740 \uBD84\uB958\uB07C\uB9AC \uBA54\uC2DC\uC9C0 \uC2DC\uAC04\uC21C\uC73C\uB85C \uBAA8\uC785\uB2C8\uB2E4.`).addDropdown((d) => {
      for (const c of cats) d.addOption(c, c);
      d.addOption(NEW_CATEGORY, "\uC0C8 \uBD84\uB958 \uB9CC\uB4E4\uAE30\u2026");
      d.setValue(picked).onChange((v) => {
        picked = v;
        newRow?.settingEl.toggle(v === NEW_CATEGORY);
        if (v === NEW_CATEGORY) newInput?.focus();
      });
    });
    newRow = new import_obsidian3.Setting(contentEl).setName("\uC0C8 \uBD84\uB958 \uC774\uB984").addText((t) => {
      newInput = t.inputEl;
      t.setPlaceholder("\uC608: \uC6C3\uAE34 \uB9D0").onChange((v) => fresh = v);
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          void submit();
        }
      });
    });
    newRow.settingEl.toggle(picked === NEW_CATEGORY);
    let busy = false;
    const submit = async () => {
      if (busy) return;
      busy = true;
      const cat = picked === NEW_CATEGORY ? fresh : picked;
      const r = await pl.addBookmark(this.id, this.sourcePath, name, cat, this.text).catch((e) => {
        console.error(e);
        warn("\uD0A4\uBA54\uB77C\uAC00 \uCC45\uAC08\uD53C\uB97C \uB5A8\uC5B4\uB728\uB838\uC2B5\uB2C8\uB2E4. (\uCC45\uAC08\uD53C \uB123\uAE30 \uC2E4\uD328)");
        return "fail";
      });
      busy = false;
      if (r !== "bad") this.close();
    };
    new import_obsidian3.Setting(contentEl).addButton((b) => b.setButtonText("\uADF8\uB9CC\uB450\uAE30").onClick(() => this.close())).addButton((b) => b.setButtonText("\uB123\uAE30").setCta().onClick(() => void submit()));
  }
  /**
   * 폰 자판에 칸이 가려지지 않게: 자판이 올라와 있으면 창을 위로 옮기고 높이를 자판 뺀 화면에 맞춤(styles.css),
   * 커서가 간 칸을 보이는 곳으로 스크롤. 자판이 다 올라온 뒤에도 한 번 더.
   *
   * 자판이 올라왔는지는 셋 중 하나라도 맞으면 (2.4.1):
   * - 옵시디언 모바일 앱이 보내는 keyboardWillShow/keyboardWillHide (keyboardHeight 포함).
   *   앱은 자판이 올라와도 visualViewport를 안 줄이는 경우가 있어서 2.3.2의 높이 비교만으로는 못 알아챔
   * - 폰에서 이 창의 글자 칸에 커서가 있음. 위 이벤트를 아직 한 번도 못 받았을 때만 (이벤트가 안 오는 기기용).
   *   자판을 내려도 커서는 칸에 남으므로, 이벤트를 받는 기기에서 이걸 보면 창이 안 내려옴 (2.4.1 버그, 3.0.0에서 고침)
   * - 보이는 화면 높이가 그 방향(가로·세로)에서 본 가장 큰 높이보다 120px 넘게 줄었음 (모바일 브라우저처럼 줄여 주는 경우)
   * 블루투스 자판이거나 자판을 내리면 옵시디언 기본 자리.
   */
  fitKeyboard() {
    const vv = window.visualViewport;
    const tallest = {};
    let kbOpen = false;
    let kbHeight = 0;
    const reveal = () => {
      const a = document.activeElement;
      if (a instanceof HTMLElement && this.modalEl.contains(a)) a.scrollIntoView({ block: "nearest" });
    };
    const typing = () => {
      const a = document.activeElement;
      return document.body.hasClass("is-phone") && a instanceof HTMLInputElement && a.type === "text" && this.modalEl.contains(a);
    };
    const fit = () => {
      let seen = window.innerHeight;
      let shrink = 0;
      if (vv) {
        const side = window.screen.width > window.screen.height ? "wide" : "tall";
        tallest[side] = Math.max(tallest[side] ?? 0, vv.height, window.innerHeight);
        shrink = tallest[side] - vv.height;
        seen = vv.height;
        this.modalEl.style.setProperty("--chimaera-vv-top", `${vv.offsetTop}px`);
      }
      const room = kbHeight && shrink < kbHeight / 2 ? seen - kbHeight : seen;
      this.modalEl.style.setProperty("--chimaera-vv-h", `${Math.max(160, room)}px`);
      this.containerEl.toggleClass("is-keyboard", kbOpen || !keyboardEventsSeen && typing() || shrink > 120);
      reveal();
    };
    const onShow = (e) => {
      keyboardEventsSeen = true;
      kbOpen = true;
      kbHeight = Number(e.keyboardHeight) || 0;
      fit();
      window.setTimeout(reveal, 350);
    };
    const onHide = () => {
      keyboardEventsSeen = true;
      kbOpen = false;
      kbHeight = 0;
      fit();
    };
    const onFocus = () => {
      fit();
      window.setTimeout(reveal, 350);
    };
    const onBlur = () => window.setTimeout(fit, 0);
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    window.addEventListener("keyboardWillShow", onShow);
    window.addEventListener("keyboardWillHide", onHide);
    this.modalEl.addEventListener("focusin", onFocus);
    this.modalEl.addEventListener("focusout", onBlur);
    fit();
    this.unfit = () => {
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      window.removeEventListener("keyboardWillShow", onShow);
      window.removeEventListener("keyboardWillHide", onHide);
      this.modalEl.removeEventListener("focusin", onFocus);
      this.modalEl.removeEventListener("focusout", onBlur);
    };
  }
  onClose() {
    this.unfit?.();
    this.unfit = null;
    this.contentEl.empty();
  }
};
var FileListModal = class extends import_obsidian3.Modal {
  constructor(app, plugin, heading, files) {
    super(app);
    this.plugin = plugin;
    this.heading = heading;
    this.files = files;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.titleEl.setText(this.heading);
    const list = contentEl.createDiv({ cls: "chimaera-tree chimaera-file-list" });
    for (const f of this.files) {
      const row = list.createDiv({ cls: "chimaera-row" });
      const link = row.createEl("a", { text: f.basename, href: "#", cls: "chimaera-file-link" });
      link.addEventListener("click", (e) => {
        e.preventDefault();
        this.close();
        this.plugin.closeSettings();
        void this.app.workspace.getLeaf(false).openFile(f);
      });
      const dir = f.parent && f.parent.path !== "/" ? f.parent.path : "";
      if (dir) row.createSpan({ cls: "chimaera-badge", text: dir });
    }
  }
  onClose() {
    this.contentEl.empty();
  }
};
var UNIT_LABEL = { day: "\uC77C\uBCC4", month: "\uC6D4\uBCC4", year: "\uB144\uBCC4" };
var KakaoImportModal = class extends import_obsidian3.Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.roomName = null;
    // 파일 첫 줄에서 읽은 방 이름
    this.rooms = [];
    this.choice = "new";
    // 고른 채팅방 노트 경로, 또는 "new"
    this.newFolder = "";
    this.fromLast = true;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.titleEl.setText("\uCC44\uD305 \uAC00\uC838\uC624\uAE30");
    const s = this.plugin.settings;
    if (s.kakaoFrom || s.kakaoTo)
      contentEl.createEl("p", { text: `\uAE30\uAC04: ${s.kakaoFrom || "\uCC98\uC74C"} ~ ${s.kakaoTo || "\uB05D"}`, cls: "setting-item-description" });
    contentEl.createEl("p", {
      text: "\uC2DD\uC0AC \uC911\uC778 \uD0A4\uBA54\uB77C\uB97C \uBC29\uD574\uD558\uC9C0 \uB9C8\uC2ED\uC2DC\uC624. (\uC800\uC7A5\uC774 \uB05D\uB0A0 \uB54C\uAE4C\uC9C0 \uC635\uC2DC\uB514\uC5B8\uC744 \uCF1C \uB450\uC2ED\uC2DC\uC624)",
      cls: "chimaera-warning"
    });
    const take = async (file) => {
      if (!file) return;
      this.picked = file;
      drop.setText(file.name);
      await this.inspect(file);
      this.renderRoom();
      this.go?.setDisabled(false);
    };
    const drop = contentEl.createDiv({ cls: "chimaera-drop", text: "\uCE74\uD1A1\uC774\uB098 \uBC34\uB4DC\uC5D0\uC11C \uB0B4\uBCF4\uB0B8 txt \uD30C\uC77C\uC744 \uC5EC\uAE30\uB85C \uB04C\uC5B4\uB2E4 \uB193\uC73C\uC2ED\uC2DC\uC624." });
    const stop = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    drop.addEventListener("dragenter", (e) => {
      stop(e);
      drop.addClass("is-over");
    });
    drop.addEventListener("dragover", (e) => {
      stop(e);
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    });
    drop.addEventListener("dragleave", (e) => {
      stop(e);
      drop.removeClass("is-over");
    });
    drop.addEventListener("drop", (e) => {
      stop(e);
      drop.removeClass("is-over");
      void take(e.dataTransfer?.files?.[0]);
    });
    contentEl.createEl("p", { text: "\uB610\uB294 \uC544\uB798\uC5D0\uC11C \uC9C1\uC811 \uACE8\uB77C \uC8FC\uC2ED\uC2DC\uC624.", cls: "setting-item-description" });
    const input = contentEl.createEl("input", { type: "file", cls: "chimaera-file" });
    input.addEventListener("change", () => void take(input.files?.[0]));
    this.roomEl = contentEl.createDiv({ cls: "chimaera-room-pick" });
    new import_obsidian3.Setting(contentEl).addButton((b) => {
      this.go = b;
      b.setButtonText("\uAC00\uC838\uC624\uAE30").setCta().setDisabled(true).onClick(() => {
        if (!this.picked) return;
        const plan = this.plan();
        this.close();
        void this.plugin.importKakaoFile(this.picked, plan);
      });
    });
  }
  /** 파일 첫 줄(밴드는 파일 이름)에서 방 이름을 읽고, 기억한 채팅방 중 그 이름이 있는 방을 고름 */
  async inspect(file) {
    const pl = this.plugin;
    this.roomName = roomNameOf(await file.slice(0, 4096).text()) ?? bandRoomName(file.name);
    this.rooms = await pl.rooms();
    const name = this.roomName;
    const match = name ? this.rooms.find((r) => r.conf.names.includes(name)) : void 0;
    this.choice = match ? match.file.path : "new";
    this.newFolder = pl.newRoomFolder(name, this.rooms);
    this.fromLast = true;
  }
  room() {
    return this.rooms.find((r) => r.file.path === this.choice);
  }
  folder() {
    const r = this.room();
    return r ? r.folder : (0, import_obsidian3.normalizePath)(this.newFolder).replace(/^\/$/, "");
  }
  renderRoom() {
    const el = this.roomEl;
    el.empty();
    if (!this.picked) return;
    const name = this.roomName;
    el.createEl("p", {
      cls: "setting-item-description",
      text: name ? `\uC774 \uD30C\uC77C\uC758 \uBC29 \uC774\uB984: ${name}` : "\uC774 \uD30C\uC77C\uC5D0\uC11C \uBC29 \uC774\uB984\uC744 \uC77D\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4. \uC800\uC7A5\uD560 \uCC44\uD305\uBC29\uC744 \uC9C1\uC811 \uACE8\uB77C \uC8FC\uC2ED\uC2DC\uC624."
    });
    new import_obsidian3.Setting(el).setName("\uC800\uC7A5\uD560 \uCC44\uD305\uBC29").setDesc(this.rooms.length ? "\uD0A4\uBA54\uB77C\uAC00 \uAE30\uC5B5\uD558\uB294 \uCC44\uD305\uBC29\uC785\uB2C8\uB2E4. \uAC19\uC740 \uBC29\uC774\uB77C\uB3C4 \uB0B4\uBCF4\uB0B8 \uC0AC\uB78C\uC5D0 \uB530\uB77C \uBC29 \uC774\uB984\uC774 \uB2E4\uB97C \uC218 \uC788\uC73C\uB2C8, \uCC98\uC74C \uBCF4\uB294 \uC774\uB984\uC774\uBA74 \uC9C1\uC811 \uACE8\uB77C \uC8FC\uC2ED\uC2DC\uC624." : "\uC544\uC9C1 \uAE30\uC5B5\uD558\uB294 \uCC44\uD305\uBC29\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. \uC0C8 \uCC44\uD305\uBC29\uC73C\uB85C \uC800\uC7A5\uD558\uBA74 \uB2E4\uC74C\uBD80\uD130 \uC774 \uBC29 \uC774\uB984\uC744 \uC54C\uC544\uBD05\uB2C8\uB2E4.").addDropdown((d) => {
      for (const r of this.rooms) d.addOption(r.file.path, `${r.folder || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65"}${r.conf.names.length ? ` (${r.conf.names.join(", ")})` : ""}`);
      d.addOption("new", "\uC0C8 \uCC44\uD305\uBC29");
      d.setValue(this.choice).onChange((v) => {
        this.choice = v;
        this.renderRoom();
      });
    });
    const lastEl = createDiv();
    const room = this.room();
    if (room) {
      const lines2 = [`\uC800\uC7A5 \uC704\uCE58: ${room.folder || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65"} \xB7 ${UNIT_LABEL[room.eff.unit]}`];
      if (name && !room.conf.names.includes(name)) lines2.push(`'${name}'\uB3C4 \uC774 \uCC44\uD305\uBC29 \uC774\uB984\uC73C\uB85C \uAE30\uC5B5\uD569\uB2C8\uB2E4.`);
      for (const t of lines2) el.createEl("p", { cls: "setting-item-description", text: t });
    } else {
      new import_obsidian3.Setting(el).setName("\uD3F4\uB354").setDesc("\uC774 \uD3F4\uB354\uC5D0 \uC800\uC7A5\uD558\uACE0 \uC0C8 \uCC44\uD305\uBC29\uC73C\uB85C \uAE30\uC5B5\uD569\uB2C8\uB2E4. \uC5C6\uC73C\uBA74 \uB9CC\uB4ED\uB2C8\uB2E4. \uC800\uC7A5 \uC124\uC815\uC740 \uCC44\uD305 \uD0ED\uC758 '\uC0C8 \uCC44\uD305\uBC29 \uAE30\uBCF8\uAC12'\uC744 \uB530\uB974\uACE0, \uB098\uC911\uC5D0 \uC124\uC815 > \uCC44\uD305 > \uCC44\uD305\uBC29\uC5D0\uC11C \uBC14\uAFC0 \uC218 \uC788\uC2B5\uB2C8\uB2E4.").addText((t) => t.setPlaceholder("\uBE44\uC6B0\uBA74 \uBCFC\uD2B8 \uB9E8 \uBC14\uAE65").setValue(this.newFolder).onChange((v) => {
        this.newFolder = v.trim();
        this.renderLast(lastEl);
      }));
    }
    el.appendChild(lastEl);
    this.renderLast(lastEl);
  }
  /** 마지막으로 저장한 날부터 저장 (그 폴더에 저장된 날이 있을 때만) */
  renderLast(el) {
    el.empty();
    const last = this.plugin.lastSavedDay(this.folder());
    if (!last) return;
    new import_obsidian3.Setting(el).setName("\uB9C8\uC9C0\uB9C9\uC73C\uB85C \uC800\uC7A5\uD55C \uB0A0\uBD80\uD130 \uC800\uC7A5").setDesc(`\uB9C8\uC9C0\uB9C9\uC73C\uB85C \uC800\uC7A5\uD55C \uB0A0: ${last}. \uADF8\uB0A0\uBD80\uD130 \uC800\uC7A5\uD574\uC11C \uADF8\uB0A0 \uB098\uC911\uC5D0 \uC624\uAC04 \uB9D0\uB3C4 \uB354\uD569\uB2C8\uB2E4. \uB044\uBA74 \uCC98\uC74C\uBD80\uD130 \uBD05\uB2C8\uB2E4(\uC774\uBBF8 \uC800\uC7A5\uB41C \uB0A0\uC740 '\uC774\uBBF8 \uC800\uC7A5\uB41C \uB0A0\uC9DC' \uC124\uC815\uB300\uB85C).`).addToggle((t) => t.setValue(this.fromLast).onChange((v) => this.fromLast = v));
  }
  plan() {
    const pl = this.plugin;
    const folder = this.folder();
    const room = this.room() ?? this.rooms.find((r) => r.folder === folder);
    const conf = room ? room.conf : pl.defaultRoomConf();
    const last = pl.lastSavedDay(folder);
    const name = this.roomName;
    return {
      folder,
      conf,
      room: room?.file ?? null,
      addName: name && !conf.names.includes(name) ? name : null,
      fromLast: this.fromLast && last ? last : null
    };
  }
  onClose() {
    this.contentEl.empty();
  }
};
var FolderTree = class {
  constructor(app, parent, expanded, opt) {
    this.app = app;
    this.expanded = expanded;
    this.opt = opt;
    this.query = "";
    const wrap = parent.createDiv({ cls: "chimaera-tree" });
    const search = wrap.createEl("input", { type: "search", cls: "chimaera-search", attr: { placeholder: "\uD3F4\uB354 \uC774\uB984 \uCC3E\uAE30" } });
    search.addEventListener("input", () => {
      this.query = search.value.trim();
      this.render();
    });
    this.listEl = wrap.createDiv({ cls: "chimaera-tree-list" });
    this.render();
  }
  subfolders(f) {
    return f.children.filter((c) => c instanceof import_obsidian3.TFolder && !c.name.startsWith(".")).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  }
  /** 안쪽 폴더 전부 (몇 단계든) */
  innerFolders(f) {
    return this.subfolders(f).flatMap((c) => [c, ...this.innerFolders(c)]);
  }
  async save() {
    await this.opt.onChange(this.opt.selected, this.opt.deep, this.opt.off);
    this.render();
  }
  async apply(n) {
    this.opt.selected = n.selected;
    this.opt.deep = n.deep;
    this.opt.off = n.off;
    await this.save();
  }
  render() {
    this.listEl.empty();
    if (this.query) {
      const q = this.query.toLowerCase();
      const hits = this.app.vault.getAllLoadedFiles().filter((f) => f instanceof import_obsidian3.TFolder && f.path !== "/" && !f.path.split("/").some((p) => p.startsWith("."))).filter((f) => f.name.toLowerCase().includes(q)).sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
      if (hits.length === 0) this.listEl.createDiv({ cls: "chimaera-empty", text: "\uCC3E\uB294 \uD3F4\uB354\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." });
      for (const f of hits) this.row(f, 0, true);
      return;
    }
    const top = this.subfolders(this.app.vault.getRoot());
    if (this.opt.single !== void 0) this.rootRow();
    if (top.length === 0 && this.opt.single === void 0) this.listEl.createDiv({ cls: "chimaera-empty", text: "\uBCFC\uD2B8\uC5D0 \uD3F4\uB354\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." });
    for (const f of top) this.branch(f, 0);
  }
  /** 하나만 고르는 모드의 맨 위 줄 */
  rootRow() {
    const row = this.listEl.createDiv({ cls: "chimaera-row" });
    row.style.paddingLeft = "4px";
    row.createSpan({ cls: "chimaera-arrow" });
    const label = row.createEl("label", { cls: "chimaera-label" });
    const rb = label.createEl("input", { type: "radio" });
    rb.checked = this.opt.selected.length === 0 || this.opt.selected[0] === "";
    rb.onchange = async () => {
      this.opt.selected = [];
      await this.save();
    };
    label.createSpan({ text: this.opt.single });
  }
  branch(f, depth) {
    this.row(f, depth, false);
    if (this.expanded.has(f.path)) for (const c of this.subfolders(f)) this.branch(c, depth + 1);
  }
  row(f, depth, flat) {
    const o = this.opt;
    const kids = this.subfolders(f);
    const row = this.listEl.createDiv({ cls: "chimaera-row" });
    row.style.paddingLeft = `${depth * 18 + 4}px`;
    const arrow = row.createSpan({ cls: "chimaera-arrow" });
    if (kids.length && !flat) {
      const open2 = this.expanded.has(f.path);
      arrow.setText(open2 ? "\u25BE" : "\u25B8");
      arrow.addClass("is-clickable");
      arrow.onclick = () => {
        if (open2) this.expanded.delete(f.path);
        else this.expanded.add(f.path);
        this.render();
      };
    }
    const label = row.createEl("label", { cls: "chimaera-label" });
    if (o.single !== void 0) {
      const rb = label.createEl("input", { type: "radio" });
      rb.checked = o.selected[0] === f.path;
      rb.onchange = async () => {
        o.selected = [f.path];
        await this.save();
      };
      label.createSpan({ text: flat ? f.path : f.name });
      return;
    }
    const cur = { selected: o.selected, deep: o.deep, off: o.off };
    const isIn = (p) => folderIn(p, o.selected, o.deep, o.off);
    const from = o.off.includes(f.path) ? void 0 : inheritedFrom(f.path, o.deep, o.off);
    const cb = label.createEl("input", { type: "checkbox" });
    cb.checked = isIn(f.path);
    cb.onchange = () => this.apply(cb.checked ? checkFolder(f.path, kids.length > 0, cur) : uncheckFolder(f.path, cur));
    label.createSpan({ text: flat ? f.path : f.name });
    if (from !== void 0) label.setAttr("title", `'${from}'\uC758 \uD558\uC704\uAE4C\uC9C0\uC5D0 \uD3EC\uD568\uB418\uC5B4 \uC788\uC2B5\uB2C8\uB2E4.`);
    if (kids.length && !flat && !this.expanded.has(f.path)) {
      const inner = this.innerFolders(f);
      const on = inner.filter((c) => isIn(c.path)).length;
      const all = on === inner.length;
      if (all && o.deep.includes(f.path)) row.createSpan({ cls: "chimaera-badge", text: "\uC548\uCABD \uC804\uBD80" });
      else if (on && !(all && from !== void 0)) row.createSpan({ cls: "chimaera-badge", text: `\uC548\uCABD ${on}\uAC1C` });
    }
    if (kids.length) {
      const deepLabel = row.createEl("label", { cls: "chimaera-deep" });
      const dcb = deepLabel.createEl("input", { type: "checkbox" });
      const own = o.deep.includes(f.path);
      dcb.checked = own || from !== void 0;
      dcb.disabled = !own && from !== void 0;
      dcb.onchange = () => this.apply(setDeep(f.path, dcb.checked, cur));
      deepLabel.createSpan({ text: "\uD558\uC704\uAE4C\uC9C0" });
    }
  }
};
var ChimaeraSettingTab = class extends import_obsidian3.PluginSettingTab {
  // 펼쳐 둔 폴더 트리
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.expandedLink = /* @__PURE__ */ new Set();
    this.expandedIndex = /* @__PURE__ */ new Set();
    this.expandedTarget = /* @__PURE__ */ new Set();
    this.expandedKakao = /* @__PURE__ */ new Set();
    this.expandedCheck = /* @__PURE__ */ new Set();
    this.expandedKakaoDel = /* @__PURE__ */ new Set();
    this.expandedBubble = /* @__PURE__ */ new Set();
    this.expandedBookmark = /* @__PURE__ */ new Set();
    this.noteQuery = "";
    this.nameQuery = "";
    this.colorQuery = "";
    this.openTrees = /* @__PURE__ */ new Set();
    this.refreshTimer = 0;
    this.expandedRooms = /* @__PURE__ */ new Set();
    /** 직접 입력 글꼴 칸을 열어 둔 상태 (설정에 안 남김) */
    this.typingFont = false;
    /** 이번에 설정 화면을 연 동안 스니펫 글꼴을 읽었는지 */
    this.snippetsRead = false;
  }
  /** 설정 창을 닫을 때: 저장 단위가 바뀐 채팅방이 있으면 다시 나눌지 물어봄 */
  hide() {
    super.hide?.();
    this.snippetsRead = false;
    void this.plugin.afterRoomSettings();
  }
  /** 열려 있을 때만 다시 그리기 (스크롤 위치 유지) */
  refresh() {
    if (!this.containerEl?.isShown()) return;
    window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(() => {
      const top = this.containerEl.scrollTop;
      this.display();
      this.containerEl.scrollTop = top;
    }, 150);
  }
  /** 제목으로는 안 찾을 노트 목록 (검색 + 체크) */
  noteChecklist(parent) {
    const s = this.plugin.settings;
    const paint = this.fold(
      parent,
      "notes",
      () => s.linkTitleExcludes.length ? `\uB178\uD2B8 ${s.linkTitleExcludes.length}\uAC1C \uCCB4\uD06C\uD568` : "\uCCB4\uD06C\uD55C \uB178\uD2B8 \uC5C6\uC74C",
      (body) => this.noteChecklistBody(body, () => paint())
    );
  }
  noteChecklistBody(parent, onChange) {
    const pl = this.plugin;
    const s = pl.settings;
    const wrap = parent.createDiv({ cls: "chimaera-tree" });
    const files = pl.characterFiles();
    if (files.length === 0) {
      wrap.createDiv({ cls: "chimaera-empty", text: "\uB9C1\uD06C\uD560 \uB178\uD2B8 \uD3F4\uB354\uB97C \uBA3C\uC800 \uACE8\uB77C \uC8FC\uC2ED\uC2DC\uC624." });
      return;
    }
    const search = wrap.createEl("input", { type: "search", cls: "chimaera-search", attr: { placeholder: "\uB178\uD2B8 \uC774\uB984 \uCC3E\uAE30" } });
    search.value = this.noteQuery;
    const list = wrap.createDiv({ cls: "chimaera-tree-list" });
    const render = () => {
      list.empty();
      const q = this.noteQuery.toLowerCase();
      const shown = files.filter((f) => !q || f.basename.toLowerCase().includes(q)).sort((a, b) => Number(s.linkTitleExcludes.includes(b.path)) - Number(s.linkTitleExcludes.includes(a.path)));
      if (shown.length === 0) list.createDiv({ cls: "chimaera-empty", text: "\uCC3E\uB294 \uB178\uD2B8\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." });
      for (const f of shown) {
        const row = list.createDiv({ cls: "chimaera-row" });
        const label = row.createEl("label", { cls: "chimaera-label" });
        const cb = label.createEl("input", { type: "checkbox" });
        cb.checked = s.linkTitleExcludes.includes(f.path);
        cb.onchange = async () => {
          s.linkTitleExcludes = cb.checked ? [...s.linkTitleExcludes, f.path] : s.linkTitleExcludes.filter((x) => x !== f.path);
          await pl.saveSettings();
          onChange();
        };
        label.createSpan({ text: f.basename });
        const dir = f.parent && f.parent.path !== "/" ? f.parent.path : "";
        if (dir) row.createSpan({ cls: "chimaera-badge", text: dir });
      }
    };
    search.addEventListener("input", () => {
      this.noteQuery = search.value.trim();
      render();
    });
    render();
  }
  /** 사람마다 말풍선 색 (3.1.0): 이름 찾기 + 이름마다 색 고르기·되돌리기 */
  speakerColors(parent) {
    const s = this.plugin.settings;
    const count = () => Object.keys(s.bubbleSpeakerColors).length;
    const paint = this.fold(
      parent,
      "speaker-colors",
      () => count() ? `${count()}\uBA85 \uC0C9 \uC815\uD568` : "\uB530\uB85C \uC815\uD55C \uC0AC\uB78C \uC5C6\uC74C",
      (body) => this.speakerColorsBody(body, () => paint())
    );
  }
  speakerColorsBody(parent, onChange) {
    const pl = this.plugin;
    const s = pl.settings;
    const wrap = parent.createDiv({ cls: "chimaera-tree" });
    const search = wrap.createEl("input", { type: "search", cls: "chimaera-search", attr: { placeholder: "\uC774\uB984 \uCC3E\uAE30" } });
    search.value = this.colorQuery;
    const list = wrap.createDiv({ cls: "chimaera-tree-list" });
    const changed = async () => {
      await pl.saveSettings();
      pl.rerenderPreviews();
      onChange();
    };
    const render = () => {
      list.empty();
      const counts = new Map(pl.chatIndex.candidates);
      const colored = Object.keys(s.bubbleSpeakerColors);
      const pool = s.chatNames.length ? s.chatNames : [...counts.keys()];
      const me = pl.myNames();
      const all = [.../* @__PURE__ */ new Set([...colored, ...me, ...pool])];
      if (all.length === 0) {
        list.createDiv({ cls: "chimaera-empty", text: "\uCC44\uD305 \uB178\uD2B8\uB97C \uC77D\uB294 \uC911\uC774\uAC70\uB098, \uC544\uC9C1 \uCC44\uD305 \uB178\uD2B8\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." });
        return;
      }
      const q = this.colorQuery.toLowerCase();
      const shown = all.filter((n) => !q || n.toLowerCase().includes(q)).sort((a, b) => Number(colored.includes(b)) - Number(colored.includes(a)) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0)).slice(0, 100);
      if (shown.length === 0) list.createDiv({ cls: "chimaera-empty", text: "\uCC3E\uB294 \uC774\uB984\uC774 \uC5C6\uC2B5\uB2C8\uB2E4." });
      for (const n of shown) {
        const mine = me.has(n);
        const base = (mine ? s.bubbleMineColor : s.bubbleOtherColor) || themeHex(mine ? "--interactive-accent" : "--background-secondary-alt");
        const st = new import_obsidian3.Setting(list).setName(mine ? `${n} (\uB098)` : n).setDesc(s.bubbleSpeakerColors[n] ? "\uC9C1\uC811 \uACE0\uB978 \uC0C9" : mine ? "\uB0B4 \uB9D0\uD48D\uC120 \uC0C9" : "\uC0C1\uB300 \uB9D0\uD48D\uC120 \uC0C9");
        st.addColorPicker((c) => c.setValue(s.bubbleSpeakerColors[n] || base).onChange(async (v) => {
          s.bubbleSpeakerColors = { ...s.bubbleSpeakerColors, [n]: v };
          st.setDesc("\uC9C1\uC811 \uACE0\uB978 \uC0C9");
          await changed();
        }));
        st.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip(mine ? "\uB0B4 \uB9D0\uD48D\uC120 \uC0C9\uC73C\uB85C" : "\uC0C1\uB300 \uB9D0\uD48D\uC120 \uC0C9\uC73C\uB85C").onClick(async () => {
          const { [n]: _drop, ...rest } = s.bubbleSpeakerColors;
          s.bubbleSpeakerColors = rest;
          await changed();
          render();
        }));
      }
    };
    search.addEventListener("input", () => {
      this.colorQuery = search.value.trim();
      render();
    });
    render();
    if (pl.chatIndex.candidates.length === 0) pl.chatIndex.load().then(() => {
      if (pl.chatIndex.candidates.length) render();
    });
  }
  /** 말풍선·검색의 이름 목록 (검색 + 체크). 후보는 카톡 노트에 나온 "…: " */
  nameChecklist(parent) {
    const s = this.plugin.settings;
    const paint = this.fold(
      parent,
      "names",
      () => s.chatNames.length ? `\uC774\uB984 ${s.chatNames.length}\uAC1C \uCCB4\uD06C\uD568` : "\uCCB4\uD06C\uD55C \uC774\uB984 \uC5C6\uC74C (\uD0A4\uBA54\uB77C\uAC00 \uD310\uB2E8)",
      (body) => this.nameChecklistBody(body, () => paint())
    );
  }
  nameChecklistBody(parent, onChange) {
    const pl = this.plugin;
    const s = pl.settings;
    const wrap = parent.createDiv({ cls: "chimaera-tree" });
    const search = wrap.createEl("input", { type: "search", cls: "chimaera-search", attr: { placeholder: "\uC774\uB984 \uCC3E\uAE30" } });
    search.value = this.nameQuery;
    const list = wrap.createDiv({ cls: "chimaera-tree-list" });
    let timer = 0;
    const changed = async () => {
      await pl.saveSettings();
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        await pl.chatIndex.load();
        pl.rerenderPreviews();
        this.refresh();
      }, 700);
    };
    const render = () => {
      list.empty();
      const counts = new Map(pl.chatIndex.candidates);
      const all = [.../* @__PURE__ */ new Set([...s.chatNames, ...counts.keys()])];
      if (all.length === 0) {
        list.createDiv({ cls: "chimaera-empty", text: "\uCC44\uD305 \uB178\uD2B8\uB97C \uC77D\uB294 \uC911\uC774\uAC70\uB098, \uC544\uC9C1 \uCC44\uD305 \uB178\uD2B8\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." });
        return;
      }
      const q = this.nameQuery.toLowerCase();
      const shown = all.filter((n) => !q || n.toLowerCase().includes(q)).sort((a, b) => Number(s.chatNames.includes(b)) - Number(s.chatNames.includes(a)) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0)).slice(0, 300);
      if (shown.length === 0) list.createDiv({ cls: "chimaera-empty", text: "\uCC3E\uB294 \uC774\uB984\uC774 \uC5C6\uC2B5\uB2C8\uB2E4." });
      for (const n of shown) {
        const row = list.createDiv({ cls: "chimaera-row" });
        const label = row.createEl("label", { cls: "chimaera-label" });
        const cb = label.createEl("input", { type: "checkbox" });
        cb.checked = s.chatNames.includes(n);
        cb.onchange = async () => {
          s.chatNames = cb.checked ? [...s.chatNames, n] : s.chatNames.filter((x) => x !== n);
          onChange();
          await changed();
        };
        label.createSpan({ text: n });
        row.createSpan({ cls: "chimaera-badge", text: `${counts.get(n) ?? 0}\uC904` });
      }
    };
    search.addEventListener("input", () => {
      this.nameQuery = search.value.trim();
      render();
    });
    render();
    if (pl.chatIndex.candidates.length === 0) pl.chatIndex.load().then(() => {
      if (pl.chatIndex.candidates.length) render();
    });
  }
  /**
   * 접어 둔 칸: 평소엔 "▸ 요약" 한 줄, 누르면 펼침. 속은 처음 펼칠 때 그림.
   * 펼친 상태는 설정 화면을 다시 그려도 유지. 돌려주는 함수로 요약을 다시 씀
   */
  fold(parent, key, summary, build) {
    const box = parent.createDiv({ cls: "chimaera-fold" });
    const head = box.createDiv({ cls: "chimaera-fold-head" });
    const body = box.createDiv({ cls: "chimaera-fold-body" });
    const paint = () => head.setText(`${this.openTrees.has(key) ? "\u25BE" : "\u25B8"} ${summary()}`);
    let built = false;
    const show = () => {
      const open2 = this.openTrees.has(key);
      body.toggle(open2);
      if (open2 && !built) {
        built = true;
        build(body);
      }
      paint();
    };
    head.onclick = () => {
      if (this.openTrees.has(key)) this.openTrees.delete(key);
      else this.openTrees.add(key);
      show();
    };
    show();
    return paint;
  }
  /** 접어 둔 폴더 트리: "▸ 폴더 n개 고름" */
  tree(parent, key, expanded, opt) {
    const summary = () => {
      if (opt.single !== void 0) return opt.selected[0] ? opt.selected[0] : opt.single;
      const n = [.../* @__PURE__ */ new Set([...opt.selected, ...opt.deep])].filter((p) => this.app.vault.getAbstractFileByPath(p) instanceof import_obsidian3.TFolder).length;
      return n ? `\uD3F4\uB354 ${n}\uAC1C \uACE0\uB984` : "\uACE0\uB978 \uD3F4\uB354 \uC5C6\uC74C";
    };
    const paint = this.fold(parent, key, summary, (body) => {
      new FolderTree(this.app, body, expanded, {
        ...opt,
        onChange: async (sel, deep, off) => {
          opt.selected = sel;
          opt.deep = deep;
          opt.off = off;
          await opt.onChange(sel, deep, off);
          paint();
        }
      });
    });
  }
  display() {
    const { containerEl } = this;
    const pl = this.plugin;
    const s = pl.settings;
    const save = () => pl.saveSettings();
    containerEl.empty();
    containerEl.addClass("chimaera-settings");
    const tabs = [
      ["link", "\uBC31\uB9C1\uD06C"],
      ["index", "\uC778\uB371\uC2A4"],
      ["kakao", "\uCC44\uD305"],
      ["bubble", "\uB9D0\uD48D\uC120\xB7\uCC45\uAC08\uD53C\xB7\uAC80\uC0C9"],
      ["theme", "\uD14C\uB9C8"],
      ["delete", "\uC0AD\uC81C\xB7\uC5C5\uB370\uC774\uD2B8"]
    ];
    if (!tabs.some(([id]) => id === s.settingsTab)) s.settingsTab = "link";
    const bar = containerEl.createDiv({ cls: "chimaera-tabs" });
    for (const [id, label] of tabs) {
      const b = bar.createEl("button", { cls: "chimaera-tab", text: label });
      if (id === s.settingsTab) {
        b.addClass("is-active");
        window.requestAnimationFrame(() => {
          if (b.offsetLeft + b.offsetWidth > bar.clientWidth) bar.scrollLeft = b.offsetLeft + b.offsetWidth - bar.clientWidth;
        });
      }
      b.onclick = async () => {
        if (s.settingsTab === id) return;
        s.settingsTab = id;
        await save();
        this.display();
        containerEl.scrollTop = 0;
      };
    }
    const el = containerEl.createDiv({ cls: "chimaera-tab-body" });
    if (s.settingsTab === "link") this.linkTab(el, save);
    else if (s.settingsTab === "index") this.indexTab(el, save);
    else if (s.settingsTab === "kakao") this.kakaoTab(el, save);
    else if (s.settingsTab === "bubble") this.bubbleTab(el, save);
    else if (s.settingsTab === "theme") this.themeTab(el, save);
    else this.deleteTab(el, save);
  }
  linkTab(el, save) {
    const pl = this.plugin;
    const s = pl.settings;
    new import_obsidian3.Setting(el).setName("\uBC31\uB9C1\uD06C").setHeading().addButton((b) => b.setButtonText("\uBC31\uB9C1\uD06C \uAC78\uAE30").setCta().onClick(() => pl.runLinks()));
    new import_obsidian3.Setting(el).setName("\uC0AC\uC6A9").setDesc("\uB044\uBA74 \uB9AC\uBCF8 \uC2E4\uD589 \uCC3D\uC5D0\uC11C \uBC31\uB9C1\uD06C \uC904\uC774 \uBE60\uC9D1\uB2C8\uB2E4.").addToggle((t) => t.setValue(s.linkEnabled).onChange(async (v) => {
      s.linkEnabled = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uB9C1\uD06C\uD560 \uB178\uD2B8 \uD3F4\uB354").setDesc("\uC774 \uD3F4\uB354 \uC548 \uB178\uD2B8\uC758 \uC81C\uBAA9\uACFC \uBCC4\uBA85\uC744 \uAE00\uC5D0\uC11C \uCC3E\uC544 \uB9C1\uD06C\uB97C \uAC81\uB2C8\uB2E4. '\uD558\uC704\uAE4C\uC9C0'\uB97C \uCF1C\uBA74 \uC548\uCABD \uD3F4\uB354\uC758 \uB178\uD2B8\uB3C4 \uBAA8\uB450 \uD3EC\uD568\uD569\uB2C8\uB2E4.");
    this.tree(el, "linkSource", this.expandedLink, {
      selected: s.linkSourceFolders,
      deep: s.linkSourceDeep,
      off: s.linkSourceOff,
      onChange: async (sel, deep, off) => {
        s.linkSourceFolders = sel;
        s.linkSourceDeep = deep;
        s.linkSourceOff = off;
        await save();
        this.refreshSoon();
      }
    });
    new import_obsidian3.Setting(el).setName("\uB9C1\uD06C\uB97C \uB2EC \uAE00 \uD3F4\uB354").setDesc("\uB9C1\uD06C\uB97C \uB2EC\uC544 \uC904 \uAE00\uB4E4\uC774 \uC788\uB294 \uD3F4\uB354\uC785\uB2C8\uB2E4. '\uD558\uC704\uAE4C\uC9C0'\uB97C \uCF1C\uBA74 \uC548\uCABD \uD3F4\uB354\uC758 \uAE00\uB3C4 \uBAA8\uB450 \uD3EC\uD568\uD569\uB2C8\uB2E4.");
    this.tree(el, "linkTarget", this.expandedTarget, {
      selected: s.linkTargetFolders,
      deep: s.linkTargetDeep,
      off: s.linkTargetOff,
      onChange: async (sel, deep, off) => {
        s.linkTargetFolders = sel;
        s.linkTargetDeep = deep;
        s.linkTargetOff = off;
        await save();
      }
    });
    new import_obsidian3.Setting(el).setName("\uBCC4\uBA85 \uC18D\uC131 \uC774\uB984").setDesc("\uB178\uD2B8\uC5D0\uC11C \uBCC4\uBA85\uC744 \uC77D\uC744 \uC18D\uC131\uC785\uB2C8\uB2E4. \uBCF4\uD1B5\uC740 aliases \uADF8\uB300\uB85C \uB450\uC2DC\uBA74 \uB429\uB2C8\uB2E4.").addText((t) => t.setValue(s.linkAliasProperty).onChange(async (v) => {
      s.linkAliasProperty = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uC81C\uBAA9\uC73C\uB85C \uCC3E\uC9C0 \uC54A\uC744 \uB178\uD2B8").setDesc("\uC81C\uBAA9\uC774 \uD754\uD574\uC11C \uC544\uBB34 \uB370\uB098 \uAC78\uB9AC\uB294 \uB178\uD2B8\uB97C \uCCB4\uD06C\uD558\uBA74, \uADF8 \uB178\uD2B8\uB294 \uBCC4\uBA85\uC73C\uB85C\uB9CC \uCC3E\uC2B5\uB2C8\uB2E4.");
    this.noteChecklist(el);
    new import_obsidian3.Setting(el).setName("\uB9C1\uD06C \uBC29\uC2DD").setDesc("\uB9E8 \uC544\uB798 \uC904: \uAE00 \uB9E8 \uC544\uB798\uC5D0 \uB9C1\uD06C\uB97C \uD55C \uC904\uB85C \uBAA8\uC74D\uB2C8\uB2E4. \uC81C\uC790\uB9AC: \uAE00 \uC548\uC5D0\uC11C \uCC98\uC74C \uB098\uC628 \uC774\uB984\uC5D0 \uBC14\uB85C \uB9C1\uD06C\uB97C \uAC81\uB2C8\uB2E4.").addDropdown((d) => d.addOption("bottom", "\uB9E8 \uC544\uB798 \uC904").addOption("inline", "\uC81C\uC790\uB9AC").setValue(s.linkMode).onChange(async (v) => {
      s.linkMode = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uB9C1\uD06C \uC5C6\uB294 \uAE00 \uCC3E\uAE30").setHeading().addButton((b) => b.setButtonText("\uCC3E\uAE30").setCta().onClick(() => pl.showUnlinked()));
    el.createEl("p", {
      cls: "setting-item-description",
      text: "\uACE0\uB978 \uD3F4\uB354\uC5D0\uC11C \uB2E4\uB978 \uB178\uD2B8\uB85C \uAC00\uB294 \uB9C1\uD06C\uAC00 \uD558\uB098\uB3C4 \uC5C6\uB294 \uAE00\uC744 \uCC3E\uC544 \uBAA9\uB85D\uC73C\uB85C \uBCF4\uC5EC \uC90D\uB2C8\uB2E4. \uBAA9\uB85D\uC5D0\uC11C \uC774\uB984\uC744 \uB204\uB974\uBA74 \uADF8 \uAE00\uC774 \uC5F4\uB9BD\uB2C8\uB2E4."
    });
    this.tree(el, "linkCheck", this.expandedCheck, {
      selected: s.linkCheckFolders,
      deep: s.linkCheckDeep,
      off: s.linkCheckOff,
      onChange: async (sel, deep, off) => {
        s.linkCheckFolders = sel;
        s.linkCheckDeep = deep;
        s.linkCheckOff = off;
        await save();
      }
    });
  }
  indexTab(el, save) {
    const pl = this.plugin;
    const s = pl.settings;
    new import_obsidian3.Setting(el).setName("\uC778\uB371\uC2A4").setHeading().addButton((b) => b.setButtonText("\uC778\uB371\uC2A4 \uB9CC\uB4E4\uAE30").setCta().onClick(() => pl.runIndex()));
    new import_obsidian3.Setting(el).setName("\uC778\uB371\uC2A4\uB97C \uB9CC\uB4E4 \uD3F4\uB354").setDesc("\uCCB4\uD06C\uD55C \uD3F4\uB354\uC5D0 '\uD3F4\uB354 \uC774\uB984.md' \uC778\uB371\uC2A4\uB97C \uB9CC\uB4ED\uB2C8\uB2E4. '\uD558\uC704\uAE4C\uC9C0'\uB97C \uCF1C\uBA74 \uC548\uCABD \uD3F4\uB354 \uC804\uBD80\uC5D0\uB3C4 \uB9CC\uB4E4\uACE0, \uB098\uC911\uC5D0 \uC0DD\uAE30\uB294 \uD3F4\uB354\uB3C4 \uD3EC\uD568\uD569\uB2C8\uB2E4. \uD30C\uC77C \uD0D0\uC0C9\uAE30\uC5D0\uC11C \uD3F4\uB354\uB97C \uC6B0\uD074\uB9AD\uD574\uB3C4 \uB9CC\uB4E4 \uC218 \uC788\uC2B5\uB2C8\uB2E4.");
    this.tree(el, "index", this.expandedIndex, {
      selected: s.indexFolders,
      deep: s.indexDeep,
      off: s.indexOff,
      onChange: async (sel, deep, off) => {
        s.indexFolders = sel;
        s.indexDeep = deep;
        s.indexOff = off;
        await save();
      }
    });
  }
  kakaoTab(el, save) {
    const pl = this.plugin;
    const s = pl.settings;
    new import_obsidian3.Setting(el).setName("\uCC44\uD305").setHeading().addButton((b) => b.setButtonText("\uCC44\uD305 \uAC00\uC838\uC624\uAE30").setCta().onClick(() => {
      pl.closeSettings();
      pl.pickKakaoFile();
    }));
    new import_obsidian3.Setting(el).setName("\uC0AC\uC6A9").setDesc("\uB044\uBA74 \uB9AC\uBCF8 \uC2E4\uD589 \uCC3D\uC5D0\uC11C \uCC44\uD305 \uC904\uC774 \uBE60\uC9D1\uB2C8\uB2E4.").addToggle((t) => t.setValue(s.kakaoEnabled).onChange(async (v) => {
      s.kakaoEnabled = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uCC44\uD305\uBC29").setDesc("\uCC44\uD305\uBC29\uB9C8\uB2E4 \uADF8 \uD3F4\uB354\uC5D0 '\uD0A4\uBA54\uB77C \uCC44\uD305\uBC29' \uB178\uD2B8\uB97C \uB450\uACE0 \uBC29 \uC774\uB984\uACFC \uC800\uC7A5 \uC124\uC815\uC744 \uC801\uC5B4 \uB461\uB2C8\uB2E4. \uC774 \uB178\uD2B8\uB97C \uC9C0\uC6B0\uBA74 \uCC44\uD305\uBC29\uC744 \uC78A\uC2B5\uB2C8\uB2E4(\uCC44\uD305 \uB178\uD2B8\uB294 \uADF8\uB300\uB85C).").setHeading();
    new import_obsidian3.Setting(el).setName("\uD30C\uC77C \uD0D0\uC0C9\uAE30\uC5D0\uC11C \uCC44\uD305\uBC29 \uB178\uD2B8 \uC228\uAE30\uAE30").setDesc("'\uD0A4\uBA54\uB77C \uCC44\uD305\uBC29' \uB178\uD2B8\uB97C \uD30C\uC77C \uD0D0\uC0C9\uAE30\uC5D0\uC11C \uAC00\uB9BD\uB2C8\uB2E4. \uC774 \uAE30\uAE30\uC5D0\uB9CC \uC801\uC6A9\uB429\uB2C8\uB2E4.").addToggle((t) => t.setValue(pl.roomNotesHidden).onChange((v) => pl.setRoomNotesHidden(v)));
    const resplitDesc = () => s.kakaoResplit === "resplit" ? "\uC124\uC815 \uCC3D\uC744 \uB2EB\uC744 \uB54C \uC800\uC7A5 \uB2E8\uC704\uB098 \uB144\xB7\uC6D4 \uD3F4\uB354\uAC00 \uBC14\uB010 \uCC44\uD305\uBC29\uC744 \uC54C\uB824 \uC8FC\uACE0, \uACE0\uB974\uBA74 \uC800\uC7A5\uB41C \uB178\uD2B8\uB97C \uB2E4\uC2DC \uB098\uB215\uB2C8\uB2E4. \uCC45\uAC08\uD53C\uC640 \uB2F5\uC7A5 \uB9C1\uD06C\uB3C4 \uB530\uB77C \uACE0\uCE69\uB2C8\uB2E4." : "\uC800\uC7A5 \uB2E8\uC704\uB098 \uB144\xB7\uC6D4 \uD3F4\uB354\uB97C \uBC14\uAFD4\uB3C4 \uC800\uC7A5\uB41C \uB178\uD2B8\uB294 \uADF8\uB300\uB85C \uB450\uACE0, \uC0C8\uB85C \uAC00\uC838\uC624\uB294 \uB0A0\uBD80\uD130 \uBC14\uB010 \uBAA8\uC591\uC73C\uB85C \uC800\uC7A5\uD569\uB2C8\uB2E4.";
    const resplitSetting = new import_obsidian3.Setting(el).setName("\uC800\uC7A5 \uB2E8\uC704\uAC00 \uBC14\uB00C\uBA74").setDesc(resplitDesc()).addDropdown((d) => d.addOption("keep", "\uC55E\uC73C\uB85C \uC800\uC7A5\uD560 \uAC83\uB9CC").addOption("resplit", "\uC800\uC7A5\uB41C \uB178\uD2B8\uB3C4 \uB2E4\uC2DC \uB098\uB204\uAE30").setValue(s.kakaoResplit).onChange(async (v) => {
      s.kakaoResplit = v;
      resplitSetting.setDesc(resplitDesc());
      await save();
    }));
    const roomsEl = el.createDiv({ cls: "chimaera-rooms" });
    const loadRooms = () => void pl.rooms().then((rooms) => this.roomList(roomsEl, rooms));
    loadRooms();
    new import_obsidian3.Setting(el).setName("\uBAA8\uB4E0 \uCC44\uD305\uBC29\uC744 \uAE30\uBCF8\uAC12 \uB530\uB974\uAE30\uB85C").setDesc("\uBAA8\uB4E0 \uCC44\uD305\uBC29\uC758 \uC800\uC7A5 \uC124\uC815\uC744 \uC544\uB798 '\uC0C8 \uCC44\uD305\uBC29 \uAE30\uBCF8\uAC12'\uC5D0 \uB9DE\uCDA5\uB2C8\uB2E4. \uBC29 \uC774\uB984\uACFC \uC800\uC7A5\uD560 \uC0AC\uB78C\uC740 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uAE30\uBCF8\uAC12 \uB530\uB974\uAE30").onClick(async () => {
      const n = await pl.followAll();
      say(n ? `\uD0A4\uBA54\uB77C\uAC00 \uCC44\uD305\uBC29 ${n}\uAC1C\uB97C \uAE30\uBCF8\uAC12\uC5D0 \uB9DE\uCDC4\uC2B5\uB2C8\uB2E4.` : "\uD0A4\uBA54\uB77C\uAC00 \uB9DE\uCD9C \uCC44\uD305\uBC29\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. (\uBAA8\uB450 \uAE30\uBCF8\uAC12\uC744 \uB530\uB974\uB294 \uC911)");
      loadRooms();
    }));
    new import_obsidian3.Setting(el).setName("\uC0C8 \uCC44\uD305\uBC29 \uAE30\uBCF8\uAC12").setDesc("\uCC98\uC74C \uBCF4\uB294 \uCC44\uD305\uBC29\uC740 \uC774 \uC124\uC815\uC73C\uB85C \uB9CC\uB4ED\uB2C8\uB2E4. '\uAE30\uBCF8\uAC12 \uB530\uB974\uAE30'\uB85C \uB454 \uD56D\uBAA9\uB3C4 \uC5EC\uAE30\uB97C \uB530\uB985\uB2C8\uB2E4.").setHeading();
    const preview = () => {
      const base = pl.kakaoBase();
      const ex = s.kakaoUnit === "day" ? s.kakaoDateFolders ? "2024/2024.01/2024.01.05.md" : "2024.01.05.md" : s.kakaoUnit === "month" ? s.kakaoDateFolders ? "2024/2024.01.md" : "2024.01.md" : "2024.md";
      return `\uC800\uC7A5 \uC608\uC2DC: ${base ? base + "/" : ""}${ex}`;
    };
    let previewEl = null;
    const updatePreview = () => {
      if (!previewEl) return;
      const bad = Chimaera.badNameChars(s.kakaoFolderName);
      previewEl.toggleClass("chimaera-error", bad.length > 0);
      previewEl.setText(bad.length ? nameWarning(bad) : preview());
    };
    new import_obsidian3.Setting(el).setName("\uCC44\uD305 \uD3F4\uB354\uB97C \uB9CC\uB4E4 \uACF3").setDesc("\uC0C8 \uCC44\uD305\uBC29 \uD3F4\uB354\uB97C \uB123\uC744 \uACF3\uC785\uB2C8\uB2E4. \uC774\uBBF8 \uC788\uB294 \uD3F4\uB354 \uC911\uC5D0\uC11C \uD558\uB098\uB97C \uACE0\uB985\uB2C8\uB2E4.");
    this.tree(el, "kakaoOut", this.expandedKakao, {
      selected: s.kakaoOutputFolder ? [s.kakaoOutputFolder] : [],
      deep: [],
      off: [],
      single: "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65 (\uC544\uBB34 \uD3F4\uB354 \uC548\uB3C4 \uC544\uB2D8)",
      onChange: async (sel) => {
        s.kakaoOutputFolder = sel[0] ?? "";
        await save();
        updatePreview();
      }
    });
    new import_obsidian3.Setting(el).setName("\uCC44\uD305 \uD3F4\uB354 \uC774\uB984").setDesc("\uC704\uC5D0\uC11C \uACE0\uB978 \uACF3 \uC548\uC5D0 \uC774 \uC774\uB984\uC73C\uB85C \uD3F4\uB354\uB97C \uC0C8\uB85C \uB9CC\uB4E4\uC5B4 \uC800\uC7A5\uD569\uB2C8\uB2E4. \uC774\uBBF8 \uC788\uC73C\uBA74 \uADF8 \uD3F4\uB354\uC5D0 \uC774\uC5B4\uC11C \uC800\uC7A5\uD569\uB2C8\uB2E4. \uBE44\uC6B0\uBA74 \uACE0\uB978 \uACF3\uC5D0 \uBC14\uB85C \uC800\uC7A5\uD569\uB2C8\uB2E4. \uC774 \uD3F4\uB354\uAC00 \uC774\uBBF8 \uB2E4\uB978 \uCC44\uD305\uBC29\uC774\uBA74 \uAC00\uC838\uC624\uAE30 \uCC3D\uC774 \uBC29 \uC774\uB984\uC73C\uB85C \uB41C \uD3F4\uB354\uB97C \uB300\uC2E0 \uC81C\uC548\uD569\uB2C8\uB2E4(\uAC00\uC838\uC624\uAE30 \uCC3D\uC5D0\uC11C \uBC14\uAFC0 \uC218 \uC788\uC74C).").addText((t) => t.setPlaceholder("\uC608: \uCF00\uB974\uBCA0\uB85C\uC2A4 \uCC44\uD305").setValue(s.kakaoFolderName).onChange(async (v) => {
      s.kakaoFolderName = v;
      await save();
      updatePreview();
    }));
    previewEl = el.createEl("p", { cls: "setting-item-description chimaera-preview" });
    updatePreview();
    new import_obsidian3.Setting(el).setName("\uC800\uC7A5 \uB2E8\uC704").addDropdown((d) => d.addOption("day", "\uC77C\uBCC4").addOption("month", "\uC6D4\uBCC4").addOption("year", "\uB144\uBCC4").setValue(s.kakaoUnit).onChange(async (v) => {
      s.kakaoUnit = v;
      await save();
      updatePreview();
      loadRooms();
    }));
    new import_obsidian3.Setting(el).setName("\uB144\xB7\uC6D4 \uD3F4\uB354\uB85C \uB098\uB204\uAE30").setDesc("\uC77C\uBCC4\uC774\uBA74 \uB144 \uD3F4\uB354 \uC548\uC5D0 \uC6D4 \uD3F4\uB354\uB97C, \uC6D4\uBCC4\uC774\uBA74 \uB144 \uD3F4\uB354\uB97C \uB9CC\uB4E4\uC5B4 \uB123\uC2B5\uB2C8\uB2E4. \uB044\uBA74 \uD55C \uD3F4\uB354\uC5D0 \uBAA8\uB450 \uC800\uC7A5\uD569\uB2C8\uB2E4. \uB144\uBCC4\uC740 \uD3F4\uB354 \uC5C6\uC774 \uC800\uC7A5\uD569\uB2C8\uB2E4.").addToggle((t) => t.setValue(s.kakaoDateFolders).onChange(async (v) => {
      s.kakaoDateFolders = v;
      await save();
      updatePreview();
      loadRooms();
    }));
    new import_obsidian3.Setting(el).setName("\uC774\uB984 \uD45C\uC2DC").setDesc("\uB044\uBA74 '\uC774\uB984: ' \uC5C6\uC774 \uB9D0\uD55C \uB0B4\uC6A9\uB9CC \uB0A8\uAE41\uB2C8\uB2E4. \uB044\uACE0 \uC800\uC7A5\uD55C \uB0A0\uC740 \uB9D0\uD48D\uC120\uC73C\uB85C \uBCF4\uC774\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.").addToggle((t) => t.setValue(s.kakaoShowNames).onChange(async (v) => {
      s.kakaoShowNames = v;
      await save();
      loadRooms();
    }));
    new import_obsidian3.Setting(el).setName("\uC774\uB984 \uBC14\uAFB8\uAE30").setDesc("\uD55C \uC904\uC5D0 \uD558\uB098\uC529 \uC6D0\uB798\uC774\uB984=\uBC14\uAFC0\uC774\uB984 \uAF34\uB85C \uC801\uC2B5\uB2C8\uB2E4. (\uC608: \uCF00\uB974\uBCA0\uB85C\uC2A4=\uBA4D\uBA4D\uC774)").addTextArea((t) => t.setValue(s.kakaoNameMap).onChange(async (v) => {
      s.kakaoNameMap = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uC800\uC7A5\uD560 \uC0AC\uB78C").setDesc("\uC774 \uC0AC\uB78C\uC758 \uB9D0\uB9CC \uC800\uC7A5\uD558\uB824\uBA74 \uB300\uD654 \uD30C\uC77C\uC5D0 \uCC0D\uD78C \uC774\uB984 \uADF8\uB300\uB85C \uD55C \uC904\uC5D0 \uD558\uB098\uC529 \uC801\uC2B5\uB2C8\uB2E4. \uBE44\uC6B0\uBA74 \uBAA8\uB450 \uC800\uC7A5\uD569\uB2C8\uB2E4.").addTextArea((t) => t.setValue(s.kakaoSpeakers).onChange(async (v) => {
      s.kakaoSpeakers = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uAC00\uC838\uC62C \uB54C\uB9C8\uB2E4").setDesc("\uBAA8\uB4E0 \uCC44\uD305\uBC29\uC5D0 \uAC19\uC774 \uC4F0\uB294 \uC124\uC815\uC785\uB2C8\uB2E4.").setHeading();
    const dateSetting = (name, desc, get, set) => {
      new import_obsidian3.Setting(el).setName(name).setDesc(desc).addText((t) => {
        t.inputEl.type = "date";
        t.setValue(get()).onChange(async (v) => {
          set(v);
          await save();
        });
      }).addExtraButton((b) => b.setIcon("x").setTooltip("\uBE44\uC6B0\uAE30").onClick(async () => {
        set("");
        await save();
        this.refreshSoon();
      }));
    };
    dateSetting("\uC2DC\uC791 \uB0A0\uC9DC", "\uC774 \uB0A0\uC9DC\uBD80\uD130\uC758 \uB300\uD654\uB9CC \uC800\uC7A5\uD569\uB2C8\uB2E4. \uBE44\uC6B0\uBA74 \uCC98\uC74C\uBD80\uD130 \uC800\uC7A5\uD569\uB2C8\uB2E4.", () => s.kakaoFrom, (v) => s.kakaoFrom = v);
    dateSetting("\uB05D \uB0A0\uC9DC", "\uC774 \uB0A0\uC9DC\uAE4C\uC9C0\uC758 \uB300\uD654\uB9CC \uC800\uC7A5\uD569\uB2C8\uB2E4. \uBE44\uC6B0\uBA74 \uB05D\uAE4C\uC9C0 \uC800\uC7A5\uD569\uB2C8\uB2E4.", () => s.kakaoTo, (v) => s.kakaoTo = v);
    new import_obsidian3.Setting(el).setName("\uC774\uBBF8 \uC800\uC7A5\uB41C \uB0A0\uC9DC").setDesc("\uAC74\uB108\uB6F0\uAE30: \uC774\uBBF8 \uC800\uC7A5\uB41C \uB0A0\uC740 \uADF8\uB300\uB85C \uB450\uACE0, \uADF8 \uB4A4\uC5D0 \uC0C8\uB85C \uC0DD\uAE34 \uB300\uD654\uB9CC \uC774\uC5B4 \uBD99\uC785\uB2C8\uB2E4. \uB36E\uC5B4\uC4F0\uAE30: \uC0C8 \uB0B4\uC6A9\uC73C\uB85C \uBC14\uAFC9\uB2C8\uB2E4. \uB36E\uC5B4\uC4F0\uBA74 \uADF8 \uD30C\uC77C\uC5D0 \uAC78\uC5B4 \uB454 \uB9C1\uD06C\uB3C4 \uC0AC\uB77C\uC9D1\uB2C8\uB2E4.").addDropdown((d) => d.addOption("skip", "\uAC74\uB108\uB6F0\uAE30").addOption("overwrite", "\uB36E\uC5B4\uC4F0\uAE30").setValue(s.kakaoConflict).onChange(async (v) => {
      s.kakaoConflict = v;
      await save();
    }));
  }
  /** 기억하는 채팅방 목록. 펼치면 그 채팅방 저장 설정 (고치면 채팅방 노트에 바로 저장) */
  roomList(el, rooms) {
    const pl = this.plugin;
    el.empty();
    if (!rooms.length) {
      el.createEl("p", { cls: "setting-item-description", text: "\uC544\uC9C1 \uAE30\uC5B5\uD558\uB294 \uCC44\uD305\uBC29\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. \uCC44\uD305\uC744 \uAC00\uC838\uC62C \uB54C \uC0C8 \uCC44\uD305\uBC29\uC73C\uB85C \uC800\uC7A5\uD558\uBA74 \uC5EC\uAE30\uC5D0 \uB098\uC635\uB2C8\uB2E4." });
      return;
    }
    for (const r of rooms) {
      const conf = r.conf;
      let timer = 0;
      const save = () => {
        r.eff = resolveRoom(conf, pl.defaultRoomConf());
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void pl.saveRoom(r.file, conf), 400);
      };
      const open2 = this.expandedRooms.has(r.file.path);
      const last = pl.lastSavedDay(r.folder);
      new import_obsidian3.Setting(el).setName(`${r.folder || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65"} \xB7 ${appLabel(conf)}`).setDesc(`\uBC29 \uC774\uB984: ${conf.names.join(", ") || "\uC5C6\uC74C"} \xB7 ${UNIT_LABEL[r.eff.unit]}${conf.follow.includes("unit") ? " (\uAE30\uBCF8\uAC12)" : ""} \xB7 \uB9C8\uC9C0\uB9C9\uC73C\uB85C \uC800\uC7A5\uD55C \uB0A0: ${last ?? "\uC5C6\uC74C"}`).addExtraButton((b) => b.setIcon(open2 ? "chevron-up" : "chevron-down").setTooltip(open2 ? "\uC811\uAE30" : "\uC124\uC815 \uD3BC\uCE58\uAE30").onClick(() => {
        if (open2) this.expandedRooms.delete(r.file.path);
        else this.expandedRooms.add(r.file.path);
        this.roomList(el, rooms);
      }));
      if (!open2) continue;
      const box = el.createDiv({ cls: "chimaera-room-box" });
      new import_obsidian3.Setting(box).setName("\uBC29 \uC774\uB984").setDesc("\uCE74\uD1A1 \uD30C\uC77C \uCCAB \uC904 '\u25CB\u25CB \uB2D8\uACFC \uCE74\uCE74\uC624\uD1A1 \uB300\uD654'\uC758 \u25CB\u25CB, \uBC34\uB4DC\uB294 \uD30C\uC77C \uC774\uB984 'BAND_Chat_\u25CB\u25CB.txt'\uC758 \u25CB\u25CB\uC785\uB2C8\uB2E4. \uD55C \uC904\uC5D0 \uD558\uB098\uC529. \uC5EC\uAE30 \uC801\uD78C \uC774\uB984\uC758 \uD30C\uC77C\uC744 \uAC00\uC838\uC624\uBA74 \uC774 \uCC44\uD305\uBC29\uC744 \uC790\uB3D9\uC73C\uB85C \uACE0\uB985\uB2C8\uB2E4.").addTextArea((t) => t.setValue(conf.names.join("\n")).onChange((v) => {
        conf.names = lines(v);
        save();
      }));
      const def = pl.defaultRoomConf();
      const follows = (k) => conf.follow.includes(k);
      const setFollow = (k, on) => {
        conf.follow = on ? [.../* @__PURE__ */ new Set([...conf.follow, k])] : conf.follow.filter((x) => x !== k);
      };
      const FOLLOW = "follow";
      const onOff = (v) => v ? "\uCF2C" : "\uB054";
      new import_obsidian3.Setting(box).setName("\uC800\uC7A5 \uB2E8\uC704").addDropdown((d) => d.addOption(FOLLOW, `\uAE30\uBCF8\uAC12 \uB530\uB974\uAE30 (${UNIT_LABEL[def.unit]})`).addOption("day", "\uC77C\uBCC4").addOption("month", "\uC6D4\uBCC4").addOption("year", "\uB144\uBCC4").setValue(follows("unit") ? FOLLOW : conf.unit).onChange((v) => {
        setFollow("unit", v === FOLLOW);
        conf.unit = v === FOLLOW ? def.unit : v;
        save();
        this.roomList(el, rooms);
      }));
      const boolSetting = (k, name) => new import_obsidian3.Setting(box).setName(name).addDropdown((d) => d.addOption(FOLLOW, `\uAE30\uBCF8\uAC12 \uB530\uB974\uAE30 (${onOff(def[k])})`).addOption("on", "\uCF2C").addOption("off", "\uB054").setValue(follows(k) ? FOLLOW : conf[k] ? "on" : "off").onChange((v) => {
        setFollow(k, v === FOLLOW);
        conf[k] = v === FOLLOW ? def[k] : v === "on";
        save();
      }));
      boolSetting("dateFolders", "\uB144\xB7\uC6D4 \uD3F4\uB354\uB85C \uB098\uB204\uAE30");
      boolSetting("showNames", "\uC774\uB984 \uD45C\uC2DC");
      const mapSetting = new import_obsidian3.Setting(box).setName("\uC774\uB984 \uBC14\uAFB8\uAE30").setDesc(follows("nameMap") ? "\uCC44\uD305 \uD0ED '\uC0C8 \uCC44\uD305\uBC29 \uAE30\uBCF8\uAC12'\uC758 \uC774\uB984 \uBC14\uAFB8\uAE30\uB97C \uC501\uB2C8\uB2E4." : "\uD55C \uC904\uC5D0 \uD558\uB098\uC529 \uC6D0\uB798\uC774\uB984=\uBC14\uAFC0\uC774\uB984").addDropdown((d) => d.addOption(FOLLOW, "\uAE30\uBCF8\uAC12 \uB530\uB974\uAE30").addOption("own", "\uB530\uB85C \uC815\uD558\uAE30").setValue(follows("nameMap") ? FOLLOW : "own").onChange((v) => {
        setFollow("nameMap", v === FOLLOW);
        conf.nameMap = def.nameMap;
        save();
        this.roomList(el, rooms);
      }));
      if (!follows("nameMap")) mapSetting.addTextArea((t) => t.setValue(conf.nameMap).onChange((v) => {
        conf.nameMap = v;
        save();
      }));
      new import_obsidian3.Setting(box).setName("\uC800\uC7A5\uD560 \uC0AC\uB78C").setDesc("\uD55C \uC904\uC5D0 \uD558\uB098\uC529. \uBE44\uC6B0\uBA74 \uBAA8\uB450 \uC800\uC7A5\uD569\uB2C8\uB2E4.").addTextArea((t) => t.setValue(conf.speakers).onChange((v) => {
        conf.speakers = v;
        save();
      }));
      new import_obsidian3.Setting(box).setName("\uD14C\uB9C8").setDesc("\uC774 \uCC44\uD305\uBC29\uC758 \uCC44\uD305 \uB178\uD2B8\uC5D0\uB9CC \uC785\uD790 \uD14C\uB9C8\uC785\uB2C8\uB2E4. \uD14C\uB9C8 \uD0ED \uB530\uB974\uAE30\uBA74 \uD14C\uB9C8 \uD0ED \uAC89\uBAA8\uC591 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4. \uC0AC\uB78C\uB9C8\uB2E4 \uC0C9\uC740 \uD14C\uB9C8 \uD0ED \uAC12\uC744 \uAC19\uC774 \uC501\uB2C8\uB2E4.").addDropdown((d) => {
        d.addOption("", "\uD14C\uB9C8 \uD0ED \uB530\uB974\uAE30");
        d.setValue("");
        const saved = pl.settings.savedLooks.map((x) => ({ id: SAVED_PREFIX + x.name, label: `\uB0B4 \uD14C\uB9C8: ${x.name}` }));
        void pl.mimicLooks().then((mimic) => {
          const list = [...saved, ...mimic];
          for (const t of list) d.addOption(t.id, t.label);
          if (conf.theme && list.some((t) => t.id === conf.theme)) d.setValue(conf.theme);
          d.onChange((v) => {
            if (v) conf.theme = v;
            else delete conf.theme;
            save();
          });
        });
      });
      new import_obsidian3.Setting(box).setName("\uC774 \uCC44\uD305\uBC29 \uC78A\uAE30").setDesc("\uC774 \uD3F4\uB354\uC758 '\uD0A4\uBA54\uB77C \uCC44\uD305\uBC29' \uB178\uD2B8\uB9CC \uD734\uC9C0\uD1B5\uC73C\uB85C \uBCF4\uB0C5\uB2C8\uB2E4. \uC800\uC7A5\uB41C \uCC44\uD305 \uB178\uD2B8\uB294 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uC78A\uAE30").setWarning().onClick(async () => {
        window.clearTimeout(timer);
        await pl.forgetRoom(r.file);
        rooms.splice(rooms.indexOf(r), 1);
        this.roomList(el, rooms);
      }));
    }
  }
  bubbleTab(el, save) {
    const pl = this.plugin;
    const s = pl.settings;
    const redraw = async () => {
      await save();
      pl.rerenderPreviews();
    };
    new import_obsidian3.Setting(el).setName("\uB9D0\uD48D\uC120 \uBCF4\uAE30").setHeading();
    new import_obsidian3.Setting(el).setName("\uC0AC\uC6A9").setDesc("\uC77D\uAE30 \uBAA8\uB4DC\uC5D0\uC11C \uD0A4\uBA54\uB77C\uAC00 \uC800\uC7A5\uD55C \uCC44\uD305 \uB178\uD2B8\uB97C \uCC44\uD305\uCC3D\uCC98\uB7FC \uBCF4\uC5EC \uC90D\uB2C8\uB2E4. \uD30C\uC77C \uB0B4\uC6A9\uC740 \uBC14\uAFB8\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uD3B8\uC9D1 \uBAA8\uB4DC\uC640 \uD0A4\uBA54\uB77C\uAC00 \uC4F0\uC9C0 \uC54A\uC740 \uAE00\uC740 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4.").addToggle((t) => t.setValue(s.bubbleEnabled).onChange(async (v) => {
      s.bubbleEnabled = v;
      pl.applyLook();
      await redraw();
    }));
    new import_obsidian3.Setting(el).setName("\uB9D0\uD48D\uC120\uC744 \uBCF4\uC5EC \uC904 \uD3F4\uB354").setDesc("\uCCB4\uD06C\uD55C \uD3F4\uB354\uC758 \uCC44\uD305 \uB178\uD2B8\uB9CC \uB9D0\uD48D\uC120\uC73C\uB85C \uBCF4\uC5EC \uC90D\uB2C8\uB2E4. \uC544\uBB34 \uD3F4\uB354\uB3C4 \uACE0\uB974\uC9C0 \uC54A\uC73C\uBA74 \uD0A4\uBA54\uB77C \uCC44\uD305 \uB178\uD2B8 \uC804\uBD80\uC5D0 \uBCF4\uC5EC \uC90D\uB2C8\uB2E4.");
    this.tree(el, "bubble", this.expandedBubble, {
      selected: s.bubbleFolders,
      deep: s.bubbleDeep,
      off: s.bubbleOff,
      onChange: async (sel, deep, off) => {
        s.bubbleFolders = sel;
        s.bubbleDeep = deep;
        s.bubbleOff = off;
        await redraw();
      }
    });
    new import_obsidian3.Setting(el).setName("\uC774\uB984").setDesc("\uCCB4\uD06C\uD55C \uB9D0\uB9CC \uB9D0\uD48D\uC120\xB7\uAC80\uC0C9\uC5D0\uC11C \uD654\uC790\uB85C \uBD05\uB2C8\uB2E4. \uCC44\uD305\uC744 \uAC00\uC838\uC624\uBA74 \uADF8 \uB300\uD654\uC758 \uC774\uB984\uC774 \uC790\uB3D9\uC73C\uB85C \uCCB4\uD06C\uB429\uB2C8\uB2E4. \uC544\uBB34\uAC83\uB3C4 \uCCB4\uD06C\uD558\uC9C0 \uC54A\uC73C\uBA74 \uD0A4\uBA54\uB77C\uAC00 \uC54C\uC544\uC11C \uD310\uB2E8\uD569\uB2C8\uB2E4. \uBAA9\uB85D\uC740 \uCC44\uD305 \uB178\uD2B8\uC5D0\uC11C \uC904 \uB9E8 \uC55E\uC5D0 '\u2026: '\uB85C \uB098\uC628 \uB9D0\uC785\uB2C8\uB2E4(\uB9CE\uC774 \uB098\uC628 \uC21C).");
    this.nameChecklist(el);
    new import_obsidian3.Setting(el).setName("\uB0B4 \uC774\uB984").setDesc("\uC774 \uC774\uB984\uC758 \uB9D0\uC740 \uC624\uB978\uCABD\uC5D0, \uB098\uBA38\uC9C0\uB294 \uC67C\uCABD\uC5D0 \uB193\uC2B5\uB2C8\uB2E4.").addDropdown((d) => {
      const names = pl.chatIndex.speakers;
      d.addOption("", "(\uACE0\uB974\uC9C0 \uC54A\uC74C)");
      for (const n of names) d.addOption(n, n);
      if (s.bubbleMyName && !names.includes(s.bubbleMyName)) d.addOption(s.bubbleMyName, s.bubbleMyName);
      d.setValue(s.bubbleMyName).onChange(async (v) => {
        s.bubbleMyName = v;
        s.bubbleMyOtherNames = s.bubbleMyOtherNames.filter((x) => x !== v);
        await redraw();
        this.refreshSoon();
      });
      if (names.length === 0) pl.chatIndex.load().then(() => {
        if (pl.chatIndex.speakers.length) this.refresh();
      });
    });
    new import_obsidian3.Setting(el).setName("\uB2E4\uB978 \uB0B4 \uC774\uB984").setDesc("\uCE74\uD1A1\uACFC \uBC34\uB4DC\uCC98\uB7FC \uB300\uD654\uB9C8\uB2E4 \uB0B4 \uC774\uB984\uC774 \uB2E4\uB974\uBA74 \uC5EC\uAE30\uC5D0 \uB354\uD569\uB2C8\uB2E4. \uC774 \uC774\uB984\uC758 \uB9D0\uB3C4 \uC624\uB978\uCABD\uC5D0 \uB193\uC2B5\uB2C8\uB2E4.").addDropdown((d) => {
      const names = pl.chatIndex.speakers.filter((n) => n !== s.bubbleMyName && !s.bubbleMyOtherNames.includes(n));
      d.addOption("", "(\uB354\uD560 \uC774\uB984 \uACE0\uB974\uAE30)");
      for (const n of names) d.addOption(n, n);
      d.setValue("").onChange(async (v) => {
        if (!v) return;
        s.bubbleMyOtherNames = [...s.bubbleMyOtherNames, v];
        await redraw();
        this.refreshSoon();
      });
    });
    for (const n of s.bubbleMyOtherNames) {
      new import_obsidian3.Setting(el).setClass("chimaera-sub-row").setName(n).addExtraButton((b) => b.setIcon("x").setTooltip("\uBE7C\uAE30").onClick(async () => {
        s.bubbleMyOtherNames = s.bubbleMyOtherNames.filter((x) => x !== n);
        await redraw();
        this.refreshSoon();
      }));
    }
    new import_obsidian3.Setting(el).setName("\uC0C9\xB7\uAE00\uAF34\xB7\uAE00\uC790 \uD06C\uAE30").setDesc("\uD14C\uB9C8 \uD0ED\uC5D0\uC11C \uC815\uD569\uB2C8\uB2E4.").addButton((bt) => bt.setButtonText("\uD14C\uB9C8 \uD0ED\uC73C\uB85C").onClick(async () => {
      s.settingsTab = "theme";
      await save();
      this.display();
    }));
    new import_obsidian3.Setting(el).setName("\uCC44\uD305 \uB178\uD2B8\uB294 \uC77D\uAE30 \uBAA8\uB4DC\uB85C \uC5F4\uAE30").setDesc("\uB9D0\uD48D\uC120\uC744 \uBCF4\uC5EC \uC904 \uCC44\uD305 \uB178\uD2B8\uB97C \uC5F4\uBA74 \uBC14\uB85C \uC77D\uAE30 \uBAA8\uB4DC\uB85C \uC5FD\uB2C8\uB2E4. \uACE0\uCE58\uB824\uBA74 Ctrl/Cmd + E\uB85C \uD3B8\uC9D1 \uBAA8\uB4DC\uB85C \uBC14\uAFB8\uBA74 \uB429\uB2C8\uB2E4.").addToggle((t) => t.setValue(s.bubbleOpenReading).onChange(async (v) => {
      s.bubbleOpenReading = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uCC45\uAC08\uD53C").setHeading();
    el.createEl("p", {
      cls: "setting-item-description",
      text: "\uB9D0\uD48D\uC120\uC744 \uC6B0\uD074\uB9AD(\uBAA8\uBC14\uC77C\uC740 \uAE38\uAC8C \uB204\uB974\uAE30)\uD558\uACE0 '\uCC45\uAC08\uD53C\uC5D0 \uB123\uAE30'\uB97C \uACE0\uB974\uBA74, \uCC45\uAC08\uD53C \uD3F4\uB354 \uC548 \uBD84\uB958 \uB178\uD2B8\uC5D0 \uADF8 \uBA54\uC2DC\uC9C0 \uB9C1\uD06C\uAC00 \uD55C \uC904 \uB4E4\uC5B4\uAC11\uB2C8\uB2E4. \uAC19\uC740 \uBD84\uB958\uB07C\uB9AC \uBA54\uC2DC\uC9C0 \uC2DC\uAC04\uC21C\uC73C\uB85C \uBAA8\uC774\uACE0, \uB178\uD2B8\uC5D0\uC11C \uC904\uC744 \uC62E\uAE30\uBA74 \uC21C\uC11C\uB97C \uC9C1\uC811 \uBC14\uAFC0 \uC218 \uC788\uC2B5\uB2C8\uB2E4."
    });
    new import_obsidian3.Setting(el).setName("\uCC45\uAC08\uD53C \uD3F4\uB354").setDesc(`\uBD84\uB958 \uB178\uD2B8\uB97C \uB123\uC744 \uD3F4\uB354\uC785\uB2C8\uB2E4. \uC544\uC9C1 \uC5C6\uB294 \uD3F4\uB354\uBA74 \uCC98\uC74C \uB123\uC744 \uB54C \uB9CC\uB4ED\uB2C8\uB2E4. \uC9C0\uAE08: ${s.bookmarkFolder || "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65"}`);
    this.tree(el, "bookmark", this.expandedBookmark, {
      selected: s.bookmarkFolder ? [s.bookmarkFolder] : [],
      deep: [],
      off: [],
      single: "\uBCFC\uD2B8 \uB9E8 \uBC14\uAE65 (\uC544\uBB34 \uD3F4\uB354 \uC548\uB3C4 \uC544\uB2D8)",
      onChange: async (sel) => {
        s.bookmarkFolder = sel[0] ?? "";
        await save();
        this.refreshSoon();
      }
    });
    new import_obsidian3.Setting(el).setName("\uC2DC\uAC04\uC21C\uC73C\uB85C \uC815\uB82C").setDesc("\uC9C1\uC811 \uBC14\uAFBC \uC21C\uC11C\uB97C \uBC84\uB9AC\uACE0 \uBD84\uB958 \uB178\uD2B8\uB9C8\uB2E4 \uCC45\uAC08\uD53C\uB97C \uBA54\uC2DC\uC9C0 \uC2DC\uAC04\uC21C\uC73C\uB85C \uB418\uB3CC\uB9BD\uB2C8\uB2E4. \uB178\uD2B8 \uD558\uB098\uB9CC \uD558\uB824\uBA74 \uADF8 \uB178\uD2B8\uC758 \u22EF \uBA54\uB274\uB098 \uD30C\uC77C \uD0D0\uC0C9\uAE30 \uC6B0\uD074\uB9AD\uC5D0\uC11C '\uCC45\uAC08\uD53C \uC2DC\uAC04\uC21C\uC73C\uB85C \uC815\uB82C'.").addButton((b) => b.setButtonText("\uBAA8\uB450 \uC815\uB82C").onClick(() => void pl.sortAllBookmarks()));
    new import_obsidian3.Setting(el).setName("\uAC80\uC0C9").setHeading().addButton((b) => b.setButtonText("\uAC80\uC0C9 \uCC3D \uC5F4\uAE30").setCta().onClick(() => {
      pl.closeSettings();
      pl.openSearch();
    }));
    el.createEl("p", {
      cls: "setting-item-description",
      text: "\uC624\uB978\uCABD \uC0AC\uC774\uB4DC\uBC14\uC5D0 \uAC80\uC0C9 \uCC3D\uC744 \uC5FD\uB2C8\uB2E4. \uB744\uC5B4 \uC4F4 \uB0B1\uB9D0\uC774 \uBAA8\uB450 \uB4E4\uC5B4\uAC04 \uB9D0\uD48D\uC120(\uD0A4\uBA54\uB77C\uAC00 \uC4F0\uC9C0 \uC54A\uC740 \uAE00\uC740 \uC904)\uC744 \uCC3E\uACE0, \uB0B1\uB9D0\uB9C8\uB2E4 \uB744\uC5B4\uC4F0\uAE30\uB294 \uBB34\uC2DC\uD569\uB2C8\uB2E4. \uD3F4\uB354\xB7\uD654\uC790\xB7\uAE30\uAC04\uC73C\uB85C \uC881\uD790 \uC218 \uC788\uACE0, \uCD5C\uADFC \uAC83\uBD80\uD130 \uBCF4\uC5EC \uC90D\uB2C8\uB2E4."
    });
    const historyDesc = () => `\uAC80\uC0C9 \uCC3D\uC5D0 \uCD5C\uADFC \uAC80\uC0C9\uC5B4\uB97C ${s.searchHistoryMax}\uAC1C\uAE4C\uC9C0 \uBCF4\uC5EC \uC90D\uB2C8\uB2E4. \uC774 \uAE30\uAE30\uC5D0\uB9CC \uB0A8\uACE0, \uB044\uBA74 \uAE30\uB85D\uB3C4 \uC9C0\uC6C1\uB2C8\uB2E4.`;
    const historySetting = new import_obsidian3.Setting(el).setName("\uCD5C\uADFC \uAC80\uC0C9\uC5B4").setDesc(historyDesc()).addToggle((t) => t.setValue(s.searchHistory).onChange(async (v) => {
      s.searchHistory = v;
      if (!v) pl.clearSearchHistory();
      await save();
      for (const leaf of pl.app.workspace.getLeavesOfType(SEARCH_VIEW)) leaf.view.showHistory?.();
      this.refreshSoon();
    }));
    if (s.searchHistory) {
      historySetting.addSlider(
        (sl) => sl.setLimits(1, 20, 1).setValue(s.searchHistoryMax).setDynamicTooltip().onChange(async (v) => {
          s.searchHistoryMax = v;
          historySetting.setDesc(historyDesc());
          await save();
          for (const leaf of pl.app.workspace.getLeavesOfType(SEARCH_VIEW)) leaf.view.showHistory?.();
        })
      );
      historySetting.addExtraButton((b) => b.setIcon("trash").setTooltip("\uCD5C\uADFC \uAC80\uC0C9\uC5B4 \uBAA8\uB450 \uC9C0\uC6B0\uAE30").onClick(() => {
        pl.clearSearchHistory();
        say("\uD0A4\uBA54\uB77C\uAC00 \uCD5C\uADFC \uAC80\uC0C9\uC5B4\uB97C \uBAA8\uB450 \uC9C0\uC6E0\uC2B5\uB2C8\uB2E4.");
      }));
    }
  }
  themeTab(el, save) {
    const pl = this.plugin;
    const s = pl.settings;
    const l = s.bubbleLook;
    let themeDrop = null;
    const changed = async (repaint = false) => {
      l.theme = "";
      themeDrop?.setValue("");
      await save();
      pl.applyLook();
      pl.rerenderPreviews();
      if (repaint) this.refreshSoon();
    };
    el.createEl("p", {
      cls: "setting-item-description",
      text: "\uB9D0\uD48D\uC120 \uD654\uBA74\uC758 \uAC89\uBAA8\uC591\uC744 \uBBF8\uBBF9 \uBA54\uBAA8\uC7A5 \uD0ED\uCC98\uB7FC \uC815\uD569\uB2C8\uB2E4. \uBBF8\uBBF9 \uD14C\uB9C8\uB97C \uACE0\uB974\uBA74 \uBA54\uBAA8\uC7A5 \uAC89\uBAA8\uC591(\uC5C6\uC73C\uBA74 \uCE74\uD1A1 \uAC89\uBAA8\uC591)\uC744 \uD55C \uBC88 \uC62E\uACA8 \uC624\uACE0, \uADF8 \uB4A4\uB85C\uB294 \uD0A4\uBA54\uB77C \uC124\uC815\uC5D0\uB9CC \uB0A8\uC2B5\uB2C8\uB2E4. \uBA54\uBAA8 \uC0C1\uC790 \uC0C9\xB7\uC904 \uC0C9\uC740 \uC62E\uAE30\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4."
    });
    const themeRow = new import_obsidian3.Setting(el).setName("\uD14C\uB9C8");
    themeRow.addDropdown((d) => {
      themeDrop = d;
      d.addOption("", "\uC0AC\uC6A9\uC790 \uC124\uC815");
      d.setValue("");
      const saved = [...s.savedLooks.filter((x) => x.name !== LAST_CUSTOM), ...s.savedLooks.filter((x) => x.name === LAST_CUSTOM)].map((x) => ({ id: SAVED_PREFIX + x.name, label: `\uB0B4 \uD14C\uB9C8: ${x.name}`, look: null }));
      void pl.mimicLooks().then((mimic) => {
        const list = [...saved, ...mimic];
        for (const t of list) d.addOption(t.id, t.label);
        if (list.some((t) => t.id === l.theme)) d.setValue(l.theme);
        d.onChange(async (v) => {
          const t = list.find((x) => x.id === v);
          if (!t) return;
          this.typingFont = false;
          await pl.useMimicLook(t.id, t.label, t.look);
          this.refreshSoon();
        });
      });
    });
    themeRow.setDesc("\uBBF8\uBBF9\uC774 \uC5C6\uC5B4\uB3C4 mimic-themes \uD3F4\uB354\uC758 \uD14C\uB9C8 \uD30C\uC77C\uC740 \uBAA9\uB85D\uC5D0 \uB098\uC635\uB2C8\uB2E4.");
    const current = l.theme.startsWith(SAVED_PREFIX) ? s.savedLooks.find((x) => SAVED_PREFIX + x.name === l.theme) : void 0;
    const mineRow = new import_obsidian3.Setting(el).setName("\uB0B4 \uD14C\uB9C8").setDesc("\uC9C0\uAE08 \uBAA8\uB4DC\xB7\uAE00\uAF34\xB7\uC0C9\xB7\uB9D0\uD48D\uC120 \uBAA8\uC591\xB7\uAE00\uC790 \uD06C\uAE30\xB7\uCD94\uAC00 CSS\uB97C \uC774\uB984 \uBD99\uC5EC \uC800\uC7A5\uD569\uB2C8\uB2E4. \uC0AC\uB78C\uB9C8\uB2E4 \uC0C9\uC740 \uB4E4\uC5B4\uAC00\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uC800\uC7A5\uD558\uC9C0 \uC54A\uC740 \uCC44\uB85C \uB2E4\uB978 \uD14C\uB9C8\uB97C \uACE0\uB974\uBA74 \uBC14\uB85C \uC804 \uAC12\uC744 '\uC9C1\uC804 \uC0AC\uC6A9\uC790 \uC124\uC815'\uC73C\uB85C \uB0A8\uAE41\uB2C8\uB2E4.");
    mineRow.addButton((b) => b.setButtonText("\uC9C0\uAE08 \uBAA8\uC591 \uC800\uC7A5").onClick(async () => {
      const name = await askLookName(this.app, "\uC9C0\uAE08 \uBAA8\uC591 \uC800\uC7A5", current?.name ?? "", s.savedLooks.map((x) => x.name), "");
      if (name === null) return;
      await pl.saveLook(name);
      this.refreshSoon();
    }));
    if (current) {
      mineRow.addButton((b) => b.setButtonText("\uC774\uB984 \uBC14\uAFB8\uAE30").onClick(async () => {
        const name = await askLookName(this.app, "\uC774\uB984 \uBC14\uAFB8\uAE30", current.name, s.savedLooks.map((x) => x.name), current.name);
        if (name === null) return;
        if (await pl.renameLook(current.name, name)) this.refreshSoon();
      }));
      mineRow.addButton((b) => b.setButtonText("\uC9C0\uC6B0\uAE30").setWarning().onClick(async () => {
        if (!await confirmDeleteLook(this.app, current.name)) return;
        await pl.deleteLook(current.name);
        this.refreshSoon();
      }));
    }
    new import_obsidian3.Setting(el).setName("\uD14C\uB9C8\uB97C \uACE0\uB97C \uB54C \uAE00\uAF34\uB3C4 \uAC00\uC838\uC624\uAE30").setDesc("\uB044\uBA74 \uD14C\uB9C8\uB97C \uACE8\uB77C\uB3C4 \uC9C0\uAE08 \uAE00\uAF34\uC744 \uADF8\uB300\uB85C \uB461\uB2C8\uB2E4. \uB0B4 \uD14C\uB9C8\uB294 \uB298 \uC800\uC7A5\uD55C \uAE00\uAF34\uB85C \uB3CC\uC544\uAC11\uB2C8\uB2E4.").addToggle((t) => t.setValue(s.bubbleThemeFont).onChange(async (v) => {
      s.bubbleThemeFont = v;
      await save();
    }));
    new import_obsidian3.Setting(el).setName("\uBAA8\uC591").setHeading();
    const modeNames = { "": "\uC635\uC2DC\uB514\uC5B8 \uD14C\uB9C8 \uC0C9", system: "\uBBF8\uBBF9 \uC0C9 (\uC635\uC2DC\uB514\uC5B8 \uB530\uB77C \uB77C\uC774\uD2B8\xB7\uB2E4\uD06C)", light: "\uBBF8\uBBF9 \uC0C9 (\uB77C\uC774\uD2B8)", dark: "\uBBF8\uBBF9 \uC0C9 (\uB2E4\uD06C)" };
    new import_obsidian3.Setting(el).setName("\uBAA8\uB4DC").setDesc("\uC544\uB798\uC5D0\uC11C \uC0C9\uC744 \uACE0\uB974\uC9C0 \uC54A\uC740 \uCE78\uC5D0 \uC4F0\uB294 \uAE30\uBCF8\uC0C9\uC785\uB2C8\uB2E4.").addDropdown((d) => {
      for (const [k, v] of Object.entries(modeNames)) d.addOption(k, v);
      d.setValue(l.mode).onChange(async (v) => {
        l.mode = v;
        await changed(true);
      });
    });
    this.fontSetting(el, l, changed);
    const dark = !!document.body?.hasClass("theme-dark");
    const fallback = (key, cssVar) => lookPalette(l.mode, dark)?.[key] || themeHex(cssVar);
    const colorSetting = (name, key, cssVar, get, set) => {
      const st = new import_obsidian3.Setting(el).setName(name).setDesc(get() ? "\uC9C1\uC811 \uACE0\uB978 \uC0C9" : "\uAE30\uBCF8\uC0C9");
      st.addColorPicker((c) => c.setValue(get() || fallback(key, cssVar)).onChange(async (v) => {
        set(v);
        st.setDesc("\uC9C1\uC811 \uACE0\uB978 \uC0C9");
        await changed();
      }));
      st.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("\uAE30\uBCF8\uC0C9\uC73C\uB85C").onClick(async () => {
        set("");
        await changed(true);
      }));
    };
    colorSetting("\uBC30\uACBD\uC0C9", "bg", "--background-primary", () => s.bubbleBgColor, (v) => s.bubbleBgColor = v);
    new import_obsidian3.Setting(el).setName("\uBC30\uACBD \uC5C6\uC74C").setDesc("\uCF1C\uBA74 \uBC30\uACBD\uC0C9\uC744 \uCE60\uD558\uC9C0 \uC54A\uACE0 \uB178\uD2B8 \uBC14\uD0D5\uC744 \uADF8\uB300\uB85C \uC501\uB2C8\uB2E4.").addToggle((t) => t.setValue(l.transparent).onChange(async (v) => {
      l.transparent = v;
      await changed();
    }));
    new import_obsidian3.Setting(el).setName("\uB9D0\uD48D\uC120 \uBAA8\uC591").addDropdown((d) => d.addOption("fill", "\uCC44\uC6C0").addOption("outline", "\uD14C\uB450\uB9AC\uB9CC").addOption("folded", "\uC811\uD78C \uB124\uBAA8").setValue(l.bubble).onChange(async (v) => {
      l.bubble = cleanShape(v);
      await changed();
    }));
    colorSetting("\uB0B4 \uB9D0\uD48D\uC120 \uC0C9", "mine", "--interactive-accent", () => s.bubbleMineColor, (v) => s.bubbleMineColor = v);
    colorSetting("\uC0C1\uB300 \uB9D0\uD48D\uC120 \uC0C9", "other", "--background-secondary-alt", () => s.bubbleOtherColor, (v) => s.bubbleOtherColor = v);
    new import_obsidian3.Setting(el).setName("\uC0AC\uB78C\uB9C8\uB2E4 \uB9D0\uD48D\uC120 \uC0C9").setDesc("\uC774\uB984\uB9C8\uB2E4 \uB9D0\uD48D\uC120 \uC0C9\uC744 \uC815\uD569\uB2C8\uB2E4. \uD14C\uB9C8\uBCF4\uB2E4 \uBA3C\uC800 \uC801\uC6A9\uB429\uB2C8\uB2E4.");
    this.speakerColors(el);
    const sizeDesc = () => `\uBCF8\uBB38 \uAE00\uC790 \uD06C\uAE30\uC5D0 \uB300\uD55C \uBE44\uC728\uC785\uB2C8\uB2E4. \uC774\uB984\xB7\uB0A0\uC9DC \uCE69\uACFC \uD3B8\uC9D1 \uBAA8\uB4DC\uB294 \uADF8\uB300\uB85C\uC785\uB2C8\uB2E4. \uC9C0\uAE08: ${s.bubbleFontScale}%`;
    const sizeSetting = new import_obsidian3.Setting(el).setName("\uB9D0\uD48D\uC120 \uAE00\uC790 \uD06C\uAE30").setDesc(sizeDesc());
    sizeSetting.addSlider(
      (sl) => sl.setLimits(70, 130, 5).setValue(s.bubbleFontScale).setDynamicTooltip().onChange(async (v) => {
        s.bubbleFontScale = v;
        sizeSetting.setDesc(sizeDesc());
        await changed();
      })
    );
    sizeSetting.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("100%\uB85C").onClick(async () => {
      s.bubbleFontScale = 100;
      await changed(true);
    }));
    const css = new import_obsidian3.Setting(el).setName("\uCD94\uAC00 CSS").setClass("chimaera-css");
    const cssState = () => pl.lookCss().badCss ? "\uAD04\uD638\uAC00 \uB9DE\uC9C0 \uC54A\uAC70\uB098 @import\uAC00 \uC788\uC5B4 \uC801\uC6A9\uD558\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4." : "\uB9D0\uD48D\uC120 \uD654\uBA74 \uC548\uC5D0\uB9CC \uC801\uC6A9\uB429\uB2C8\uB2E4. \uBBF8\uBBF9 \uBA54\uBAA8\uC7A5\xB7\uCE74\uD1A1\uC6A9 CSS\uB3C4 \uD0A4\uBA54\uB77C \uC774\uB984\uC73C\uB85C \uBC14\uAFD4 \uC501\uB2C8\uB2E4.";
    css.setDesc(cssState());
    css.addTextArea((t) => {
      t.setPlaceholder(".chimaera-bubble { border-radius: 4px; }").setValue(l.css).onChange(async (v) => {
        l.css = v;
        await changed();
        css.setDesc(cssState());
      });
    });
  }
  /** 글꼴: 옵시디언 글꼴, 미믹 고딕, fonts 폴더의 글꼴 파일, 스니펫 글꼴, 직접 입력 */
  fontSetting(el, l, changed) {
    const pl = this.plugin;
    if (!this.snippetsRead) {
      this.snippetsRead = true;
      void pl.loadSnippetFonts().then((list) => {
        if (list.length) this.refreshSoon();
      });
    }
    const files = pl.fontFiles();
    const snips = pl.snippetFontList;
    const known = /* @__PURE__ */ new Set(["", "@mimic", ...files.map((f) => "file:" + f.path), ...snips.map((f) => "name:" + f.family)]);
    const typing = this.typingFont || l.font.startsWith("name:") && !known.has(l.font);
    new import_obsidian3.Setting(el).setName("\uAE00\uAF34").setDesc(`\uBCFC\uD2B8 \uB9E8 \uC704 ${FONT_FOLDER} \uD3F4\uB354(\uBBF8\uBBF9\uACFC \uAC19\uC740 \uD3F4\uB354)\uC758 \uAE00\uAF34 \uD30C\uC77C\uACFC, CSS \uC2A4\uB2C8\uD3AB\uC5D0 @font-face\uB85C \uB123\uC740 \uAE00\uAF34\uB3C4 \uBAA9\uB85D\uC5D0 \uB098\uC635\uB2C8\uB2E4. \uC2A4\uB2C8\uD3AB \uAE00\uAF34\uC740 \uADF8 \uC2A4\uB2C8\uD3AB\uC774 \uCF1C\uC838 \uC788\uC5B4\uC57C \uBCF4\uC785\uB2C8\uB2E4.`).addDropdown((d) => {
      d.addOption("", "\uC635\uC2DC\uB514\uC5B8 \uAE00\uAF34");
      d.addOption("@mimic", "\uBBF8\uBBF9 \uACE0\uB515");
      for (const f of files) d.addOption("file:" + f.path, f.basename);
      for (const f of snips) {
        const on = pl.snippetOn(f.file);
        d.addOption("name:" + f.family, `${f.family} (\uC2A4\uB2C8\uD3AB${on === false ? "\xB7\uAEBC\uC9D0" : ""})`);
      }
      if (!known.has(l.font) && !l.font.startsWith("name:")) d.addOption(l.font, `${fontLabel(l.font)} (\uD30C\uC77C \uC5C6\uC74C)`);
      d.addOption("@type", "\uC9C1\uC811 \uC785\uB825");
      d.setValue(typing ? "@type" : l.font).onChange(async (v) => {
        if (v === "@type") {
          this.typingFont = true;
          this.refreshSoon();
          return;
        }
        this.typingFont = false;
        l.font = v;
        await changed(true);
      });
    });
    if (typing) {
      new import_obsidian3.Setting(el).setName("\uAE00\uAF34 \uC774\uB984").setDesc("\uAE30\uAE30\uC5D0 \uC124\uCE58\uB41C \uAE00\uAF34 \uC774\uB984\uC744 \uC801\uC2B5\uB2C8\uB2E4.").addText((t) => t.setPlaceholder("\uC608: Nanum Gothic").setValue(l.font.startsWith("name:") ? l.font.slice(5) : "").onChange(async (v) => {
        l.font = v.trim() ? "name:" + v.trim() : "";
        await changed();
      }));
    }
  }
  deleteTab(el, save) {
    const pl = this.plugin;
    const s = pl.settings;
    new import_obsidian3.Setting(el).setName("\uC0AD\uC81C").setHeading();
    new import_obsidian3.Setting(el).setName("\uBC31\uB9C1\uD06C \uC9C0\uC6B0\uAE30").setDesc("'\uB9C1\uD06C\uB97C \uB2EC \uAE00 \uD3F4\uB354'\uC5D0\uC11C \uD0A4\uBA54\uB77C\uAC00 \uAC74 \uB9C1\uD06C\uB9CC \uC9C0\uC6C1\uB2C8\uB2E4. \uC190\uC73C\uB85C \uAC74 \uB9C1\uD06C\uB294 \uADF8\uB300\uB85C \uB461\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uC9C0\uC6B0\uAE30").setWarning().onClick(() => pl.removeLinks()));
    new import_obsidian3.Setting(el).setName("\uC778\uB371\uC2A4 \uC9C0\uC6B0\uAE30").setDesc("'\uC778\uB371\uC2A4\uB97C \uB9CC\uB4E4 \uD3F4\uB354'\uC5D0\uC11C \uD0A4\uBA54\uB77C\uAC00 \uB9CC\uB4E0 \uC778\uB371\uC2A4\uB9CC \uD734\uC9C0\uD1B5\uC73C\uB85C \uBCF4\uB0C5\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uC9C0\uC6B0\uAE30").setWarning().onClick(() => pl.removeIndex()));
    new import_obsidian3.Setting(el).setName("\uD0A4\uBA54\uB77C\uAC00 \uB9CC\uB4E0 \uCC44\uD305 \uC9C0\uC6B0\uAE30").setDesc("\uACE0\uB978 \uD3F4\uB354\uC5D0\uC11C \uD0A4\uBA54\uB77C\uAC00 \uC800\uC7A5\uD55C \uCC44\uD305 \uB178\uD2B8\uB97C \uBAA8\uB450 \uD734\uC9C0\uD1B5\uC73C\uB85C \uBCF4\uB0C5\uB2C8\uB2E4. \uB9C1\uD06C\uB97C \uAC78\uC5B4 \uB454 \uD30C\uC77C\uB3C4 \uC9C0\uC6CC\uC9D1\uB2C8\uB2E4. \uC190\uC73C\uB85C \uB9CC\uB4E0 \uAE00\uC740 \uAC74\uB4DC\uB9AC\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uC9C0\uC6B0\uAE30").setWarning().onClick(() => pl.pickDeleteKakao()));
    this.tree(el, "kakaoDel", this.expandedKakaoDel, {
      selected: s.kakaoDelFolders,
      deep: s.kakaoDelDeep,
      off: s.kakaoDelOff,
      onChange: async (sel, deep, off) => {
        s.kakaoDelFolders = sel;
        s.kakaoDelDeep = deep;
        s.kakaoDelOff = off;
        await save();
      }
    });
    new import_obsidian3.Setting(el).setName("\uC5C5\uB370\uC774\uD2B8").setDesc("\uD0A4\uBA54\uB77C \uD138\uAC08\uC774 \uC2DC\uAE30(\uC5C5\uB370\uC774\uD2B8 \uC774\uD6C4)\uC5D0 \uB20C\uB7EC \uC8FC\uC2ED\uC2DC\uC624.").addButton((b) => b.setButtonText("\uC5C5\uB370\uC774\uD2B8").onClick(() => pl.runUpdate()));
    new import_obsidian3.Setting(el).setName("\uC0AC\uC6A9\uBC95").setDesc("\uAE30\uB2A5\uB9C8\uB2E4 \uC4F0\uB294 \uBC95\uC774 \uB4E0 \uB178\uD2B8\uB97C \uBCFC\uD2B8 \uB9E8 \uC704\uC5D0 \uB9CC\uB4E4\uACE0 \uC5FD\uB2C8\uB2E4. \uC2E4\uD589 \uCC3D\uACFC \uBA85\uB839 \uD314\uB808\uD2B8\uC5D0\uC11C\uB3C4 \uB9CC\uB4E4 \uC218 \uC788\uC2B5\uB2C8\uB2E4.").addButton((b) => b.setButtonText("\uC0AC\uC6A9\uBC95 \uB178\uD2B8 \uB9CC\uB4E4\uAE30").onClick(() => void pl.makeGuide()));
  }
  /** 체크 바꾼 직후 다른 칸(제외 노트 목록 등)도 맞춰 다시 그리기 */
  refreshSoon() {
    const top = this.containerEl.scrollTop;
    this.display();
    this.containerEl.scrollTop = top;
  }
};
function themeHex(cssVar) {
  const el = document.body.createDiv();
  el.style.color = `var(${cssVar})`;
  const rgb = getComputedStyle(el).color;
  el.remove();
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb);
  if (!m) return "#888888";
  return "#" + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, "0")).join("");
}
