// 저장 단위(일별·월별·년별)나 년·월 폴더가 바뀐 채팅방의 카톡 노트를 새 모양으로 다시 나누기 (순수 글자 처리)
//
// 블록 ID(kYYMMDD-NNN)는 날짜와 그날 순번이라 어느 단위로 저장해도 같음.
// 그래서 날짜 라벨로 하루치씩 떼어 새 노트에 옮겨 담고, 노트를 가리키던 링크(책갈피·답장)는 블록 ID의 날짜로 새 노트를 찾아 고침.
import { KakaoUnit } from "./rooms";
import { DAY_LABEL_RE, MONTH_LABEL_RE, dayLabel, monthLabel } from "./kakao";
import { InlineRecord, linkString } from "./links";
import { P_COUNT, P_DAYS, P_INLINE, P_LINKS, asList, asNumber, linksLine, migrate, readProps, setProps, splitFrontmatter, tailStart } from "./marks";
import { blockIdNumber, splitBlockId, titleDate } from "./chat";

/** 하루치 */
export interface DayPiece {
	key: string; // 2024.01.05
	count: number | null; // 그날 원본 메시지 개수 (속성에 적힌 것)
	lines: string[]; // 날짜 라벨 뺀 본문 줄
}

/** 노트 하나를 뜯은 것 */
export interface NoteParts {
	days: DayPiece[];
	links: string[]; // 맨 아래 링크 줄의 링크 속 글자들
	inline: string[]; // 제자리 링크 기록 (JSON 글자)
	props: string[][]; // 키메라 것이 아닌 속성 줄 묶음 (속성마다 줄들)
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 카톡 노트 종류: 속성으로. 년별은 제목이 YYYY */
export function noteKind(basename: string, props: Record<string, unknown>): KakaoUnit | null {
	if (asNumber(props[P_COUNT]) !== null) return "day";
	if (asList(props[P_DAYS]) !== null) return /^\d{4}$/.test(basename) ? "year" : "month";
	return null;
}

/** 그 단위로 저장했을 때 노트 이름: 2024.01.05 / 2024.01 / 2024 */
export function unitKey(unit: KakaoUnit, day: string): string {
	return unit === "day" ? day : unit === "month" ? day.slice(0, 7) : day.slice(0, 4);
}

/** 가져오기(main.ts importKakaoLines)가 그 날을 저장하는 경로. key: 노트 이름 (unitKey) */
export function layoutPath(base: string, unit: KakaoUnit, dateFolders: boolean, key: string): string {
	const y = key.slice(0, 4);
	let folder = base;
	if (unit === "day" && dateFolders) folder = [base, y, key.slice(0, 7)].filter((x) => x).join("/");
	else if (unit === "month" && dateFolders) folder = [base, y].filter((x) => x).join("/");
	return folder ? `${folder}/${key}.md` : `${key}.md`;
}

const trimBlank = (lines: string[]) => {
	let a = 0;
	let b = lines.length;
	while (a < b && lines[a].trim() === "") a++;
	while (b > a && lines[b - 1].trim() === "") b--;
	return lines.slice(a, b);
};

const isOurProp = (key: string) => key.startsWith("chimaera-");

/** 속성 칸 안쪽 줄들 → 속성마다 줄 묶음 */
function propBlocks(fm: string): { key: string; lines: string[] }[] {
	if (!fm) return [];
	const inner = fm.replace(/\r?\n$/, "").split(/\r?\n/).slice(1, -1);
	const out: { key: string; lines: string[] }[] = [];
	for (const l of inner) {
		const m = /^([^\s:#-][^:]*):/.exec(l);
		if (m || !out.length) out.push({ key: m ? m[1].trim() : "", lines: [l] });
		else out[out.length - 1].lines.push(l);
	}
	return out;
}

/** 카톡 노트 → 하루치들 + 표시. 날을 알 수 없으면 null (일별인데 제목이 날짜가 아님, 월별인데 날짜 라벨이 없음) */
export function splitNote(text: string, basename: string): NoteParts | null {
	const base = migrate(text);
	const props = readProps(base);
	const kind = noteKind(basename, props);
	if (!kind) return null;
	const { fm, body } = splitFrontmatter(base);
	const lines = body.replace(/\s+$/, "").split("\n").map((l) => l.replace(/\r$/, ""));
	const head = lines.slice(0, tailStart(lines, props));
	const days: DayPiece[] = [];
	if (kind === "day") {
		const key = titleDate(basename);
		if (!key) return null;
		days.push({ key, count: asNumber(props[P_COUNT]), lines: trimBlank(head) });
	} else {
		const counts = new Map<string, number>();
		for (const e of asList(props[P_DAYS]) ?? []) {
			const [k, n] = e.split("=");
			if (k && n !== undefined && /^\d+$/.test(n)) counts.set(k, +n);
		}
		const pre: string[] = []; // 첫 날짜 라벨 앞 글 (직접 적은 것) → 첫날에 붙임
		let cur: DayPiece | null = null;
		for (const l of head) {
			const d = DAY_LABEL_RE.exec(l);
			if (d) {
				const key = `${2000 + +d[1]}.${pad(+d[2])}.${pad(+d[3])}`;
				cur = { key, count: counts.get(key) ?? null, lines: [] };
				days.push(cur);
				continue;
			}
			if (MONTH_LABEL_RE.test(l)) continue;
			(cur ? cur.lines : pre).push(l);
		}
		if (!days.length) return null;
		days[0].lines.unshift(...trimBlank(pre), ...(trimBlank(pre).length ? [""] : []));
		for (const p of days) p.lines = trimBlank(p.lines);
	}
	return {
		days,
		links: asList(props[P_LINKS]) ?? [],
		inline: asList(props[P_INLINE]) ?? [],
		props: propBlocks(fm).filter((b) => !isOurProp(b.key)).map((b) => b.lines),
	};
}

/** 빈 줄로 나뉜 덩어리들 */
function chunks(lines: string[]): string[][] {
	const out: string[][] = [];
	let cur: string[] = [];
	for (const l of lines) {
		if (l.trim() === "") {
			if (cur.length) out.push(cur);
			cur = [];
		} else cur.push(l);
	}
	if (cur.length) out.push(cur);
	return out;
}

const chunkId = (c: string[]) => splitBlockId(c[c.length - 1]).id;

/** 같은 날이 노트 두 곳에 있으면 합침: 블록 ID가 같은 메시지는 한 번만 */
export function mergePieces(a: DayPiece, b: DayPiece): DayPiece {
	const seen = new Set(chunks(a.lines).map(chunkId).filter((x) => x));
	const extra = chunks(b.lines).filter((c) => {
		const id = chunkId(c);
		return !id || !seen.has(id);
	});
	const lines = [...a.lines];
	for (const c of extra) lines.push(...(lines.length ? [""] : []), ...c);
	const count = a.count === null ? b.count : b.count === null ? a.count : Math.max(a.count, b.count);
	return { key: a.key, count, lines };
}

/** 개수 표시가 없으면 본문의 가장 큰 블록 순번으로 */
const countOf = (p: DayPiece) => p.count ?? Math.max(0, ...p.lines.map((l) => blockIdNumber(splitBlockId(l).id ?? "") ?? 0));

/**
 * 하루치들 → 새 노트 글. 가져오기(kakao.ts buildDayFile·mergePeriodFile)와 같은 모양.
 * days는 날짜순, 모두 한 노트에 들어갈 것. 본문이 비면 null
 */
export function buildNote(unit: KakaoUnit, days: DayPiece[], links: string[], inline: string[], props: string[][]): string | null {
	const lines: string[] = [];
	let month = "";
	for (const p of days) {
		if (unit === "day") {
			lines.push(...p.lines);
			continue;
		}
		if (!p.lines.length) continue;
		const y = +p.key.slice(0, 4);
		const m = +p.key.slice(5, 7);
		const d = +p.key.slice(8, 10);
		if (unit === "year" && p.key.slice(0, 7) !== month) {
			if (lines.length) lines.push("");
			lines.push(monthLabel(y, m));
			month = p.key.slice(0, 7);
		} else if (lines.length) lines.push("");
		lines.push(dayLabel(y, m, d), "", ...p.lines);
	}
	if (!lines.some((l) => l.trim() !== "")) return null;
	let body = lines.join("\n");
	const uniq = [...new Set(links)];
	if (uniq.length) body += "\n\n" + linksLine(uniq);
	body += "\n";
	const keep = [...new Set(inline)].filter((r) => {
		try {
			return body.includes(linkString(JSON.parse(r) as InlineRecord));
		} catch {
			return false;
		}
	});
	const fm = props.length ? ["---", ...props.flat(), "---"].join("\n") + "\n" : "";
	const kept = days.filter((p) => p.lines.length);
	return setProps(fm + body, {
		[P_COUNT]: unit === "day" ? countOf(kept[0] ?? days[0]) : undefined,
		[P_DAYS]: unit === "day" ? undefined : kept.map((p) => `${p.key}=${countOf(p)}`),
		[P_LINKS]: uniq.length ? uniq : undefined,
		[P_INLINE]: keep.length ? keep : undefined,
	});
}

/** 같은 이름의 속성 묶음은 처음 것만 */
export function mergeProps(groups: string[][][]): string[][] {
	const seen = new Set<string>();
	const out: string[][] = [];
	for (const g of groups)
		for (const b of g) {
			const key = /^([^:]*):/.exec(b[0])?.[1].trim() ?? b[0];
			if (seen.has(key)) continue;
			seen.add(key);
			out.push(b);
		}
	return out;
}

// ── 링크 고치기 ────────────────────────────────────────

export interface LinkHit {
	embed: boolean; // ![[…]]
	wiki: boolean; // [[…]] (아니면 [글](경로))
	path: string; // 링크 경로 (# 앞, 마크다운 링크는 풀어 쓴 것)
	sub: string; // #^k240105-003 같은 뒷부분 ("" 가능)
	alias: string | null; // [[…|별명]]의 별명, 마크다운 링크의 글
}

const WIKI = /(!?)\[\[([^\[\]|#]*)(#[^\[\]|]*)?(?:\|([^\[\]]*))?\]\]/g;
const MD = /(!?)\[((?:\\.|[^\[\]\\])*)\]\((<[^<>]*>|[^()\s<>]*)\)/g;
const CODE = /(?<!\\)```[\s\S]*?(?<!\\)```|(?<!\\)`[^`\n]*(?<!\\)`/g;

function decode(s: string): string {
	try {
		return decodeURI(s);
	} catch {
		return s;
	}
}

/** 노트를 가리키는 링크(위키·마크다운)를 하나씩 바꿈. fn이 null이면 그대로. 코드 안은 안 건드림 */
export function relink(text: string, fn: (h: LinkHit) => string | null): string {
	const code: [number, number][] = [...text.matchAll(CODE)].map((m) => [m.index!, m.index! + m[0].length]);
	const inCode = (i: number) => code.some(([a, b]) => i >= a && i < b);
	type Hit = { start: number; end: number; rep: string };
	const hits: Hit[] = [];
	for (const m of text.matchAll(WIKI)) {
		if (inCode(m.index!)) continue;
		const rep = fn({ embed: m[1] === "!", wiki: true, path: m[2], sub: m[3] ?? "", alias: m[4] ?? null });
		if (rep !== null) hits.push({ start: m.index!, end: m.index! + m[0].length, rep });
	}
	for (const m of text.matchAll(MD)) {
		if (inCode(m.index!) || hits.some((h) => m.index! < h.end && m.index! + m[0].length > h.start)) continue;
		const raw = m[3].replace(/^<|>$/g, "");
		if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue; // 주소(https: 등)
		const at = raw.indexOf("#");
		const path = decode(at === -1 ? raw : raw.slice(0, at));
		const sub = at === -1 ? "" : decode(raw.slice(at));
		const rep = fn({ embed: m[1] === "!", wiki: false, path, sub, alias: m[2] });
		if (rep !== null) hits.push({ start: m.index!, end: m.index! + m[0].length, rep });
	}
	hits.sort((a, b) => b.start - a.start);
	let out = text;
	for (const h of hits) out = out.slice(0, h.start) + h.rep + out.slice(h.end);
	return out;
}

/** 링크 뒷부분이 키메라 블록이면 그 날 YYYY.MM.DD */
export function subDate(sub: string): string | null {
	const m = /^#\^k(\d{2})(\d{2})(\d{2})-\d+$/.exec(sub.trim());
	return m ? `20${m[1]}.${m[2]}.${m[3]}` : null;
}
