// 테마 탭 (3.1.0): 미믹 카톡 탭처럼 말풍선 겉모양을 정함
// 3.3.0: 미믹 메모장 겉모양을 옮겨 옴 (메모 상자·줄 색·상대 프로필은 키메라에 없어서 안 옮김)
//
// 값은 미믹 겉모양(LookValues)과 같은 꼴이라 미믹 테마를 그대로 옮겨 올 수 있음.
// 색 세 가지와 글자 크기는 예전부터 있던 설정(bubbleMineColor 등)에 그대로 두고, 나머지만 bubbleLook에.
// 고른 색이 없는 칸은 모드가 정함: 모드가 비면 옵시디언 테마 색, 아니면 미믹 메모장 기본색(styles.css)과 테마 CSS

import { ChatColors, MIMIC_MEMO, hexColor } from "./mimic";

export type LookMode = "" | "system" | "light" | "dark";

/** 말풍선 모양: 채움 · 테두리만 · 끝이 접힌 네모 (3.3.0, 미믹 메모장) */
export type BubbleShape = "fill" | "outline" | "folded";

export function cleanShape(v: unknown): BubbleShape {
	return v === "outline" || v === "folded" ? v : "fill";
}

export interface ChatLook {
	theme: string; // 마지막으로 고른 테마 (설정 화면 표시용). 칸을 직접 고치면 ""(사용자 설정)
	mode: LookMode;
	font: string; // "" 옵시디언 글꼴 · "@mimic" 미믹 고딕 · "file:경로" 볼트 글꼴 파일 · "name:이름"
	bubble: BubbleShape;
	transparent: boolean; // 배경 없음
	css: string; // 추가 CSS (말풍선 화면 안에만)
}

export const DEFAULT_LOOK: ChatLook = { theme: "", mode: "", font: "", bubble: "fill", transparent: false, css: "" };

/** 저장된 값이 이상하면 기본값으로 */
export function cleanLook(v: unknown): ChatLook {
	const o: any = v && typeof v === "object" && !Array.isArray(v) ? v : {};
	return {
		theme: typeof o.theme === "string" ? o.theme : "",
		mode: o.mode === "system" || o.mode === "light" || o.mode === "dark" ? o.mode : "",
		font: typeof o.font === "string" ? o.font : "",
		bubble: cleanShape(o.bubble),
		transparent: o.transparent === true,
		css: typeof o.css === "string" ? o.css : "",
	};
}

// ── 내 테마 (지금 겉모양을 이름 붙여 저장)

export interface SavedLook {
	name: string;
	look: ChatLook; // theme은 늘 ""
	colors: ChatColors;
	scale: number;
}

/** 저장하지 않은 채로 다른 테마를 고르면 바로 전 값을 이 이름으로 하나 남김 */
export const LAST_CUSTOM = "직전 사용자 설정";
export const SAVED_PREFIX = "saved:";

function cleanScale(v: unknown): number {
	return typeof v === "number" && isFinite(v) ? Math.min(130, Math.max(70, Math.round(v / 5) * 5)) : 100;
}

/** 저장된 내 테마 목록 정리: 이름이 비거나 겹치면 버림 */
export function cleanSavedLooks(v: unknown): SavedLook[] {
	if (!Array.isArray(v)) return [];
	const out: SavedLook[] = [];
	for (const o of v) {
		if (!o || typeof o !== "object") continue;
		const name = typeof o.name === "string" ? o.name.trim() : "";
		if (!name || out.some((x) => x.name === name)) continue;
		const c: any = o.colors && typeof o.colors === "object" ? o.colors : {};
		out.push({
			name,
			look: { ...cleanLook(o.look), theme: "" },
			colors: { bg: hexColor(c.bg), mine: hexColor(c.mine), other: hexColor(c.other) },
			scale: cleanScale(o.scale),
		});
	}
	return out;
}

/** 같은 이름이 있으면 그 자리에서 바꾸고, 없으면 끝에 붙임 */
export function putSavedLook(list: SavedLook[], item: SavedLook): SavedLook[] {
	const i = list.findIndex((x) => x.name === item.name);
	if (i < 0) return [...list, item];
	const out = [...list];
	out[i] = item;
	return out;
}

/** 이름 바꾸기. 새 이름이 비었거나 이미 있으면 null */
export function renameSavedLook(list: SavedLook[], from: string, to: string): SavedLook[] | null {
	const name = to.trim();
	if (!name) return null;
	if (name === from) return list;
	if (list.some((x) => x.name === name) || !list.some((x) => x.name === from)) return null;
	return list.map((x) => (x.name === from ? { ...x, name } : x));
}

export function dropSavedLook(list: SavedLook[], name: string): SavedLook[] {
	return list.filter((x) => x.name !== name);
}

/** 둘이 같은 겉모양인지 (이름은 보지 않음) */
export function sameLook(a: Omit<SavedLook, "name">, b: Omit<SavedLook, "name">): boolean {
	const k = (x: Omit<SavedLook, "name">) => JSON.stringify([x.look.mode, x.look.font, x.look.bubble, x.look.transparent, x.look.css, x.colors.bg, x.colors.mine, x.colors.other, x.scale]);
	return k(a) === k(b);
}

/** 색을 고르지 않은 칸에 쓸 기본색. 모드가 비면 null (옵시디언 테마 색) */
export function lookPalette(mode: LookMode, dark: boolean): ChatColors | null {
	if (!mode) return null;
	return MIMIC_MEMO[mode === "system" ? (dark ? "dark" : "light") : mode];
}

/**
 * 상자에 직접 칠할 색: 고른 색만. 고르지 않은 칸은 CSS가 채움 (모드가 비면 옵시디언 테마 색, 아니면 미믹 카톡 기본값 위에 테마 CSS).
 * 모드가 카톡 색이면 배경색은 body의 --mimic-bg-user로 가므로 여기서는 비움
 */
export function lookColors(look: ChatLook, picked: ChatColors, _dark = false): ChatColors {
	return {
		bg: look.transparent || look.mode ? "" : picked.bg,
		mine: picked.mine,
		other: picked.other,
	};
}

/** 미믹 메모장(또는 카톡) 겉모양 → 키메라 값. 메모장의 둥근 모양(round)은 키메라 채움. 글꼴은 가져올 때만, 배율은 70~130%에 맞춰 5% 단위로 */
export function lookFromMimic(l: any, withFont: boolean, oldFont: string): { look: Omit<ChatLook, "theme">; colors: ChatColors; scale: number | null } {
	const o = l && typeof l === "object" ? l : {};
	const font = typeof o.font === "string" && (o.font === "" || o.font === "@mimic" || /^(file|name):./.test(o.font)) ? o.font : "";
	const scale = typeof o.scale === "number" && isFinite(o.scale) ? Math.min(130, Math.max(70, Math.round(o.scale / 5) * 5)) : null;
	return {
		look: {
			mode: o.mode === "light" || o.mode === "dark" ? o.mode : "system",
			font: withFont ? font : oldFont,
			bubble: cleanShape(o.bubble),
			transparent: o.transparent === true,
			css: typeof o.css === "string" ? o.css : "",
		},
		colors: { bg: hexColor(o.bg), mine: hexColor(o.mine), other: hexColor(o.other) },
		scale,
	};
}

// ── 글꼴

export const MIMIC_GOTHIC = `"Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", sans-serif`;
export const FONT_FOLDER = "fonts"; // 미믹과 같은 글꼴 폴더
export const FONT_EXT = /\.(ttf|otf|woff2?)$/i;

/** 스니펫에서 찾은 글꼴 하나 (3.3.0) */
export interface SnippetFont {
	family: string;
	file: string; // 스니펫 파일 이름 (예: 글꼴.css)
}

/**
 * 스니펫 CSS에서 @font-face의 글꼴 이름만 읽음 (미믹과 같은 방식). @font-face가 없는 스니펫은 빈 목록.
 * 글꼴을 실제로 입히는 건 옵시디언이 켜 둔 스니펫이라, 키메라는 이름만 씀 (name:이름)
 */
export function snippetFonts(css: string, file: string): SnippetFont[] {
	const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
	const out: SnippetFont[] = [];
	for (const m of body.matchAll(/@font-face\s*\{([^{}]*)\}/gi)) {
		const fam = /font-family\s*:\s*(?:"([^"]+)"|'([^']+)'|([^;]+))/i.exec(m[1]);
		const family = (fam?.[1] ?? fam?.[2] ?? fam?.[3] ?? "").trim();
		if (!family || !/(url|local)\(/i.test(m[1]) || out.some((x) => x.family === family)) continue;
		out.push({ family, file });
	}
	return out;
}

/** 볼트 글꼴 파일마다 붙이는 이름 (미믹과 겹치지 않게 키메라 이름으로) */
export function fileFamily(path: string): string {
	let h = 2166136261;
	for (const ch of path) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
	return `chimaera-f-${h.toString(36)}`;
}

const quote = (name: string) => `"${name.replace(/["\\\n;{}]/g, "")}"`;

/** 설정 값 → font-family. ""면 옵시디언 글꼴 그대로 */
export function fontCss(font: string): string {
	if (font === "@mimic") return MIMIC_GOTHIC;
	if (font.startsWith("file:") && font.length > 5) return `"${fileFamily(font.slice(5))}", var(--font-text, sans-serif)`;
	if (font.startsWith("name:") && font.slice(5).trim()) return `${quote(font.slice(5).trim())}, var(--font-text, sans-serif)`;
	return "";
}

/** 글꼴 이름 보이기용 */
export function fontLabel(font: string): string {
	if (!font) return "옵시디언 글꼴";
	if (font === "@mimic") return "미믹 고딕";
	return font.replace(/^(file|name):/, "").replace(/^.*\//, "");
}

// ── 추가 CSS
//
// 미믹은 추가 CSS를 .mimic-block.mimic-block-kakao { … } (메모장은 -memo) 안에 넣고, 그 안에서 &는 바깥 상자(.mimic-block)임.
// 바깥 상자에는 모드·모양 표시(is-dark, is-light, is-outline, is-round, is-folded, is-transparent)가 붙고, 그 안의 .mimic-kakao·.mimic-memo가 짤 바탕.
// 메모장 이름(.mimic-memo-row 등)도 카톡 이름과 똑같이 바꿈 (3.3.0). 메모 상자(.mimic-memo-note)는 키메라에 없어서 그대로 둠
// 키메라에서는
//   바깥 상자 → body (표시는 body.chimaera-is-dark 등, 테마 탭 값으로 붙음)
//   짤 바탕 → 말풍선이 있는 노트의 읽기 화면 (예시 말풍선은 그 상자). 메시지마다 상자가 따로라 바탕을 여기에 칠해야 무늬가 안 끊김
//   말 줄·말풍선·이름·날짜 칩 → 키메라 이름
// 키메라에 없는 것(프로필 사진·시간·알림 등)은 이름을 그대로 둬서 아무 데도 안 먹음

// 3.5.0: 채팅방마다 테마를 고를 수 있어서 겉모양 표시(is-dark 등)를 body 대신 말풍선 상자에 붙임.
// 상자마다 data-chimaera-look에 어느 겉모양인지 적고 (테마 탭은 "g", 채팅방 테마는 "r…"), 짤 바탕은 :has로 그 상자를 품은 읽기 화면

/** 테마 탭 겉모양의 표시 */
export const GLOBAL_LOOK = "g";

/** 채팅방 테마 id → 상자 표시. 같은 테마를 고른 채팅방끼리는 같은 표시 */
export function lookKey(id: string): string {
	let h = 2166136261;
	for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
	return `r${h.toString(36)}`;
}

/** 그 겉모양의 말풍선 상자 (state: 상자에 붙는 표시 조각, 예: .chimaera-is-dark) */
export const lookHost = (key: string, state = "") => `.chimaera-chat[data-chimaera-look="${key}"]${state}`;

/** 그 겉모양의 짤 바탕 자리: 말풍선 노트의 읽기 화면 (예시 말풍선은 그 상자) */
export function chatRoot(key: string, state = ""): string {
	const h = lookHost(key, state);
	return `:is(.markdown-preview-view:has(${h}:not(.is-example)), ${h}.is-example)`;
}

/** 테마 탭 겉모양의 짤 바탕 자리 */
export const CHAT_ROOT = chatRoot(GLOBAL_LOOK);

/** 상자에 붙는 겉모양 표시 이름 전부 */
export const LOOK_CLASSES = ["chimaera-outline", "chimaera-round", "chimaera-folded", "chimaera-kakao", "chimaera-is-dark", "chimaera-is-light", "chimaera-is-transparent", "chimaera-has-bg"];

/** 겉모양 → 상자에 붙일 표시 (bg: 화면 배경색을 칠하는지) */
export function lookClasses(look: ChatLook, bg: boolean): string[] {
	const on: [string, boolean][] = [
		["chimaera-outline", look.bubble === "outline"],
		["chimaera-round", look.bubble === "fill"], // 미믹 메모장 CSS의 .is-round
		["chimaera-folded", look.bubble === "folded"],
		["chimaera-kakao", !!look.mode],
		["chimaera-is-dark", look.mode === "dark"],
		["chimaera-is-light", look.mode === "light"],
		["chimaera-is-transparent", look.transparent],
		["chimaera-has-bg", bg],
	];
	return on.filter((x) => x[1]).map((x) => x[0]);
}
const CHIP = ":is(.chimaera-chat-day, .chimaera-chat-month)";

const STATE: [RegExp, string][] = [
	[/\.is-dark(?![\w-])/g, ".chimaera-is-dark"],
	[/\.is-light(?![\w-])/g, ".chimaera-is-light"],
	[/\.is-outline(?![\w-])/g, ".chimaera-outline"],
	[/\.is-transparent(?![\w-])/g, ".chimaera-is-transparent"],
	[/\.is-round(?![\w-])/g, ".chimaera-round"],
	[/\.is-folded(?![\w-])/g, ".chimaera-folded"],
];
const PART: [RegExp, string][] = [
	[/\.mimic-(?:kakao|memo)-row(?![\w-])/g, ".chimaera-msg"],
	[/\.mimic-(?:kakao|memo)-bubble(?![\w-])/g, ".chimaera-bubble"],
	[/\.mimic-(?:kakao|memo)-name(?![\w-])/g, ".chimaera-msg-name"],
	[/\.mimic-(?:kakao|memo)-date(?![\w-])/g, CHIP],
];
const IS_BLOCK = /(^&|\.mimic-block(?:-kakao|-memo)?(?![\w-]))/;
const IS_ROOT = /\.(?:mimic-kakao|mimic-memo|mimic|chimaera-chat)(?![\w-])/;

/** 괄호·따옴표 밖의 sep으로 자름 */
function splitTop(s: string, sep: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let cur = "";
	for (let i = 0; i < s.length; i++) {
		const ch = s[i];
		if (ch === '"' || ch === "'") {
			const j = s.indexOf(ch, i + 1);
			const end = j < 0 ? s.length - 1 : j;
			cur += s.slice(i, end + 1);
			i = end;
			continue;
		}
		if (ch === "(" || ch === "[") depth++;
		else if (ch === ")" || ch === "]") depth--;
		if (ch === sep && depth === 0) {
			out.push(cur);
			cur = "";
		} else cur += ch;
	}
	out.push(cur);
	return out;
}

/** 선택자 하나를 [잇는 기호, 조각]으로 */
function compounds(sel: string): { comb: string; comp: string }[] {
	const out: { comb: string; comp: string }[] = [];
	let depth = 0;
	let comb = "";
	let cur = "";
	const push = () => {
		if (cur) out.push({ comb: out.length ? comb || " " : "", comp: cur });
		cur = "";
		comb = "";
	};
	for (let i = 0; i < sel.length; i++) {
		const ch = sel[i];
		if (ch === '"' || ch === "'") {
			const j = sel.indexOf(ch, i + 1);
			const end = j < 0 ? sel.length - 1 : j;
			cur += sel.slice(i, end + 1);
			i = end;
			continue;
		}
		if (ch === "(" || ch === "[") depth++;
		else if (ch === ")" || ch === "]") depth--;
		if (depth === 0 && /[\s>+~]/.test(ch)) {
			if (cur) push();
			if (ch !== " " && ch !== "\n" && ch !== "\t" && ch !== "\r") comb = ` ${ch} `;
			continue;
		}
		cur += ch;
	}
	push();
	return out;
}

/** 조각 하나를 단순 선택자로 (.a.b:not(.c) → .a, .b, :not(.c)) */
function simples(s: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let cur = "";
	for (let i = 0; i < s.length; i++) {
		const ch = s[i];
		if (ch === '"' || ch === "'") {
			const j = s.indexOf(ch, i + 1);
			const end = j < 0 ? s.length - 1 : j;
			cur += s.slice(i, end + 1);
			i = end;
			continue;
		}
		if (depth === 0 && /[.:[#]/.test(ch) && cur && !(ch === ":" && cur === ":")) {
			out.push(cur);
			cur = "";
		}
		if (ch === "(" || ch === "[") depth++;
		else if (ch === ")" || ch === "]") depth--;
		cur += ch;
	}
	if (cur) out.push(cur);
	return out;
}

const STATE_NAME = /\.chimaera-(?:is-dark|is-light|outline|is-transparent|round|folded)(?![\w-])/;

/** 미믹 카톡·메모장 선택자 하나 → 키메라 선택자 (key: 어느 겉모양의 상자에만 먹일지) */
export function mapSelector(sel: string, key = GLOBAL_LOOK): string {
	const parts = compounds(sel.trim());
	if (!parts.length) return sel;
	// 바깥 상자(&, .mimic-block)까지는 하나로 합침. 겉모양 표시는 말풍선 상자에, 나머지(.theme-dark 등)는 body에
	let head = "body";
	let state = "";
	let rest = parts;
	const bi = parts.findIndex((p) => IS_BLOCK.test(p.comp));
	if (bi >= 0) {
		let pre = parts.slice(0, bi + 1).map((p) => p.comp.replace(/^(?:body|html)(?![\w-])/, "").replace(/&/g, "").replace(/\.mimic-block(?:-kakao|-memo)?(?![\w-])/g, "")).join("");
		for (const [re, to] of STATE) pre = pre.replace(re, to);
		for (const x of simples(pre)) {
			if (STATE_NAME.test(x)) state += x;
			else head += x;
		}
		rest = parts.slice(bi + 1);
	}
	const root = chatRoot(key, state);
	const out: string[] = [];
	const ri = rest.findIndex((p) => IS_ROOT.test(p.comp));
	if (ri < 0) out.push(" " + root);
	for (let i = 0; i < rest.length; i++) {
		const p = rest[i];
		let comp = p.comp;
		if (i === ri) comp = root + comp.replace(IS_ROOT, "").replace(/\.(?:mimic-kakao|mimic-memo|mimic|chimaera-chat)(?![\w-])/g, "");
		else {
			if (/\.mimic-(?:kakao|memo)-row(?![\w-])/.test(comp)) comp = comp.replace(/\.is-first(?![\w-])/g, ":not(.is-follow)");
			const isDate = /\.mimic-(?:kakao|memo)-date(?![\w-])/.test(comp);
			for (const [re, to] of PART) comp = comp.replace(re, to);
			// 미믹 날짜 칩은 .mimic-kakao-date 안의 span, 키메라는 그 칸 자체
			if (isDate && rest[i + 1]?.comp === "span") rest = [...rest.slice(0, i + 1), ...rest.slice(i + 2)];
		}
		out.push((i === 0 ? " " : p.comb) + comp);
	}
	return head + out.join("");
}

/** 중첩해서 쓴 안쪽 규칙은 이름만 바꿈 (&는 바깥 선택자) */
function mapNames(css: string): string {
	let out = css;
	for (const [re, to] of PART) out = out.replace(re, to);
	return out;
}

/** 주석을 지움 (따옴표 안은 그대로) */
function dropComments(s: string): string {
	let out = "";
	for (let i = 0; i < s.length; i++) {
		const ch = s[i];
		if (ch === '"' || ch === "'") {
			const j = s.indexOf(ch, i + 1);
			const end = j < 0 ? s.length - 1 : j;
			out += s.slice(i, end + 1);
			i = end;
		} else if (ch === "/" && s[i + 1] === "*") {
			const j = s.indexOf("*/", i + 2);
			i = j < 0 ? s.length : j + 1;
			out += " ";
		} else out += ch;
	}
	return out;
}

/** 규칙 덩어리를 하나씩: [앞부분, 안쪽] (@media 등도 같은 꼴) */
function rules(css: string): { pre: string; body: string }[] | null {
	const out: { pre: string; body: string }[] = [];
	let i = 0;
	const n = css.length;
	let start = 0;
	while (i < n) {
		const ch = css[i];
		if (ch === '"' || ch === "'") {
			const j = css.indexOf(ch, i + 1);
			i = j < 0 ? n : j + 1;
			continue;
		}
		if (ch === "/" && css[i + 1] === "*") {
			const j = css.indexOf("*/", i + 2);
			i = j < 0 ? n : j + 2;
			continue;
		}
		if (ch === ";" && !css.slice(start, i).includes("{")) {
			// 맨 바깥의 선언(--mk-mine: …;)은 짤 바탕에 붙임
			out.push({ pre: "", body: css.slice(start, i + 1) });
			start = i + 1;
		} else if (ch === "{") {
			let depth = 1;
			let j = i + 1;
			while (j < n && depth > 0) {
				const c = css[j];
				if (c === '"' || c === "'") {
					const k = css.indexOf(c, j + 1);
					j = k < 0 ? n : k + 1;
					continue;
				}
				if (c === "/" && css[j + 1] === "*") {
					const k = css.indexOf("*/", j + 2);
					j = k < 0 ? n : k + 2;
					continue;
				}
				if (c === "{") depth++;
				else if (c === "}") depth--;
				j++;
			}
			if (depth !== 0) return null;
			// 규칙 앞 주석(/* 둥근: 찢긴 종이, … */)은 선택자에서 뺌. 안 빼면 주석 속 쉼표에서 선택자가 잘려 규칙이 통째로 안 먹음
			out.push({ pre: dropComments(css.slice(start, i)).trim(), body: css.slice(i + 1, j - 1) });
			i = j;
			start = j;
			continue;
		} else if (ch === "}") return null;
		i++;
	}
	if (css.slice(start).replace(/\/\*[\s\S]*?\*\//g, "").trim()) out.push({ pre: "", body: css.slice(start) });
	return out;
}

/** 미믹 카톡용 CSS를 키메라 화면에 맞게. 괄호가 안 맞으면 null */
export function mimicCssToChimaera(css: string, key = GLOBAL_LOOK): string | null {
	const list = rules(css);
	if (!list) return null;
	const out: string[] = [];
	for (const r of list) {
		if (!r.pre) {
			if (r.body.trim()) out.push(`body ${chatRoot(key)} { ${r.body.trim()} }`);
			continue;
		}
		if (/^@(media|supports|container|layer)\b/i.test(r.pre)) {
			const inner = mimicCssToChimaera(r.body, key);
			if (inner === null) return null;
			out.push(`${r.pre} {\n${inner}\n}`);
			continue;
		}
		if (r.pre.startsWith("@")) {
			out.push(`${r.pre} {${r.body}}`);
			continue;
		}
		const sel = splitTop(r.pre, ",").map((x) => x.trim()).filter(Boolean).map((x) => mapSelector(x, key)).join(",\n");
		out.push(`${sel} {${/[{}]/.test(r.body) ? mapNames(r.body) : r.body}}`);
	}
	return out.join("\n");
}

/** 추가 CSS를 말풍선 화면에만 먹게. 괄호가 안 맞거나 @import가 있으면 null (아예 안 씀) */
export function scopeChatCss(css: string, key = GLOBAL_LOOK): string | null {
	const body = css.replace(/<\/?style/gi, "");
	if (!body.trim()) return "";
	if (/@import/i.test(body)) return null;
	return mimicCssToChimaera(body, key);
}

/** 겉모양 하나로 만드는 스타일 한 덩어리 (글꼴 파일, 글꼴, 추가 CSS). 글꼴 파일 주소는 밖에서 받음. key의 상자에만 먹음 */
export function lookStyle(look: ChatLook, fontUrl: (path: string) => string | null, key = GLOBAL_LOOK): { css: string; badCss: boolean } {
	const parts: string[] = [];
	if (look.font.startsWith("file:")) {
		const path = look.font.slice(5);
		const url = fontUrl(path);
		if (url) parts.push(`@font-face { font-family: "${fileFamily(path)}"; src: url("${url.replace(/["\\\n]/g, "")}"); }`);
	}
	const fam = fontCss(look.font);
	if (fam) parts.push(`${lookHost(key)} { font-family: ${fam}; }`);
	const extra = scopeChatCss(look.css, key);
	if (extra) parts.push(extra);
	return { css: parts.join("\n"), badCss: extra === null };
}
