// 말풍선 보기: 읽기 모드에서 카톡 노트를 채팅창처럼 그림. 파일은 안 건드림
//
// 옵시디언이 그린 문단(<p>)을 줄바꿈(<br>)마다 잘라 줄 단위로 나누고, 줄마다 chat.ts로 읽은 결과대로 말풍선에 옮겨 담음.
// 옵시디언이 만든 노드를 그대로 옮기니 본문 안 링크도 그대로 눌림.
import type { MarkdownPostProcessorContext } from "obsidian";
import { ChatLine, messageBlockId, messageBlockLine, parseChat } from "./chat";
import { P_COUNT, P_DAYS } from "./marks";
import { LOOK_CLASSES } from "./theme";

export interface BubbleOptions {
	myName: string;
	myNames?: ReadonlySet<string>; // 오른쪽에 둘 내 이름 전부 (3.5.1). 없으면 myName 하나
	mineColor: string; // 비면 테마 기본색
	otherColor: string;
	speakerColors?: Record<string, string>; // 사람마다 말풍선 색 (3.1.0): 이름 → #rrggbb. 없는 이름은 내/상대 색
	fontScale: number; // 글자 크기, 본문 글자에 대한 % (2.4.0, 100이면 그대로)
	lookKey?: string; // 어느 겉모양인지 (3.5.0, 테마 탭 "g" · 채팅방 테마 "r…")
	lookCls?: string[]; // 상자에 붙일 겉모양 표시 (is-dark 등)
	known: ReadonlySet<string>;
	names: ReadonlySet<string>; // 설정의 '이름' 목록 (비면 키메라가 판단)
	inScope: (path: string) => boolean; // 말풍선을 보여 줄 폴더 안인지
	// 말풍선 우클릭·길게 누르기 (2.2.0). id: 그 메시지의 블록 ID (옛 노트면 null)
	// text: 그 말풍선 글자 (책갈피 이름 기본값용)
	// line: 그 메시지 첫 줄 번호 (답장 달기에서 링크를 넣을 자리)
	/** line: 그릴 때 메시지 첫 줄, idLine: 그릴 때 블록 ID가 붙은 줄. 노트가 바뀌었을 수 있어 쓸 때 ID로 다시 찾음 */
	onMenu?: (x: number, y: number, id: string | null, sourcePath: string, text: string, line: number, idLine: number) => void;
	// 답장 인용 상자 (3.1.0): 답장 링크 → 원래 메시지 화자·글자. 못 찾으면 null
	quote?: (link: string, sourcePath: string) => Promise<{ speaker: string | null; text: string } | null>;
	openLink?: (link: string, sourcePath: string) => void; // 인용 상자를 누르면 원래 메시지로
}

interface Parsed {
	key: string;
	chat: ChatLine[];
}

const cache = new Map<string, Parsed>(); // 문서마다 (docId) 마지막으로 읽은 결과

/** 키메라 카톡 노트인지 (속성 또는 1.0.0 옛 주석) */
function isKakao(ctx: MarkdownPostProcessorContext, text: string): boolean {
	const fm = ctx.frontmatter;
	if (fm && (typeof fm[P_COUNT] === "number" || Array.isArray(fm[P_DAYS]))) return true;
	return /<!--chimaera-count:\d+-->/.test(text);
}

function parsedFor(ctx: MarkdownPostProcessorContext, text: string, opt: BubbleOptions): ChatLine[] {
	const key = `${opt.known.size}:${[...opt.names].join("|")}:${text}`;
	const hit = cache.get(ctx.docId);
	if (hit && hit.key === key) return hit.chat;
	// 속성 칸은 빈 줄로 바꿔 줄 번호를 맞춤
	const lines = text.split("\n");
	if (lines[0]?.replace(/\r$/, "") === "---") {
		const end = lines.findIndex((l, i) => i > 0 && l.replace(/\r$/, "") === "---");
		if (end > 0) for (let i = 0; i <= end; i++) lines[i] = "";
	}
	const chat = parseChat(lines, opt.known, opt.names);
	if (cache.size > 30) cache.clear();
	cache.set(ctx.docId, { key, chat });
	return chat;
}

/** 이 줄 앞쪽에서 가장 가까운 메시지의 화자 (날짜 라벨을 넘어가면 null) */
function prevSpeaker(chat: ChatLine[], i: number): string | null {
	for (let j = i - 1; j >= 0; j--) {
		const c = chat[j];
		if (c.kind === "start") return c.speaker;
		if (c.kind === "day" || c.kind === "month" || c.kind === "plain" || c.kind === "links") return null;
	}
	return null;
}

/** 이 줄이 속한 메시지의 첫 줄 번호 (빈 줄로 나뉜 문단을 넘어서도) */
function msgStart(chat: ChatLine[], i: number): number {
	for (let j = i; j >= 0; j--) {
		const k = chat[j].kind;
		if (k === "start") return j;
		if (k !== "cont" && k !== "blank") return i;
	}
	return i;
}

/** 이 줄 다음(빈 줄 건너뛰고)이 같은 메시지의 이어지는 줄인지 = 메시지가 다음 문단으로 이어짐 */
function continuesAfter(chat: ChatLine[], i: number): boolean {
	for (let j = i + 1; j < chat.length; j++) {
		const k = chat[j].kind;
		if (k === "blank") continue;
		return k === "cont";
	}
	return false;
}

/** 노드들을 <br>마다 잘라 줄별로 */
function splitByBr(p: HTMLElement): Node[][] {
	const groups: Node[][] = [[]];
	for (const n of Array.from(p.childNodes)) {
		if (n.nodeName === "BR") groups.push([]);
		else groups[groups.length - 1].push(n);
	}
	// <br> 뒤에 붙는 줄바꿈 글자 떼기
	for (const g of groups) {
		const first = g[0];
		if (first && first.nodeType === Node.TEXT_NODE) first.textContent = (first.textContent ?? "").replace(/^\n/, "");
	}
	return groups;
}

/** 앞에서 보이는 글자 n개를 떼어 냄 (이름: 부분). 링크로 바뀐 이름도 통째로 빠짐 */
function dropLeading(nodes: Node[], n: number): Node[] {
	const out: Node[] = [];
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
		// 요소 안에서 갈림 (드묾): 안쪽에서 떼어 냄
		const kids = dropLeading(Array.from(node.childNodes), left);
		(node as HTMLElement).replaceChildren(...kids);
		left = 0;
		out.push(node);
	}
	return out;
}

/** 우클릭(PC)·길게 누르기(모바일)로 메뉴 열기. 안드로이드는 길게 누르면 contextmenu도 와서 한 번만 열리게 */
function attachMenu(el: HTMLElement, open: (x: number, y: number) => void) {
	let last = 0;
	const fire = (x: number, y: number) => {
		const now = Date.now();
		if (now - last < 800) return;
		last = now;
		open(x, y);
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

/** 배경색에 맞는 글자색 */
export function textOn(hex: string): string {
	const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
	if (!m) return "";
	const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
	const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	return lum > 0.55 ? "#1e1e1e" : "#ffffff";
}

/** 말풍선 색 변수를 상자에 넣음. 빈 값은 건너뜀 (테마 기본색이나 바깥 상자 색을 따름) */
export function paintColors(el: HTMLElement, mine: string, other: string): void {
	// 미믹 카톡과 같은 변수도 같이 (테마 탭의 추가 CSS가 --mk-*를 씀). 미믹처럼 테두리만일 때 선 색도 고른 색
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

/** 내 이름 중 하나인지 (내 이름 + 다른 내 이름) */
export function isMe(opt: { myName: string; myNames?: ReadonlySet<string> }, speaker: string | null): boolean {
	if (!speaker) return false;
	return opt.myNames ? opt.myNames.has(speaker) : !!opt.myName && speaker === opt.myName;
}

/** 겉모양 표시를 상자에 붙임 (3.5.0, 전에는 body에). 키메라 테마 CSS는 data-chimaera-look으로 그 상자만 찾음 */
export function paintLook(el: HTMLElement, key: string | undefined, cls: string[] | undefined): void {
	if (!key) return;
	el.setAttribute("data-chimaera-look", key);
	for (const c of LOOK_CLASSES) el.classList.toggle(c, !!cls?.includes(c));
}

/** 그 사람에게 정한 색이 있으면 그 말 줄에만 덮어씀 (내 말이든 상대 말이든) */
export function paintSpeaker(row: HTMLElement, colors: Record<string, string> | undefined, speaker: string | null): void {
	const c = speaker ? colors?.[speaker] : "";
	if (c) paintColors(row, c, c);
}

export function bubbleProcessor(getOpt: (sourcePath: string) => BubbleOptions | null) {
	return (el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
		const opt = getOpt(ctx.sourcePath);
		if (!opt || !opt.inScope(ctx.sourcePath)) return;
		const p = el.querySelector(":scope > p") as HTMLElement | null;
		if (!p) return;
		const info = ctx.getSectionInfo(el);
		if (!info) return;
		if (!isKakao(ctx, info.text)) return;
		const chat = parsedFor(ctx, info.text, opt);
		const count = info.lineEnd - info.lineStart + 1;
		// 화자 줄이 하나도 없는 구간('이름 표시'를 끄고 저장한 카톡 등)은 원래 화면 그대로.
		// 2.2.0 모양은 날짜 라벨이 따로 문단이라, 라벨만 있는 구간도 노트에 말풍선이 있으면 그림
		const section = chat.slice(info.lineStart, info.lineStart + count);
		const isMsg = (c: ChatLine) => c.kind === "start" || c.kind === "cont" || c.kind === "reply";
		const labelsOnly = section.every((c) => c.kind === "day" || c.kind === "month" || c.kind === "blank") && section.some((c) => c.kind !== "blank");
		if (!section.some(isMsg) && !(labelsOnly && chat.some(isMsg))) return;
		const groups = splitByBr(p);
		// 줄 수가 안 맞으면(엄격한 줄바꿈 설정 등) 글자만으로 그림
		const plainText = groups.length !== count;

		const box = createDiv({ cls: "chimaera-chat" });
		// 메시지 하나짜리 구간(2.2.0 블록)·라벨만 있는 구간은 문단 여백 대신 말풍선 사이 간격만
		if (labelsOnly || section.every((c) => isMsg(c) || c.kind === "blank")) box.addClass("is-block");
		paintLook(box, opt.lookKey, opt.lookCls);
		paintColors(box, opt.mineColor, opt.otherColor);
		if (opt.fontScale && opt.fontScale !== 100) box.style.fontSize = `${opt.fontScale}%`;

		let bubble: HTMLElement | null = null;
		for (let k = 0; k < count; k++) {
			const i = info.lineStart + k;
			const c = chat[i];
			if (!c) continue;
			let nodes: Node[] = plainText ? [document.createTextNode(c.text)] : groups[k] ?? [];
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
			// 답장 링크 줄은 따로 안 그림 (아래 말풍선 위쪽 인용 상자로)
			if (c.kind === "reply") continue;
			if (c.kind === "start" && !plainText) nodes = dropLeading(nodes, c.nameLen);
			const span = createSpan({ cls: "chimaera-line", attr: { "data-line": String(i) } });
			span.append(...nodes);
			if (c.kind === "cont" && bubble) {
				bubble.append(createEl("br"), span);
				continue;
			}
			// 이름 없이 쓴 답장(speaker "")은 내 말
			const mine = c.speaker === "" || isMe(opt, c.speaker);
			const who = c.speaker === "" ? opt.myName : c.speaker;
			// data-name: 미믹 테마의 사람마다 꾸미기([data-name="…"])가 먹게
			const row = box.createDiv({ cls: `chimaera-msg ${mine ? "is-mine" : "is-other"}`, attr: who ? { "data-name": who } : {} });
			paintSpeaker(row, opt.speakerColors, c.speaker === "" ? opt.myName : c.speaker);
			// 상대 말은 화자가 바뀔 때만 이름을 위에 붙임 (카톡처럼). 빈 줄로 끊긴 여러 줄 메시지의 뒷부분은 이름 없이
			if (!mine && c.kind === "start" && c.speaker && prevSpeaker(chat, i) !== c.speaker) row.createDiv({ cls: "chimaera-msg-name", text: c.speaker });
			else row.addClass("is-follow");
			// 빈 줄로 나뉜 문단은 옵시디언이 따로 그림 → 앞 조각에 붙여 한 말풍선처럼 보이게
			if (c.kind === "cont") row.addClass("is-joined", "is-join-top");
			const start = msgStart(chat, i);
			const id = messageBlockId(chat, start);
			const idLine = messageBlockLine(chat, start);
			bubble = row.createDiv({ cls: "chimaera-bubble", attr: { "data-msg": String(start), ...(id ? { "data-block": id } : {}) } });
			const onMenu = opt.onMenu;
			if (onMenu) {
				const el = bubble;
				attachMenu(el, (x, y) => onMenu(x, y, id, ctx.sourcePath, el.innerText, start, idLine));
			}
			if (c.kind === "start" && c.reply) {
				row.addClass("is-reply");
				bubble.append(replyBox(c.reply, ctx.sourcePath, opt, mine));
			}
			bubble.append(span);
		}
		// 이 구간의 마지막 말풍선이 다음 문단으로 이어지면 아래쪽을 열어 둠
		const last = box.lastElementChild as HTMLElement | null;
		if (last?.hasClass("chimaera-msg") && continuesAfter(chat, info.lineEnd)) {
			last.addClass("is-joined", "is-join-bottom");
			box.addClass("is-continued");
		}
		p.replaceWith(box);
	};
}

/** 답장 말풍선 위쪽 인용 상자: "○○에게 답장" + 원래 메시지 한 줄, 가는 선 (카톡 답장 모양) */
function replyBox(link: string, sourcePath: string, opt: BubbleOptions, mine: boolean): HTMLElement {
	const box = createDiv({ cls: "chimaera-reply" });
	const head = box.createDiv({ cls: "chimaera-reply-name", text: "답장" });
	const quote = box.createDiv({ cls: "chimaera-reply-text" });
	if (opt.openLink) {
		const open = opt.openLink;
		box.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			open(link, sourcePath);
		});
	}
	void opt.quote?.(link, sourcePath).then((q) => {
		if (!q) {
			box.addClass("is-missing");
			quote.setText("원래 메시지를 찾지 못했습니다");
			return;
		}
		const who = q.speaker === null ? "" : isMe(opt, q.speaker) || q.speaker === "" ? "나" : q.speaker;
		head.setText(who ? `${who}에게 답장` : "답장");
		quote.setText(q.text);
	});
	void mine;
	return box;
}
