// 백링크 걸기 (순수 텍스트 처리)

export const LINK_LINE_MARKER = "<!--char-links-->";
const INLINE_RECORD_RE = /^<!--chimaera-inline:(.*)-->$/;

export interface Character {
	path: string; // 인물 파일 경로 (기록·중복 확인용)
	linkText: string; // 링크 안에 들어갈 글자 (보통 파일 이름, 겹치면 경로)
	name: string; // 파일 이름
	terms: string[]; // 본문에서 찾을 말 (제목·별명)
}

export interface InlineRecord {
	l: string; // 링크 대상 글자
	a: string; // 원래 본문 글자
}

export const linkString = (r: InlineRecord) => (r.l === r.a ? `[[${r.l}]]` : `[[${r.l}|${r.a}]]`);

function splitFrontmatter(text: string): { fm: string; body: string } {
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

/** 키메라가 맨 끝에 붙이는 줄들(맨 아래 링크 줄, 제자리 기록 줄) 빼기 */
function stripOurLines(body: string): { body: string; records: InlineRecord[] } {
	const records: InlineRecord[] = [];
	let found = false;
	const kept = body.split("\n").filter((l) => {
		if (l.includes(LINK_LINE_MARKER)) {
			found = true;
			return false;
		}
		const m = INLINE_RECORD_RE.exec(l.trim());
		if (m) {
			found = true;
			try {
				records.push(...(JSON.parse(m[1]) as InlineRecord[]));
			} catch {
				/* 망가진 기록은 무시 */
			}
			return false;
		}
		return true;
	});
	if (!found) return { body, records };
	return { body: kept.join("\n").replace(/\s+$/, "") + "\n", records };
}

function recordLine(records: InlineRecord[]): string {
	return `<!--chimaera-inline:${JSON.stringify(records).replace(/--/g, "-\\u002d")}-->`;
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
	const { fm, body } = splitFrontmatter(text);
	let { body: clean, records } = stripOurLines(body);
	// 전에 제자리로 건 게 있으면 먼저 풀기
	if (records.length) clean = removeRecords(clean, records).text;

	// 코드 안 글자는 이름으로 안 셈
	const claims = claimAll(clean, chars, codeRanges(clean));
	const mentioned = [...new Map(claims.map((c) => [c.char.path, c.char])).values()].sort((a, b) =>
		a.name.localeCompare(b.name, "ko")
	);

	let next: string;
	if (mentioned.length === 0) {
		next = fm + clean;
	} else {
		const links = mentioned.map((c) => (c.linkText === c.name ? `[[${c.name}]]` : `[[${c.linkText}|${c.name}]]`));
		next = fm + clean.replace(/\s+$/, "") + "\n\n" + links.join(" ") + `  ${LINK_LINE_MARKER}\n`;
	}
	return next === text ? null : next;
}

/**
 * 제자리 방식: 인물마다 처음 나온 자리 한 번만.
 * resolve: 링크 글자 → 가리키는 파일 경로 (이미 링크된 인물을 알아보는 데 씀)
 */
export function applyInline(text: string, chars: Character[], resolve: (linkText: string) => string | null): string | null {
	const { fm, body } = splitFrontmatter(text);
	const { body: clean, records: old } = stripOurLines(body);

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

	const records = [...old, ...added.reverse()];
	let next = fm + out;
	if (records.length) next = next.replace(/\s+$/, "") + "\n\n" + recordLine(records) + "\n";
	return next === text ? null : next;
}

function removeRecords(text: string, records: InlineRecord[]): { text: string; left: number } {
	let out = text;
	let left = 0;
	for (const r of records) {
		const link = linkString(r);
		const pos = out.indexOf(link);
		if (pos === -1) {
			left++;
			continue;
		}
		out = out.slice(0, pos) + r.a + out.slice(pos + link.length);
	}
	return { text: out, left };
}

/** 키메라가 건 것 전부 지우기 (맨 아래 줄 + 제자리 기록). extra: 옛 버전이 설정에 남긴 기록 */
export function removeAll(text: string, extra: InlineRecord[] = []): { text: string | null; left: number } {
	const { fm, body } = splitFrontmatter(text);
	const { body: clean, records } = stripOurLines(body);
	const r = removeRecords(clean, [...records, ...extra]);
	const next = fm + r.text;
	return { text: next === text ? null : next, left: r.left };
}

/** 인물 파일 이름이 바뀌었을 때 이 글의 제자리 기록 속 링크 대상 고치기 */
export function renameInRecords(text: string, oldLinks: string[], newLink: string): string | null {
	let changed = false;
	const out = text
		.split("\n")
		.map((l) => {
			const m = INLINE_RECORD_RE.exec(l.trim());
			if (!m) return l;
			try {
				const recs = JSON.parse(m[1]) as InlineRecord[];
				for (const r of recs) {
					if (oldLinks.includes(r.l)) {
						r.l = newLink;
						changed = true;
					}
				}
				return recordLine(recs);
			} catch {
				return l;
			}
		})
		.join("\n");
	return changed ? out : null;
}

export const hasOurMarks = (text: string) => text.includes(LINK_LINE_MARKER) || text.includes("<!--chimaera-inline:");
