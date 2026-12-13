// 카톡 노트 줄 읽기 (말풍선 보기·키메라 검색이 같이 씀). 순수 글자 처리라 옵시디언 없이 테스트됨
//
// 키메라가 저장한 카톡 본문 모양 (kakao.ts renderLines):
//   이름: 내용          ← 메시지 첫 줄 (이름·내용은 마크다운 이스케이프됨)
//   이어지는 줄          ← 여러 줄 메시지의 다음 줄 (이름 없음)
//   [24.01.05]          ← 월별·년별 파일의 날짜 라벨
//   [24.01]             ← 년별 파일의 달 라벨
//   [[보라]] [[달]]      ← 백링크 맨 아래 줄
// 제자리 백링크는 이름 자리도 [[인물/보라|보라]]: 처럼 바꿔 놓을 수 있음
//
// 2.2.0부터는 메시지 하나가 옵시디언 블록 하나 (책갈피용):
//   메시지 사이에 빈 줄, 메시지 마지막 줄 끝에 블록 ID " ^k240105-003",
//   메시지 안의 빈 줄은 ZWNJ(\u200C, 폭 없는 글자)만 있는 줄로 저장해서 블록이 끊기지 않게 함

// reply: 메시지 바로 위(빈 줄 없이)에 붙인 책갈피 링크 한 줄. 바로 아래 메시지가 그 메시지에 단 답장 (3.1.0)
export type ChatKind = "start" | "cont" | "day" | "month" | "links" | "blank" | "plain" | "reply";

export interface ChatLine {
	kind: ChatKind;
	speaker: string | null; // 보이는 이름 (이스케이프·링크 푼 것). 이어지는 줄은 앞 메시지 이름
	text: string; // 보이는 글자 (이름 뗀 내용, 이스케이프 푼 것)
	nameLen: number; // 보이는 글자 기준 "이름: " 길이 (start만, 화면에서 떼어 낼 때 씀)
	date: string | null; // 라벨에서 읽은 날짜 YYYY.MM.DD (월별·년별), 없으면 null
	id: string | null; // 이 줄 끝에 붙은 블록 ID (^ 뺀 것), 없으면 null
	reply?: string; // start: 이 메시지가 답장이면 원래 메시지 링크 (바로 위 reply 줄의 글자 그대로)
}

// ── 답장 (3.1.0) ──────────────────────────────────────
// 책갈피 링크([[노트#^ID]] 또는 [글](노트.md#^ID)) 한 줄 + 바로 아래 메시지 = 그 메시지에 단 답장

const REPLY_WIKI = /^\[\[([^\[\]|#]*)#\^([A-Za-z0-9-]+)(?:\|[^\[\]]*)?\]\]$/;
const REPLY_MD = /^\[[^\[\]]*\]\((<[^<>]*>|[^()\s<>]*)\)$/;

/** 답장 링크 한 줄이면 원래 메시지의 노트 링크 경로와 블록 ID. 아니면 null. 같은 노트 안 링크([[#^ID]])는 경로가 "" */
export function replyTarget(line: string): { path: string; id: string } | null {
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
		/* 그대로 */
	}
	return { path, id: raw.slice(at + 2) };
}

const DAY_LABEL = /^\[(\d{2})\.(\d{1,2})\.(\d{1,2})\]\s*(?:<!--chimaera-count:\d+-->)?\s*$/;
const MONTH_LABEL = /^\[(\d{2})\.(\d{1,2})\]\s*$/;
const LINKS_ONLY = /^(?:\[\[[^\[\]]+\]\]\s*)+$/;
const OLD_COMMENT = /^<!--chimaera-[^>]*-->$|^<!--char-links-->$/;
const NAME_LINE = /^(.+?): (.*)$|^(.+?):$/;

const pad = (n: number) => String(n).padStart(2, "0");

// ── 블록 (2.2.0) ──────────────────────────────────────

/**
 * 메시지 안 빈 줄 자리에 넣는 글자: ZWNJ(\u200C, 폭 없는 비결합자).
 * 옵시디언 읽기 모드·블록 판단은 JS trim(=\s)으로 빈 줄을 가려서 NBSP(\u00A0) 줄은 빈 줄로 보고 문단을 끊음.
 * ZWNJ는 \s가 아니라 문단이 안 끊기고, 편집기도 빨간 점(특수 문자 표시)으로 그리지 않음(\u200B는 그림).
 */
export const GAP = "\u200C";
export const NBSP = "\u00A0"; // 이름 없이 저장할 때 들여 쓴 첫 줄의 공백 자리에만 씀
const GAP_CHARS = /[\u200C\u00A0]/; // 2.2.0 시험판은 NBSP로 저장했음 → 같이 읽음
// 카톡 글자 속 ^는 \^로 이스케이프되므로, 줄 끝의 " ^글자"는 늘 블록 ID
const BLOCK_ID = /[ \t]\^([A-Za-z0-9-]+)$/;

/** 줄 끝 블록 ID 떼기 */
export function splitBlockId(line: string): { text: string; id: string | null } {
	const m = BLOCK_ID.exec(line);
	return m ? { text: line.slice(0, m.index), id: m[1] } : { text: line, id: null };
}

/** 메시지 안 빈 줄 자리 (ZWNJ 또는 시험판의 NBSP만 있는 줄) */
export const isGapLine = (line: string) => GAP_CHARS.test(line) && line.replace(/\u200C/g, "").trim() === "";

/** 키메라가 붙이는 블록 ID: 날짜 + 그날 원본 메시지 순번 (1부터). 날짜를 모르면 k-003 */
export function makeBlockId(date: string | null, n: number): string {
	const num = String(n).padStart(3, "0");
	const m = date ? /^\d{2}(\d{2})\.(\d{2})\.(\d{2})$/.exec(date) : null;
	return m ? `k${m[1]}${m[2]}${m[3]}-${num}` : `k-${num}`;
}

/** makeBlockId로 만든 ID의 순번. 아니면 null */
export function blockIdNumber(id: string): number | null {
	const m = /^k(?:\d{6})?-(\d+)$/.exec(id);
	return m ? +m[1] : null;
}

/** chat[start]에서 시작하는 메시지의 블록 ID (마지막 것). 없으면 null */
/** 메시지 블록 ID가 붙은 줄 번호 (messageBlockId와 같은 줄). 없으면 -1 */
export function messageBlockLine(chat: ChatLine[], start: number): number {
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

export function messageBlockId(chat: ChatLine[], start: number): string | null {
	let id = chat[start]?.id ?? null;
	for (let j = start + 1; j < chat.length; j++) {
		const k = chat[j].kind;
		if (k === "cont") {
			id = chat[j].id ?? id;
			continue;
		}
		if (k === "blank") continue; // 옛 모양: 빈 줄 뒤 이어지는 줄까지 한 메시지
		break;
	}
	return id;
}

/** 마크다운 이스케이프 풀기 (kakao.ts escapeMarkdown 반대) */
export function unescapeMd(s: string): string {
	return s.replace(/\\([\\`*_~=%#\[\]<>|$^&+\-.)])/g, "$1");
}

/** 위키링크를 보이는 글자로: [[a|b]] → b, [[인물/a]] → a */
export function linkDisplay(s: string): string {
	return s.replace(/\[\[([^\[\]|]+)(?:\|([^\[\]]*))?\]\]/g, (_m, target: string, alias?: string) =>
		alias !== undefined ? alias : target.replace(/^.*\//, "").replace(/#.*$/, "")
	);
}

/** 화면에 보이는 글자 */
export const visible = (s: string) => linkDisplay(unescapeMd(s));

/** 줄 맨 앞 "이름: " 후보. 없으면 null */
export function namePrefix(line: string): { raw: string; rest: string } | null {
	const m = NAME_LINE.exec(line);
	if (!m) return null;
	const raw = m[1] ?? m[3];
	// 이름에 링크 아닌 대괄호나 줄 앞 기호가 섞인 건 이름으로 안 봄
	if (/^\s/.test(raw) || raw.length > 60) return null;
	return { raw, rest: m[2] ?? "" };
}

/**
 * 2.2.0 블록 메시지의 안쪽 줄(첫 줄 말고)인지, 줄마다.
 * 빈 줄 없이 이어진 덩어리(메시지 안 빈 줄 자리 포함)의 마지막 줄에만 키메라 블록 ID가 있으면 그 덩어리는 메시지 하나.
 * 그래서 안쪽 줄이 "엄마: (말)"처럼 이름 모양이어도 새 메시지가 아님 (인용한 대사 보호).
 * ID가 없는 덩어리(2.1까지의 모양)는 전부 false → 예전처럼 이름 판단.
 */
export function blockInner(lines: string[]): boolean[] {
	const inner = lines.map(() => false);
	const blank = (l: string) => l.trim() === "" && !isGapLine(l);
	let i = 0;
	while (i < lines.length) {
		if (blank(lines[i])) {
			i++;
			continue;
		}
		let j = i;
		while (j < lines.length && !blank(lines[j])) j++;
		const ours: number[] = [];
		for (let k = i; k < j; k++) {
			const id = splitBlockId(lines[k].replace(/\r$/, "")).id;
			if (id && blockIdNumber(id) !== null) ours.push(k);
		}
		// 맨 위가 답장 링크 줄이면 그 아래 줄부터가 메시지
		const s0 = j - i >= 2 && replyTarget(lines[i].replace(/\r$/, "")) ? i + 1 : i;
		const first = lines[s0].replace(/\r$/, "");
		const label = DAY_LABEL.test(first) || MONTH_LABEL.test(first);
		if (!label && ours.length === 1 && ours[0] === j - 1) for (let k = s0 + 1; k < j; k++) inner[k] = true;
		i = j;
	}
	return inner;
}

/** 본문 줄들에서 이름 후보가 몇 번 나오는지 (보이는 이름 기준). 블록 메시지 안쪽 줄은 안 셈 */
export function countNames(lines: string[]): Map<string, number> {
	const out = new Map<string, number>();
	const inner = blockInner(lines);
	for (let i = 0; i < lines.length; i++) {
		if (inner[i]) continue;
		const p = namePrefix(splitBlockId(lines[i].replace(/\r$/, "")).text);
		if (p) {
			const n = visible(p.raw);
			out.set(n, (out.get(n) ?? 0) + 1);
		}
	}
	return out;
}

/**
 * 본문 줄 → 말풍선용 줄.
 * "이름: "으로 시작하면 기본은 새 메시지. 다만 카톡 노트들에서 모은 이름 목록(known)이 있는데 거기 없고,
 * 이 파일에서도 한 번뿐이고, 앞에 메시지가 있으면 앞 메시지에 이어지는 줄로 봄 ("참고: 내일" 같은 내용 보호).
 * 이름 목록을 아직 못 모았으면(빈 목록) 모두 새 메시지로 봄.
 * names: 설정의 '이름' 목록(체크한 이름 + 가져올 때 자동으로 적은 이름). 비어 있지 않으면 여기 있는 말만 이름으로 봄
 *        (샵검색: #…, 장점: … 같은 내용 줄을 이름으로 오해하지 않게). 비어 있으면 위 규칙으로 키메라가 판단
 *
 * 키메라는 날마다 첫 줄을 늘 "이름: "으로 저장함('이름 표시'를 켰을 때). 그래서 날짜 라벨 뒤(일별은 파일 맨 앞)
 * 첫 줄이 이름으로 시작하지 않으면 그날은 이름 없이 저장된 것으로 보고 통째로 평범한 글로 둠.
 * (이름 없는 수천 줄 사이에 "그 이후: …" 한 줄이 끼어 있어도 말풍선으로 묶지 않게)
 */
export function parseChat(lines: string[], known: ReadonlySet<string> = new Set(), names: ReadonlySet<string> = new Set()): ChatLine[] {
	const counts = countNames(lines);
	const out: ChatLine[] = [];
	let speaker: string | null = null;
	let label: string | null = null;
	let inMessage = false;
	let block: "unknown" | "named" | "nameless" = "unknown";
	const inner = blockInner(lines);
	for (let idx = 0; idx < lines.length; idx++) {
		const { text: line, id } = splitBlockId(lines[idx].replace(/\r$/, ""));
		const base = { speaker: null as string | null, text: "", nameLen: 0, date: label, id };
		// 메시지 안 빈 줄 자리(ZWNJ 줄): 말풍선 안 빈 줄
		if (isGapLine(line) && inMessage) {
			out.push({ ...base, kind: "cont", speaker, text: "" });
			continue;
		}
		// 블록 메시지 안쪽 줄: 이름 모양이어도 이어지는 줄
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
			label = `${2000 + +d[1]}.${pad(+d[2])}.${pad(+d[3])}`;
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
			out.push({ ...base, kind: "month", text: `${2000 + +mo[1]}.${pad(+mo[2])}` });
			continue;
		}
		// 답장 링크 줄: 바로 아래가 빈 줄이 아니면 그 아래 줄이 답장 메시지
		const next = lines[idx + 1]?.replace(/\r$/, "") ?? "";
		if (replyTarget(line) && next.trim() !== "" && !isGapLine(next) && !DAY_LABEL.test(next) && !MONTH_LABEL.test(next)) {
			out.push({ ...base, kind: "reply", text: line.trim() });
			const n = splitBlockId(next);
			const np = namePrefix(n.text);
			const nname = np ? visible(np.raw) : "";
			const named = np && (names.size > 0 ? names.has(nname) : block !== "nameless");
			idx++;
			// 이름 없이 쓴 답장은 내가 쓴 것으로 (speaker "")
			out.push({ speaker: named ? nname : "", text: visible(named ? np!.rest : n.text), nameLen: named ? nname.length + 2 : 0, date: label, id: n.id, kind: "start", reply: line.trim() });
			speaker = named ? nname : "";
			inMessage = true;
			if (named) block = "named";
			continue;
		}
		if (LINKS_ONLY.test(line.trim()) || OLD_COMMENT.test(line.trim())) {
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
			out.push({ ...base, kind: "start", speaker: name, text: visible(p!.rest), nameLen: name.length + 2 });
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

/** 제목이 날짜 모양이면 YYYY.MM.DD: yy.mm.dd / yyyy.mm.dd / yyyy.m.d. 아니면 null */
export function titleDate(basename: string): string | null {
	const m = /^(\d{2}|\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(basename.trim());
	if (!m) return null;
	const y = m[1].length === 2 ? 2000 + +m[1] : +m[1];
	const mo = +m[2];
	const d = +m[3];
	if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
	return `${y}.${pad(mo)}.${pad(d)}`;
}

/** 시각(ms) → YYYY.MM.DD (그 기기 시간대) */
export function stampDate(ms: number): string {
	const t = new Date(ms);
	return `${t.getFullYear()}.${pad(t.getMonth() + 1)}.${pad(t.getDate())}`;
}

/** 달력 입력값 YYYY-MM-DD → YYYY.MM.DD (비면 "") */
export const inputDate = (v: string) => v.replace(/-/g, ".");

/**
 * 블록 ID로 메시지 찾기 (답장 인용 상자용): 그 메시지의 화자와 글자(줄마다).
 * lines: 노트 본문 줄 (속성 칸은 빈 줄로 바꿔도 됨). 못 찾으면 null
 */
export function findMessage(lines: string[], id: string, known: ReadonlySet<string> = new Set(), names: ReadonlySet<string> = new Set()): { speaker: string | null; lines: string[] } | null {
	const chat = parseChat(lines, known, names);
	const end = chat.findIndex((c) => c.id === id);
	if (end === -1) return null;
	let start = end;
	while (start > 0 && chat[start].kind !== "start" && (chat[start].kind === "cont" || chat[start].kind === "blank")) start--;
	if (chat[start].kind !== "start") start = end;
	const out = chat.slice(start, end + 1).filter((c) => c.kind === "start" || c.kind === "cont" || c.kind === "plain").map((c) => c.text);
	return { speaker: chat[start].kind === "start" ? chat[start].speaker : null, lines: out };
}
