// 카톡 내보내기 텍스트 읽기
// 지원 양식: 안드로이드 한국어·영어, 아이폰 한국어, 윈도우 PC 한국어·영어
import { P_COUNT, P_DAYS, asList, asNumber, migrate, readProps, setProps, splitFrontmatter, tailStart } from "./marks";

export interface KakaoMessage {
	year: number;
	month: number;
	day: number;
	sender: string;
	content: string;
}

export type KakaoFormat = "mobile-ko" | "mobile-ios" | "mobile-en" | "pc-ko" | "pc-en";

const MONTHS: Record<string, number> = {
	jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
	january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};
const MONTH_NAMES = "(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)";

type Ymd = [number, number, number];

// ── 폰 양식 ── 줄 맨 앞에 날짜·시간이 찍힘
// 안드로이드 한국어: "2020년 2월 18일 오후 8:15, 홍길동 : 언닝"
// 아이폰 한국어:     "2024. 4. 14. 오후 4:30, 홍길동 : 짠" (알림은 "…4:30: 알림")
// 안드로이드 영어:   "14 April 2024 at 4:30 pm, 홍길동 : 짠"
const MOBILE_STAMP: Record<"mobile-ko" | "mobile-ios" | "mobile-en", RegExp> = {
	"mobile-ko": /^(\d{4})년 (\d{1,2})월 (\d{1,2})일 (?:오전|오후) \d{1,2}:\d{2}/,
	"mobile-ios": /^(\d{4})\. (\d{1,2})\. (\d{1,2})\. (?:오전|오후) \d{1,2}:\d{2}/,
	"mobile-en": new RegExp(`^(\\d{1,2}) ${MONTH_NAMES} (\\d{4}) at \\d{1,2}:\\d{2} ?[ap]\\.?m\\.?`, "i"),
};
// 아이폰 날짜 바뀌는 줄
const IOS_DAY_LINE = /^\d{4}년 \d{1,2}월 \d{1,2}일 \S+요일$/;

function stampDate(fmt: "mobile-ko" | "mobile-ios" | "mobile-en", m: RegExpExecArray): Ymd {
	if (fmt === "mobile-en") return [+m[3], MONTHS[m[2].toLowerCase()], +m[1]];
	return [+m[1], +m[2], +m[3]];
}

// ── PC 양식 ── 날짜선 아래에 "[이름] [시간] 내용"
const PC_SEPARATOR: Record<"pc-ko" | "pc-en", RegExp> = {
	"pc-ko": /^-+ (\d{4})년 (\d{1,2})월 (\d{1,2})일 \S+요일 -+$/,
	"pc-en": new RegExp(`^-+ (?:\\S+, )?(\\d{1,2}) ${MONTH_NAMES} (\\d{4}) -+$`, "i"),
};
const PC_MESSAGE: Record<"pc-ko" | "pc-en", RegExp> = {
	"pc-ko": /^\[(.+?)\] \[(?:오전|오후) \d{1,2}:\d{2}\] (.*)$/,
	"pc-en": /^\[(.+?)\] \[\d{1,2}:\d{2}(?: ?[AaPp][Mm])?\] (.*)$/,
};

// PC 양식 알림 문구 (줄 전체가 이 모양 + 그 안 이름이 실제로 말한 사람일 때만 알림)
const PC_SYSTEM_PATTERNS: RegExp[] = [
	/^(.+)님이 (.+)님을 초대했습니다\.$/,
	/^(.+)님이 들어왔습니다\.$/,
	/^(.+)님이 나갔습니다\.$/,
	/^(.+)님을 내보냈습니다\.$/,
	/^채팅방 관리자가 (.+)님을 내보냈습니다\.$/,
	/^(.+)님이 방장이 되어 팀채팅을 시작했어요!$/,
	/^방장이 (.+)님에서 (.+)님으로 변경되었습니다\.$/,
	/^(.+) invited (.+)\.$/,
	/^The host (.+) started the Team Chat\.$/,
];

function isPcSystem(line: string, speakers: Set<string>): boolean {
	for (const re of PC_SYSTEM_PATTERNS) {
		const m = re.exec(line);
		if (!m) continue;
		const names = m.slice(1).flatMap((g) => g.split(/님, |, | and /));
		if (names.some((n) => speakers.has(n))) return true;
	}
	return false;
}

/** 파일 앞부분을 보고 양식 알아내기. 모르면 null */
export function detectFormat(head: string): KakaoFormat | null {
	const lines = head.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n").slice(0, 400);
	const score: Record<KakaoFormat, number> = { "mobile-ko": 0, "mobile-ios": 0, "mobile-en": 0, "pc-ko": 0, "pc-en": 0 };
	for (const l of lines) {
		for (const f of ["mobile-ko", "mobile-ios", "mobile-en"] as const) if (MOBILE_STAMP[f].test(l)) score[f]++;
		for (const f of ["pc-ko", "pc-en"] as const) {
			if (PC_SEPARATOR[f].test(l)) score[f] += 2;
			if (PC_MESSAGE[f].test(l)) score[f]++;
		}
	}
	// PC 영어 메시지 모양은 PC 한국어 날짜선이 있으면 한국어 쪽
	let best: KakaoFormat | null = null;
	for (const f of Object.keys(score) as KakaoFormat[]) if (score[f] > 0 && (!best || score[f] > score[best])) best = f;
	return best;
}

/** PC 양식 알림 거르기용: 실제로 말한 사람 이름 */
export function pcSpeaker(fmt: KakaoFormat, line: string): string | null {
	if (fmt !== "pc-ko" && fmt !== "pc-en") return null;
	const m = PC_MESSAGE[fmt].exec(line);
	return m ? m[1] : null;
}

/** 한 줄씩 넣으면 메시지가 끝날 때마다 내주는 읽기 장치 */
export class KakaoReader {
	private cur: KakaoMessage | null = null;
	private date: Ymd | null = null;
	private started = false;
	private sawMessageToday = false;

	constructor(private fmt: KakaoFormat, private speakers: Set<string> = new Set()) {}

	/** 다 끝난 메시지가 있으면 돌려줌 */
	feed(raw: string): KakaoMessage | null {
		const line = raw.replace(/\r$/, "");
		if (this.fmt === "pc-ko" || this.fmt === "pc-en") return this.feedPc(line);
		return this.feedMobile(line, this.fmt);
	}

	end(): KakaoMessage | null {
		const done = this.cur;
		this.cur = null;
		if (done) done.content = done.content.replace(/\n+$/, "");
		return done;
	}

	private push(msg: KakaoMessage): KakaoMessage | null {
		const done = this.end();
		this.cur = msg;
		return done;
	}

	private append(line: string) {
		if (this.cur) this.cur.content += "\n" + line;
	}

	private feedMobile(line: string, fmt: "mobile-ko" | "mobile-ios" | "mobile-en"): KakaoMessage | null {
		const m = MOBILE_STAMP[fmt].exec(line);
		if (m) {
			this.started = true;
			const [y, mo, d] = stampDate(fmt, m);
			const rest = line.slice(m[0].length);
			// ", 이름 : 내용"이면 메시지, 아니면 날짜 구분선이나 알림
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

	private feedPc(line: string): KakaoMessage | null {
		const fmt = this.fmt as "pc-ko" | "pc-en";
		const sep = PC_SEPARATOR[fmt].exec(line);
		if (sep) {
			this.date = fmt === "pc-en" ? [+sep[3], MONTHS[sep[2].toLowerCase()], +sep[1]] : [+sep[1], +sep[2], +sep[3]];
			this.sawMessageToday = false;
			return this.end();
		}
		if (!this.date) return null; // 머리글
		const m = PC_MESSAGE[fmt].exec(line);
		if (m) {
			this.sawMessageToday = true;
			return this.push({ year: this.date[0], month: this.date[1], day: this.date[2], sender: m[1], content: m[2] });
		}
		if (isPcSystem(line, this.speakers)) return null;
		if (!this.sawMessageToday) return null; // 그날 첫 메시지 전 줄
		this.append(line);
		return null;
	}
}

/** 문자열 통째로 읽기 (작은 파일·테스트용) */
export function parseKakao(raw: string): KakaoMessage[] {
	const text = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
	const fmt = detectFormat(text.slice(0, 65536));
	if (!fmt) return [];
	const lines = text.split("\n");
	const speakers = new Set<string>();
	for (const l of lines) {
		const sp = pcSpeaker(fmt, l);
		if (sp) speakers.add(sp);
	}
	const reader = new KakaoReader(fmt, speakers);
	const out: KakaoMessage[] = [];
	for (const l of lines) {
		const m = reader.feed(l);
		if (m) out.push(m);
	}
	const last = reader.end();
	if (last) out.push(last);
	return out;
}

export interface FormatOptions {
	showNames: boolean;
	nameMap: Map<string, string>;
	speakers: Set<string>; // 비어 있으면 전원
}

export interface DayBlock {
	key: string; // 2024.01.07
	year: number;
	month: number;
	day: number;
	msgs: KakaoMessage[]; // 그날 원본 메시지 전부 (거르기 전)
}

export const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (y: number, m: number, d: number) => `${y}.${pad(m)}.${pad(d)}`;
export const monthKey = (y: number, m: number) => `${y}.${pad(m)}`;
const monthLabel = (y: number, m: number) => `[${String(y).slice(2)}.${pad(m)}]`;
const dayLabel = (y: number, m: number, d: number) => `[${String(y).slice(2)}.${pad(m)}.${pad(d)}]`;

// 그날 원본 메시지가 몇 개 저장됐는지는 속성에 적음 (marks.ts). 본문에는 날짜 라벨만 남음
const DAY_LABEL_RE = /^\[(\d{2})\.(\d{1,2})\.(\d{1,2})\]\s*$/;
const MONTH_LABEL_RE = /^\[(\d{2})\.(\d{1,2})\]\s*$/;

// ── 마크다운 이스케이프 ─────────────────────────────────
// 카톡 글자가 옵시디언 문법(링크·태그·주석·목록 등)으로 읽히지 않게 막음. 주소는 그대로 둠

const URL_RE = /https?:\/\/[^\s<>]+/g;
const MD_SPECIAL = /[\\`*_~=%#\[\]<>|$^&]/g;
const escapeInline = (s: string) => s.replace(MD_SPECIAL, "\\$&");

function escapeSpan(s: string): string {
	let out = "";
	let last = 0;
	for (const m of s.matchAll(URL_RE)) {
		out += escapeInline(s.slice(last, m.index)) + m[0];
		last = m.index! + m[0].length;
	}
	return out + escapeInline(s.slice(last));
}
/** 줄 맨 앞에서만 문법이 되는 것(목록 기호) */
function escapeLineStart(line: string): string {
	return line.replace(/^(\s*)([-+])/, "$1\\$2").replace(/^(\s*\d+)([.)])/, "$1\\$2");
}
export function escapeMarkdown(text: string, atLineStart = true): string {
	return text
		.split("\n")
		.map((l, i) => {
			const e = escapeSpan(l);
			return i > 0 || atLineStart ? escapeLineStart(e) : e;
		})
		.join("\n");
}

export function groupByDay(messages: KakaoMessage[]): DayBlock[] {
	const days = new Map<string, DayBlock>();
	for (const msg of messages) {
		const key = dayKey(msg.year, msg.month, msg.day);
		let block = days.get(key);
		if (!block) {
			block = { key, year: msg.year, month: msg.month, day: msg.day, msgs: [] };
			days.set(key, block);
		}
		block.msgs.push(msg);
	}
	return [...days.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export function renderLines(msgs: KakaoMessage[], opt: FormatOptions): string[] {
	const out: string[] = [];
	for (const msg of msgs) {
		if (opt.speakers.size > 0 && !opt.speakers.has(msg.sender)) continue;
		const name = opt.nameMap.get(msg.sender) ?? msg.sender;
		out.push(
			opt.showNames ? `${escapeMarkdown(name)}: ${escapeMarkdown(msg.content, false)}` : escapeMarkdown(msg.content)
		);
	}
	return out;
}

// ── 일별 파일 ─────────────────────────────────────────

/** 새 일별 파일 내용. 거르고 남은 줄이 없으면 null */
export function buildDayFile(b: DayBlock, opt: FormatOptions): string | null {
	const lines = renderLines(b.msgs, opt);
	if (lines.length === 0) return null;
	return setProps(lines.join("\n") + "\n", { [P_COUNT]: b.msgs.length });
}

/**
 * 이미 있는 일별 파일에 그 뒤 메시지만 이어붙이기.
 * text: 새로 쓸 내용. 그대로 두면 null (옛 주석을 속성으로 옮기기만 한 경우에도 내용이 나옴)
 * extended: 실제로 이어 붙였는지
 */
export function mergeDayFile(cur: string, b: DayBlock, opt: FormatOptions): { text: string | null; extended: boolean } {
	const base = migrate(cur);
	const moved = base === cur ? null : base;
	const props = readProps(base);
	const have = asNumber(props[P_COUNT]);
	// 표시가 없으면 다 저장된 날로 침
	if (have === null || b.msgs.length <= have) return { text: moved, extended: false };

	const { fm, body } = splitFrontmatter(base);
	const lines = body.replace(/\s+$/, "").split("\n");
	if (lines.length === 1 && lines[0] === "") lines.pop();
	// 백링크가 붙인 맨 아래 줄이 있으면 그 위에
	lines.splice(backOverBlank(lines, tailStart(lines, props)), 0, ...renderLines(b.msgs.slice(have), opt));
	return { text: setProps(fm + lines.join("\n") + "\n", { [P_COUNT]: b.msgs.length }), extended: true };
}

// ── 월별·년별 파일 ───────────────────────────────────

interface Entry {
	kind: "day" | "month";
	key: string; // 2024.01.07 또는 2024.01
	line: number;
	count: number | null;
}

function scan(lines: string[], end: number, counts: Map<string, number>): Entry[] {
	const out: Entry[] = [];
	for (let i = 0; i < end; i++) {
		const d = DAY_LABEL_RE.exec(lines[i]);
		if (d) {
			const key = dayKey(2000 + +d[1], +d[2], +d[3]);
			out.push({ kind: "day", key, line: i, count: counts.get(key) ?? null });
			continue;
		}
		const m = MONTH_LABEL_RE.exec(lines[i]);
		if (m) out.push({ kind: "month", key: monthKey(2000 + +m[1], +m[2]), line: i, count: null });
	}
	return out;
}

/** pos 바로 앞의 빈 줄들을 건너뛴 위치 */
function backOverBlank(lines: string[], pos: number): number {
	while (pos > 0 && lines[pos - 1].trim() === "") pos--;
	return pos;
}

function dayBlockLines(b: DayBlock, opt: FormatOptions): string[] | null {
	const lines = renderLines(b.msgs, opt);
	if (lines.length === 0) return null;
	return [dayLabel(b.year, b.month, b.day), ...lines];
}

export function buildPeriodFile(blocks: DayBlock[], opt: FormatOptions, unit: "month" | "year"): string | null {
	return mergePeriodFile(null, blocks, opt, unit).text;
}

/**
 * 월별·년별 파일에 합치기.
 * 이미 있는 날은 그 뒤 메시지만 그날 끝에, 없는 날은 날짜순 자리에 끼움.
 */
export function mergePeriodFile(
	cur: string | null,
	blocks: DayBlock[],
	opt: FormatOptions,
	unit: "month" | "year"
): { text: string | null; added: number; extended: number; skipped: number } {
	const base = cur === null ? "" : migrate(cur);
	const { fm, body } = splitFrontmatter(base);
	const props = readProps(base);
	// 날짜별로 원본 메시지를 몇 개까지 저장했는지
	const counts = new Map<string, number>();
	for (const e of asList(props[P_DAYS]) ?? []) {
		const [k, n] = e.split("=");
		if (k && n !== undefined && /^\d+$/.test(n)) counts.set(k, +n);
	}
	const lines = body.replace(/\s+$/, "").split("\n");
	if (lines.length === 1 && lines[0] === "") lines.pop();
	let added = 0;
	let extended = 0;
	let skipped = 0;

	for (const b of blocks) {
		const end = tailStart(lines, props);
		const entries = scan(lines, end, counts);
		const nextLabelAfter = (line: number) => {
			const e = entries.find((x) => x.line > line);
			return e ? e.line : end;
		};
		const existing = entries.find((e) => e.kind === "day" && e.key === b.key);

		if (existing) {
			if (existing.count === null || b.msgs.length <= existing.count) {
				skipped++;
				continue;
			}
			const add = renderLines(b.msgs.slice(existing.count), opt);
			const at = backOverBlank(lines, nextLabelAfter(existing.line));
			lines.splice(at, 0, ...add);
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
				// 그 달 라벨부터 새로 넣기: 더 늦은 달 앞, 없으면 맨 뒤
				const later = entries.find((e) => e.kind === "month" && e.key > mk);
				const block = [monthLabel(b.year, b.month), ...chunk];
				if (later) lines.splice(later.line, 0, ...block, "");
				else insertAtEnd(lines, end, block);
				added++;
				continue;
			}
			// 그 달 안에서 더 늦은 날 앞, 없으면 그 달 끝
			const nextMonth = entries.find((e) => e.kind === "month" && e.line > monthEntry.line);
			const monthEnd = nextMonth ? nextMonth.line : end;
			const laterDay = entries.find(
				(e) => e.kind === "day" && e.line > monthEntry.line && e.line < monthEnd && e.key > b.key
			);
			if (laterDay) lines.splice(laterDay.line, 0, ...chunk, "");
			else insertAtEnd(lines, monthEnd, chunk);
			added++;
			continue;
		}

		const laterDay = entries.find((e) => e.kind === "day" && e.key > b.key);
		if (laterDay) lines.splice(laterDay.line, 0, ...chunk, "");
		else insertAtEnd(lines, end, chunk);
		added++;
	}

	const bodyText = lines.join("\n").replace(/\s+$/, "") + "\n";
	if (bodyText.trim() === "") return { text: null, added, extended, skipped };
	const days = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
	const text = setProps(fm + bodyText, { [P_DAYS]: days.length ? days : undefined });
	return { text: text === cur ? null : text, added, extended, skipped };
}

/** pos(다음 구역 시작) 앞에 빈 줄 하나 띄우고 끼우기 */
function insertAtEnd(lines: string[], pos: number, chunk: string[]) {
	const at = backOverBlank(lines, pos);
	const lead = at > 0 ? [""] : [];
	const trail = at < lines.length && lines[at].trim() !== "" ? [""] : [];
	lines.splice(at, 0, ...lead, ...chunk, ...trail);
}
