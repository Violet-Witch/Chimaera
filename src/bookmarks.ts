// 책갈피 폴더 (2.3.0, 순수 계산)
//
// 책갈피 폴더 안에 분류마다 노트 하나. 노트 안에 책갈피가 한 줄씩:  - [[2024.01.05#^k240105-003|이름]]
// 줄 순서는 메시지 시간순(블록 ID의 날짜 + 순번). 사용자가 줄을 옮겨 순서를 바꿔도 되고,
// 새 책갈피는 '자기보다 늦은 첫 책갈피' 바로 위에 끼우므로 손으로 바꾼 순서를 흐트러뜨리지 않음.

const NAME_MAX = 20;

/** 이름을 안 적었을 때: 메시지 첫 줄 앞부분 */
export function defaultBookmarkName(text: string): string {
	const first = text.split("\n").map((l) => l.replace(/‌/g, "").trim()).find((l) => l) ?? "";
	const chars = [...first];
	return chars.length > NAME_MAX ? chars.slice(0, NAME_MAX).join("").trimEnd() + "…" : first;
}

/** 링크 별칭에 넣을 수 있게 다듬기 (줄바꿈·링크를 깨는 글자 빼기) */
export function cleanBookmarkName(name: string): string {
	return name.replace(/[\r\n]+/g, " ").replace(/[[\]|]/g, "").replace(/\s+/g, " ").trim();
}

/** 줄 속 키메라 블록 링크(#^k240105-003)의 시간 순서 값. 날짜 없는 ID나 다른 줄이면 null */
export function bookmarkKey(line: string): number | null {
	const m = /#\^k(\d{6})-(\d+)/.exec(line);
	return m ? +m[1] * 100000 + +m[2] : null;
}

/** 책갈피 줄인지 (목록 줄 + 블록 링크) */
export const isBookmarkLine = (line: string) => /^\s*[-*+] /.test(line) && /#\^[\w-]+/.test(line);

/** 같은 메시지를 가리키는지 비교할 값: 링크 대상 + 블록 ID */
function target(line: string): string | null {
	const wiki = /\[\[([^\]|#]*)#\^([\w-]+)/.exec(line);
	if (wiki) return wiki[1].split("/").pop() + "#" + wiki[2];
	const md = /\]\(<?([^)#>]*)#\^([\w-]+)/.exec(line);
	if (md) return decodeURI(md[1]).replace(/\.md$/, "").split("/").pop() + "#" + md[2];
	return null;
}

export type AddResult = { text: string; added: true } | { text: string; added: false };

/**
 * 분류 노트 글에 책갈피 줄 하나 넣기.
 * 이미 같은 메시지 책갈피가 있으면 그대로. 시간 값이 있으면 자기보다 늦은 첫 책갈피 위, 없으면 마지막 책갈피 아래.
 */
export function addBookmarkLine(text: string, line: string): AddResult {
	const lines = text === "" ? [] : text.replace(/\n+$/, "").split("\n");
	const me = target(line);
	if (me && lines.some((l) => isBookmarkLine(l) && target(l) === me)) return { text, added: false };
	const key = bookmarkKey(line);
	let at = -1;
	if (key !== null) {
		at = lines.findIndex((l) => {
			if (!isBookmarkLine(l)) return false;
			const k = bookmarkKey(l);
			return k !== null && k > key;
		});
	}
	if (at === -1) {
		let last = -1;
		lines.forEach((l, i) => { if (isBookmarkLine(l)) last = i; });
		at = last === -1 ? lines.length : last + 1;
	}
	lines.splice(at, 0, line);
	return { text: lines.join("\n") + "\n", added: true };
}

/** 책갈피 줄만 시간순으로 다시 늘어놓기 (다른 줄은 제자리, 시간 값 없는 책갈피는 맨 뒤로) */
export function sortBookmarks(text: string): string {
	const lines = text.split("\n");
	const slots: number[] = [];
	lines.forEach((l, i) => { if (isBookmarkLine(l)) slots.push(i); });
	const marks = slots.map((i, order) => ({ line: lines[i], key: bookmarkKey(lines[i]), order }));
	marks.sort((a, b) => {
		if (a.key === null || b.key === null) return a.key === null && b.key === null ? a.order - b.order : a.key === null ? 1 : -1;
		return a.key - b.key || a.order - b.order;
	});
	slots.forEach((i, n) => { lines[i] = marks[n].line; });
	return lines.join("\n");
}
