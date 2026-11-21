// 백링크 걸기 (순수 텍스트 처리)
// 키메라가 건 것은 속성에 적어 둠 (marks.ts): 맨 아래 줄은 P_LINKS, 제자리 기록은 P_INLINE
import { P_INLINE, P_LINKS, asList, findLinksLine, hasOldMarks, linksLine, migrate, readProps, setProps, splitFrontmatter } from "./marks";

export interface Character {
	path: string; // 인물 파일 경로 (기록·중복 확인용)
	linkText: string; // 링크 안에 들어갈 글자 (보통 파일 이름, 겹치면 경로)
	name: string; // 파일 이름
	terms: string[]; // 본문에서 찾을 말 (제목·별명)
}

export interface InlineRecord {
	l: string; // 링크 대상 글자
	a: string; // 원래 본문 글자
	b?: 1; // 별명 없이 [[이름]]으로 걸렸던 링크 (인물 파일 이름이 바뀐 뒤에도 그 모양으로 남음)
	p?: string[]; // 이름이 바뀌기 전의 링크 대상 글자들 (옵시디언이 본문 링크를 안 고쳐 준 경우 찾기용)
}

const linkTo = (l: string, r: InlineRecord) => (l === r.a || r.b ? `[[${l}]]` : `[[${l}|${r.a}]]`);
export const linkString = (r: InlineRecord) => linkTo(r.l, r);
/** 본문에서 이 기록의 링크일 수 있는 모양들. 지금 이름 먼저, 그다음 옛 이름(최근 것부터) */
const linkForms = (r: InlineRecord) => [linkString(r), ...[...(r.p ?? [])].reverse().map((l) => linkTo(l, r))];

/** 글을 열어 키메라 것(맨 아래 줄, 제자리 기록)을 떼어 냄. 옛 주석은 먼저 속성으로 옮김 */
function open(text: string): { fm: string; clean: string; records: InlineRecord[] } {
	const base = migrate(text);
	const props = readProps(base);
	const { fm, body } = splitFrontmatter(base);

	const records: InlineRecord[] = [];
	for (const r of asList(props[P_INLINE]) ?? []) {
		try {
			records.push(JSON.parse(r) as InlineRecord);
		} catch {
			/* 망가진 기록은 무시 */
		}
	}

	let clean = body;
	const items = asList(props[P_LINKS]);
	if (items) {
		const lines = body.split("\n");
		const i = findLinksLine(lines, items);
		if (i !== -1) {
			lines.splice(i, 1);
			clean = lines.join("\n").replace(/\s+$/, "") + "\n";
		}
	}
	return { fm, clean, records };
}

/** 본문과 표시를 다시 합침. links: 맨 아래 줄에 넣은 링크 속 글자들 */
function close(fm: string, body: string, links: string[], records: InlineRecord[]): string {
	return setProps(fm + body, {
		[P_LINKS]: links.length ? links : undefined,
		[P_INLINE]: records.length ? records.map((r) => JSON.stringify(r)) : undefined,
	});
}

type Range = [number, number];
const overlaps = (ranges: Range[], s: number, e: number) => ranges.some(([a, b]) => s < b && e > a);

function codeRanges(text: string): Range[] {
	const out: Range[] = [];
	for (const m of text.matchAll(/(?<!\\)```[\s\S]*?(?<!\\)```|(?<!\\)`[^`\n]*(?<!\\)`/g)) out.push([m.index!, m.index! + m[0].length]);
	return out;
}
function linkRanges(text: string): Range[] {
	const out: Range[] = [];
	for (const m of text.matchAll(/\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)/g)) out.push([m.index!, m.index! + m[0].length]);
	return out;
}

interface Claim {
	start: number;
	end: number;
	term: string;
	char: Character;
}

/**
 * 모든 인물의 모든 이름을 긴 것부터 찾아 자리를 차지시킴.
 * 긴 이름이 먼저 차지한 자리는 짧은 이름이 못 씀 (이현서 안의 이현 방지)
 */
function claimAll(text: string, chars: Character[], blocked: Range[]): Claim[] {
	const pairs: { term: string; char: Character }[] = [];
	for (const c of chars) for (const t of c.terms) if (t) pairs.push({ term: t, char: c });
	pairs.sort((a, b) => b.term.length - a.term.length);

	const taken: Range[] = [...blocked];
	const claims: Claim[] = [];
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

/** 맨 아래 줄 방식. 바뀐 내용이 없으면 null */
export function applyBottom(text: string, chars: Character[]): string | null {
	const { fm, clean: stripped, records } = open(text);
	// 전에 제자리로 건 게 있으면 먼저 풀기
	const clean = records.length ? removeRecords(stripped, records).text : stripped;

	// 코드 안 글자는 이름으로 안 셈
	const claims = claimAll(clean, chars, codeRanges(clean));
	const mentioned = [...new Map(claims.map((c) => [c.char.path, c.char])).values()].sort((a, b) =>
		a.name.localeCompare(b.name, "ko")
	);

	let next: string;
	if (mentioned.length === 0) {
		next = close(fm, clean, [], []);
	} else {
		const links = mentioned.map((c) => (c.linkText === c.name ? c.name : `${c.linkText}|${c.name}`));
		next = close(fm, clean.replace(/\s+$/, "") + "\n\n" + linksLine(links) + "\n", links, []);
	}
	return next === text ? null : next;
}

/**
 * 제자리 방식: 인물마다 처음 나온 자리 한 번만.
 * resolve: 링크 글자 → 가리키는 파일 경로 (이미 링크된 인물을 알아보는 데 씀)
 */
export function applyInline(text: string, chars: Character[], resolve: (linkText: string) => string | null): string | null {
	const { fm, clean, records: old } = open(text);

	// 본문에 이미 걸린 링크 (맨 아래 줄은 빼고 본 상태에서)
	const linked = new Set<string>();
	for (const m of clean.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) {
		const dest = resolve(m[1].trim());
		if (dest) linked.add(dest);
	}

	const blocked = [...codeRanges(clean), ...linkRanges(clean)];
	const claims = claimAll(clean, chars, blocked);

	const firstOf = new Map<string, Claim>();
	for (const c of claims) {
		if (linked.has(c.char.path)) continue;
		if (!firstOf.has(c.char.path)) firstOf.set(c.char.path, c);
	}

	// 뒤에서부터 바꿔야 앞쪽 위치가 안 밀림
	const picks = [...firstOf.values()].sort((a, b) => b.start - a.start);
	let out = clean;
	const added: InlineRecord[] = [];
	for (const c of picks) {
		const rec = { l: c.char.linkText, a: c.term };
		out = out.slice(0, c.start) + linkString(rec) + out.slice(c.end);
		added.push(rec);
	}

	const next = close(fm, out, [], [...old, ...added.reverse()]);
	return next === text ? null : next;
}

function removeRecords(text: string, records: InlineRecord[]): { text: string; left: number } {
	let out = text;
	let left = 0;
	for (const r of records) {
		const link = linkForms(r).find((f) => out.includes(f));
		if (link === undefined) {
			left++;
			continue;
		}
		const pos = out.indexOf(link);
		out = out.slice(0, pos) + r.a + out.slice(pos + link.length);
	}
	return { text: out, left };
}

/** 키메라가 건 것 전부 지우기 (맨 아래 줄 + 제자리 기록). extra: 옛 버전이 설정에 남긴 기록 */
export function removeAll(text: string, extra: InlineRecord[] = []): { text: string | null; left: number } {
	const { fm, clean, records } = open(text);
	const r = removeRecords(clean, [...records, ...extra]);
	const next = close(fm, r.text, [], []);
	return { text: next === text ? null : next, left: r.left };
}

/** 인물 파일 이름이 바뀌었을 때 이 글에 적어 둔 표시 속 링크 대상 고치기. 고칠 게 없으면 null */
export function renameInRecords(text: string, oldLinks: string[], newLink: string): string | null {
	const base = migrate(text);
	const props = readProps(base);
	let changed = false;

	const records = (asList(props[P_INLINE]) ?? []).map((raw) => {
		try {
			const r = JSON.parse(raw) as InlineRecord;
			if (oldLinks.includes(r.l) && r.l !== newLink) {
				// [[민영]]처럼 별명 없이 걸린 링크는 옵시디언이 [[멍뭉]]으로 바꿔 놓음 → 그 모양으로 찾아야 함
				if (r.l === r.a) r.b = 1;
				r.p = [...(r.p ?? []), r.l];
				r.l = newLink;
				changed = true;
			}
			return JSON.stringify(r);
		} catch {
			return raw;
		}
	});

	// 맨 아래 줄에 넣은 링크: "이름" 또는 "링크|이름"
	const links = (asList(props[P_LINKS]) ?? []).map((item) => {
		const bar = item.indexOf("|");
		const target = bar === -1 ? item : item.slice(0, bar);
		if (!oldLinks.includes(target) || target === newLink) return item;
		changed = true;
		return bar === -1 ? newLink : newLink + item.slice(bar);
	});

	if (!changed) return null;
	return setProps(base, {
		[P_LINKS]: links.length ? links : undefined,
		[P_INLINE]: records.length ? records : undefined,
	});
}

/** 키메라가 링크를 건 글일 수 있는지 (빨리 걸러내는 용도) */
export const hasOurMarks = (text: string) => hasOldMarks(text) || text.includes(P_LINKS + ":") || text.includes(P_INLINE + ":");
