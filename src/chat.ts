// 카톡 노트 줄 읽기 (말풍선 보기·키메라 검색이 같이 씀). 순수 글자 처리라 옵시디언 없이 테스트됨
//
// 키메라가 저장한 카톡 본문 모양 (kakao.ts renderLines):
//   이름: 내용          ← 메시지 첫 줄 (이름·내용은 마크다운 이스케이프됨)
//   이어지는 줄          ← 여러 줄 메시지의 다음 줄 (이름 없음)
//   [24.01.05]          ← 월별·년별 파일의 날짜 라벨
//   [24.01]             ← 년별 파일의 달 라벨
//   [[보라]] [[달]]      ← 백링크 맨 아래 줄
// 제자리 백링크는 이름 자리도 [[인물/보라|보라]]: 처럼 바꿔 놓을 수 있음

export type ChatKind = "start" | "cont" | "day" | "month" | "links" | "blank" | "plain";

export interface ChatLine {
	kind: ChatKind;
	speaker: string | null; // 보이는 이름 (이스케이프·링크 푼 것). 이어지는 줄은 앞 메시지 이름
	text: string; // 보이는 글자 (이름 뗀 내용, 이스케이프 푼 것)
	nameLen: number; // 보이는 글자 기준 "이름: " 길이 (start만, 화면에서 떼어 낼 때 씀)
	date: string | null; // 라벨에서 읽은 날짜 YYYY.MM.DD (월별·년별), 없으면 null
}

const DAY_LABEL = /^\[(\d{2})\.(\d{1,2})\.(\d{1,2})\]\s*(?:<!--chimaera-count:\d+-->)?\s*$/;
const MONTH_LABEL = /^\[(\d{2})\.(\d{1,2})\]\s*$/;
const LINKS_ONLY = /^(?:\[\[[^\[\]]+\]\]\s*)+$/;
const OLD_COMMENT = /^<!--chimaera-[^>]*-->$|^<!--char-links-->$/;
const NAME_LINE = /^(.+?): (.*)$|^(.+?):$/;

const pad = (n: number) => String(n).padStart(2, "0");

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

/** 본문 줄들에서 이름 후보가 몇 번 나오는지 (보이는 이름 기준) */
export function countNames(lines: string[]): Map<string, number> {
	const out = new Map<string, number>();
	for (const l of lines) {
		const p = namePrefix(l);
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
	for (const raw of lines) {
		const line = raw.replace(/\r$/, "");
		const base = { speaker: null as string | null, text: "", nameLen: 0, date: label };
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
