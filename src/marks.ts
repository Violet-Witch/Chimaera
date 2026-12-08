// 키메라가 파일에 남기는 표시 (1.2.0부터 속성에 적음)
//
// 1.0.0까지는 본문에 주석(<!--chimaera-...-->)으로 적었다. 본문을 지우다 같이 날아가는 일이 있어서 속성으로 옮김.
// 옛 주석은 migrate()가 속성으로 옮긴다. 키메라가 파일을 건드릴 때마다, 그리고 설정의 '업데이트' 버튼으로.
//
// 속성 값은 한 줄 JSON으로 쓴다(JSON은 YAML로도 읽힘). 읽을 때는 옵시디언의 YAML 해석기를 쓴다.
// 사용자가 다른 속성을 고쳐서 옵시디언이 속성 칸을 통째로 다시 써도(모양이 바뀌어도) 읽을 수 있게.
import { parseYaml } from "obsidian";

export const P_COUNT = "chimaera-count"; // 일별 카톡 파일: 그날 원본 메시지 개수
export const P_DAYS = "chimaera-days"; // 월별·년별 카톡 파일: ["2024.01.05=12", …] 날짜별 원본 메시지 개수
export const P_LINKS = "chimaera-links"; // 맨 아래 줄 방식: 그 줄에 있는 링크 속 글자들 ["보라", "인물/민영|민영"]
export const P_INLINE = "chimaera-inline"; // 제자리 방식: 건 링크 기록. 기록 하나가 JSON 글자 하나
export const P_INDEX = "chimaera-index"; // 키메라가 만든 인덱스 파일
export const P_ROOM = "chimaera-room"; // 채팅방 노트(2.2.0): 방 이름들과 저장 설정 (rooms.ts)

// ── 속성 칸 읽고 쓰기 ─────────────────────────────────

export function splitFrontmatter(text: string): { fm: string; body: string } {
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

/** 속성 칸 안쪽 줄들 (위아래 --- 빼고) */
function innerLines(fm: string): string[] {
	const lines = fm.replace(/\r?\n$/, "").split(/\r?\n/);
	return lines.slice(1, -1);
}

export function readProps(text: string): Record<string, unknown> {
	const { fm } = splitFrontmatter(text);
	if (!fm) return {};
	try {
		const o = parseYaml(innerLines(fm).join("\n"));
		return o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}

export const asNumber = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const asList = (v: unknown): string[] | null => (Array.isArray(v) ? v.map((x) => String(x)) : null);

/** 키메라가 저장한 카톡 파일인지 (일별·월별·년별, 1.0.0 옛 표시 포함) */
export const isKakaoFile = (text: string): boolean => {
	const p = readProps(text);
	return asNumber(p[P_COUNT]) !== null || asList(p[P_DAYS]) !== null || /<!--chimaera-count:\d+-->/.test(text);
};

/**
 * 속성 넣기·바꾸기·빼기 (값이 undefined면 뺌). 다른 속성 줄은 글자 그대로 둔다.
 * 키메라 속성만 있던 속성 칸은 다 빼고 나면 칸째로 없앤다(표시를 지우면 원래 글 그대로 돌아오게).
 */
export function setProps(text: string, changes: Record<string, unknown>): string {
	const { fm, body } = splitFrontmatter(text);
	const eol = fm.includes("\r\n") ? "\r\n" : "\n";
	const inner = fm ? innerLines(fm) : [];
	const before = inner.join("\n");
	let removed = false;

	for (const [key, value] of Object.entries(changes)) {
		const start = inner.findIndex((l) => l.startsWith(key + ":"));
		if (start !== -1) {
			// 그 속성의 줄 + 딸린 줄(들여 쓴 줄, 목록 줄)까지
			let end = start + 1;
			while (end < inner.length && /^(\s|-(\s|$))/.test(inner[end])) end++;
			inner.splice(start, end - start);
			removed = true;
		}
		if (value !== undefined) inner.push(`${key}: ${JSON.stringify(value)}`);
	}

	if (inner.join("\n") === before) return text;
	if (inner.length === 0 && (removed || !fm)) return body;
	return ["---", ...inner, "---"].join(eol) + eol + body;
}

// ── 맨 아래 링크 줄 찾기 ──────────────────────────────

export const linksLine = (items: string[]) => items.map((i) => `[[${i}]]`).join(" ");
const LINKS_ONLY = /^(?:\[\[[^\[\]]+\]\]\s*)+$/;
const linkItems = (line: string) => [...line.matchAll(/\[\[([^\[\]]+)\]\]/g)].map((m) => m[1]);

/** 본문 줄들 중 키메라가 붙인 맨 아래 링크 줄의 위치. 못 찾으면 -1 */
export function findLinksLine(lines: string[], items: string[]): number {
	const want = linksLine(items);
	for (let i = lines.length - 1; i >= 0; i--) if (lines[i].trim() === want) return i;
	// 인물 파일 이름이 바뀌어 옵시디언이 줄 안 링크를 고쳐 놓은 경우:
	// 글의 마지막 줄이 링크만 있는 줄이고 개수가 같으면 그 줄로 봄
	let last = lines.length - 1;
	while (last >= 0 && lines[last].trim() === "") last--;
	if (last >= 0 && LINKS_ONLY.test(lines[last].trim()) && linkItems(lines[last]).length === items.length) return last;
	return -1;
}

/** 본문 줄들에서 키메라의 맨 아래 링크 줄이 시작하는 곳. 없으면 끝 (카톡을 이어 붙일 때 그 줄 위에 넣으려고) */
export function tailStart(lines: string[], props: Record<string, unknown>): number {
	const items = asList(props[P_LINKS]);
	const i = items ? findLinksLine(lines, items) : -1;
	return i === -1 ? lines.length : i;
}

// ── 옛 주석 → 속성 ────────────────────────────────────

const OLD_LINK_LINE = "<!--char-links-->";
const OLD_INDEX = "<!--chimaera-index-->";
const OLD_INLINE_RE = /^<!--chimaera-inline:(.*)-->$/;
const OLD_COUNT_LINE_RE = /^<!--chimaera-count:(\d+)-->$/;
const OLD_DAY_LABEL_RE = /^(\[(\d{2})\.(\d{1,2})\.(\d{1,2})\])\s*<!--chimaera-count:(\d+)-->\s*$/;
const pad = (n: number) => String(n).padStart(2, "0");

export const hasOldMarks = (text: string) => text.includes("<!--chimaera-") || text.includes(OLD_LINK_LINE);

/** 줄 하나를 빼고, 그 바로 위에 띄워 둔 빈 줄들도 같이 뺌 */
function dropLine(lines: string[], i: number) {
	lines.splice(i, 1);
	while (i > 0 && lines[i - 1].trim() === "") lines.splice(--i, 1);
}

/** 1.0.0까지의 주석 표시를 속성으로 옮긴 글. 옮길 게 없으면 받은 글 그대로 */
export function migrate(text: string): string {
	if (!hasOldMarks(text)) return text;
	const { fm, body } = splitFrontmatter(text);
	const props = readProps(text);
	const lines = body.split("\n");
	const changes: Record<string, unknown> = {};

	// 인덱스
	const ix = lines.findIndex((l) => l.trim() === OLD_INDEX);
	if (ix !== -1) {
		dropLine(lines, ix);
		changes[P_INDEX] = true;
	}

	// 제자리 기록
	const records: string[] = [];
	for (let i = lines.length - 1; i >= 0; i--) {
		const m = OLD_INLINE_RE.exec(lines[i].trim());
		if (!m) continue;
		try {
			records.unshift(...(JSON.parse(m[1]) as unknown[]).map((r) => JSON.stringify(r)));
		} catch {
			/* 망가진 기록은 버림 (전에도 못 읽던 것) */
		}
		dropLine(lines, i);
	}
	if (records.length) changes[P_INLINE] = [...(asList(props[P_INLINE]) ?? []), ...records];

	// 맨 아래 링크 줄: 주석만 떼고 줄은 둠
	for (let i = 0; i < lines.length; i++) {
		if (!lines[i].includes(OLD_LINK_LINE)) continue;
		lines[i] = lines[i].replace(OLD_LINK_LINE, "").replace(/\s+$/, "");
		changes[P_LINKS] = linkItems(lines[i]);
	}

	// 카톡 개수: 월별·년별은 날짜 라벨 뒤, 일별은 혼자 있는 줄
	const days = new Map<string, number>();
	for (const e of asList(props[P_DAYS]) ?? []) {
		const [k, n] = e.split("=");
		if (k && n !== undefined && /^\d+$/.test(n)) days.set(k, +n);
	}
	let period = false;
	for (let i = 0; i < lines.length; i++) {
		const m = OLD_DAY_LABEL_RE.exec(lines[i]);
		if (!m) continue;
		lines[i] = m[1];
		days.set(`${2000 + +m[2]}.${pad(+m[3])}.${pad(+m[4])}`, +m[5]);
		period = true;
	}
	if (period) {
		changes[P_DAYS] = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => `${k}=${n}`);
	} else {
		const ci = lines.findIndex((l) => OLD_COUNT_LINE_RE.test(l.trim()));
		if (ci !== -1) {
			changes[P_COUNT] = +OLD_COUNT_LINE_RE.exec(lines[ci].trim())![1];
			dropLine(lines, ci);
		}
	}

	if (Object.keys(changes).length === 0) return text;
	let next = lines.join("\n");
	if (body.endsWith("\n") && !next.endsWith("\n")) next += "\n";
	return setProps(fm + next, changes);
}
