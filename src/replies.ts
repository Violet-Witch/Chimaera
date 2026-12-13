// 답장 고르기 (3.1.0): 그 채팅방에 저장된 메시지 전부에서 고름.
// 아무것도 안 쳤을 때는 답장을 달 자리 바로 앞 메시지부터 가까운 순으로 보여 줌
import { messageBlockId, parseChat, titleDate } from "./chat";
import { splitFrontmatter } from "./marks";
import { norm, tokenRegex, tokens } from "./search";

/** 답장으로 고를 수 있는 메시지 하나 (블록 ID가 있는 것만) */
export interface ReplyMsg {
	path: string;
	id: string;
	line: number; // 파일 전체 기준 메시지 첫 줄 (0부터, 속성 칸 포함)
	speaker: string | null;
	date: string; // YYYY.MM.DD, 모르면 ""
	text: string; // 한 줄로 이은 글자
}

/** 카톡 노트 하나에서 블록 ID가 있는 메시지 (노트 순서대로) */
export function replyMessages(path: string, basename: string, text: string, known: ReadonlySet<string>, names: ReadonlySet<string>): ReplyMsg[] {
	const { fm, body } = splitFrontmatter(text);
	const offset = fm ? fm.split("\n").length - 1 : 0;
	const chat = parseChat(body.split("\n"), known, names);
	const fileDate = titleDate(basename) ?? "";
	const out: ReplyMsg[] = [];
	chat.forEach((c, i) => {
		if (c.kind !== "start") return;
		const id = messageBlockId(chat, i);
		if (!id) return; // 옛 노트(블록 ID 없음)는 '업데이트' 뒤에
		const parts = [c.text];
		for (let j = i + 1; j < chat.length && (chat[j].kind === "cont" || chat[j].kind === "blank"); j++) if (chat[j].kind === "cont") parts.push(chat[j].text);
		out.push({ path, id, line: offset + i, speaker: c.speaker, date: c.date ?? fileDate, text: parts.join(" ").replace(/\s+/g, " ").trim() });
	});
	return out;
}

const cmp = (a: ReplyMsg, b: ReplyMsg) => a.date.localeCompare(b.date) || a.path.localeCompare(b.path) || a.line - b.line;

/**
 * 고르기 목록 순서. 자리(at)가 있으면 그 줄에서 시작하는 메시지(답장을 다는 메시지)는 빼고,
 * 그 앞 메시지를 가까운 순으로, 그다음 뒤 메시지를 가까운 순으로. 자리가 없으면 최근 것부터
 */
export function orderReplies(msgs: ReplyMsg[], at: { path: string; line: number } | null): ReplyMsg[] {
	const all = [...msgs].sort(cmp);
	if (!at) return all.reverse();
	const here = all.filter((m) => m.path === at.path);
	if (!here.length) return all.reverse();
	// 자리의 날짜: 그 줄 위 마지막 메시지의 날, 없으면 그 노트 첫 메시지의 날
	const above = here.filter((m) => m.line < at.line);
	const date = (above.length ? above[above.length - 1] : here[0]).date;
	const key: ReplyMsg = { path: at.path, id: "", line: at.line, speaker: null, date, text: "" };
	const self = (m: ReplyMsg) => m.path === at.path && m.line === at.line;
	const before = all.filter((m) => !self(m) && cmp(m, key) < 0).reverse();
	const after = all.filter((m) => !self(m) && cmp(m, key) > 0);
	return [...before, ...after];
}

/** 목록에 보일 날짜: 2024.01.05 → 24.01.05 */
export const shortDate = (d: string) => (/^\d{4}\.\d{2}\.\d{2}$/.test(d) ? d.slice(2) : d);

/** 검색 한 번의 결과: 맞은 것과 글자 위치 (옵시디언 SearchResult 모양) */
export interface Hit { score: number; matches: [number, number][] }

/**
 * 답장 고르기에서 친 말로 거르기: 키메라 검색과 같은 규칙. 띄어 쓴 낱말이 모두 들어 있어야 걸리고,
 * 낱말 안 띄어쓰기는 무시 ("사과감자" → "사과 감자"도 걸림). hay: 찾을 글자(메시지 전체·화자·날짜·책갈피 이름),
 * shown: 목록에 보이는 글자(칠할 자리). 순서는 목록 순서(가까운 메시지부터) 그대로
 */
export function filterInOrder<T>(items: T[], query: string, hay: (it: T) => string, shown: (it: T) => string): { item: T; match: Hit }[] {
	const toks = tokens(query);
	if (!toks.length) return items.map((item) => ({ item, match: { score: 0, matches: [] } }));
	const re = tokenRegex(toks)!;
	return items.flatMap((item) => {
		const n = norm(hay(item));
		if (!toks.every((t) => n.includes(t))) return [];
		const matches: [number, number][] = [...shown(item).matchAll(re)].map((m) => [m.index!, m.index! + m[0].length]);
		return [{ item, match: { score: 0, matches } }];
	});
}
