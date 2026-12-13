// 미믹 테마 읽기 (3.1.0): 미믹(카톡 짤 플러그인)의 겉모양을 읽음. 테마 탭(theme.ts)이 이 값을 옮겨 씀
// 3.3.0: 메모장 겉모양을 먼저 읽음 (말풍선이 키메라와 거의 같고 모양이 셋). 메모장 칸이 없는 테마는 카톡 겉모양
//
// 미믹 테마는 볼트의 mimic-themes 폴더 바로 안 .json 파일 ({ type: "mimic-theme", skins: { memo: {…}, kakao: {…} } }).
// 미믹이 깔려 있지 않아도 파일만 있으면 읽음. 한 번 옮겨 적을 뿐이라 미믹 테마를 고쳐도 키메라 겉모양은 그대로

export const MIMIC_THEME_FOLDER = "mimic-themes";
export const MIMIC_PLUGIN_ID = "mimic-style";

/** 키메라가 쓰는 색 세 가지 (#rrggbb) */
export interface ChatColors {
	bg: string;
	mine: string;
	other: string;
}

/** 미믹 카톡 기본색 (미믹 styles.css의 .mimic-kakao 라이트·다크) */
export const MIMIC_KAKAO: Record<"light" | "dark", ChatColors> = {
	light: { bg: "#bacee0", mine: "#fee500", other: "#ffffff" },
	dark: { bg: "#2a2d31", mine: "#fee500", other: "#3b3f45" },
};

/** 미믹 메모장 기본색 (미믹 styles.css의 .mimic-memo 라이트·다크). 테마 탭 모드의 기본색 (3.3.0) */
export const MIMIC_MEMO: Record<"light" | "dark", ChatColors> = {
	light: { bg: "#f4f1ea", mine: "#ffd84d", other: "#ffffff" },
	dark: { bg: "#1f1f1f", mine: "#ffd84d", other: "#333335" },
};

/** 테마 파일인지: mimic-themes 폴더 바로 안의 .json */
export function isMimicThemePath(p: string): boolean {
	const pre = MIMIC_THEME_FOLDER + "/";
	return p.startsWith(pre) && !p.slice(pre.length).includes("/") && /\.json$/i.test(p);
}

/** #rgb·#rrggbb만 받아 #rrggbb로. 아니면 "" */
export function hexColor(v: unknown): string {
	if (typeof v !== "string") return "";
	const t = v.trim().toLowerCase();
	if (/^#[0-9a-f]{6}$/.test(t)) return t;
	const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(t);
	return m ? `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}` : "";
}

/**
 * 미믹 카톡 겉모양 → 키메라 색. 비어 있는 색은 미믹 기본색으로 채움. 배경 투명이면 배경색은 "".
 * 미믹의 '시스템' 모드는 지금 옵시디언이 다크인지(dark)로 정함
 */
export function kakaoColors(look: any, dark: boolean): ChatColors {
	const l = look && typeof look === "object" ? look : {};
	const mode = l.mode === "light" || l.mode === "dark" ? l.mode : dark ? "dark" : "light";
	const base = MIMIC_KAKAO[mode as "light" | "dark"];
	return {
		// 미믹에서 '배경 투명'이면 노트 바탕 그대로 (키메라도 배경색을 안 칠함)
		bg: l.transparent === true ? "" : hexColor(l.bg) || base.bg,
		mine: hexColor(l.mine) || base.mine,
		other: hexColor(l.other) || base.other,
	};
}

/** 미믹 설정·테마의 겉모양 묶음에서 키메라가 쓸 것: 메모장, 없으면 카톡 */
export function pickMimicLook(skins: any): any | null {
	if (!skins || typeof skins !== "object") return null;
	for (const k of ["memo", "kakao"]) {
		const v = skins[k];
		if (v && typeof v === "object" && !Array.isArray(v)) return v;
	}
	return null;
}

/** 미믹 테마 파일에서 이름과 겉모양 (메모장, 없으면 카톡). 미믹 테마가 아니거나 둘 다 없으면 null */
export function readMimicTheme(text: string, path: string): { name: string; look: any } | null {
	let o: any;
	try {
		o = parseJsonc(text);
	} catch {
		return null;
	}
	if (!o || o.type !== "mimic-theme") return null;
	const look = pickMimicLook(o.skins);
	if (!look) return null;
	const name = typeof o.name === "string" && o.name.trim() ? o.name.trim() : path.replace(/^.*\//, "").replace(/\.json$/i, "");
	return { name, look };
}

/**
 * 손으로 고친 테마 파일도 읽히게 (미믹과 같은 방식): // 줄 주석, 블록 주석, 닫는 괄호 앞 끝 쉼표를 지우고 JSON으로 읽음.
 * 따옴표 안의 글자는 건드리지 않음
 */
export function parseJsonc(text: string): any {
	let out = "";
	let i = 0;
	const n = text.length;
	while (i < n) {
		const ch = text[i];
		if (ch === '"') {
			let j = i + 1;
			while (j < n && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
			out += text.slice(i, j + 1);
			i = j + 1;
		} else if (ch === "/" && text[i + 1] === "/") {
			while (i < n && text[i] !== "\n") i++;
		} else if (ch === "/" && text[i + 1] === "*") {
			const end = text.indexOf("*/", i + 2);
			i = end < 0 ? n : end + 2;
		} else {
			out += ch;
			i++;
		}
	}
	let clean = "";
	for (let k = 0; k < out.length; k++) {
		const ch = out[k];
		if (ch === '"') {
			let j = k + 1;
			while (j < out.length && out[j] !== '"') j += out[j] === "\\" ? 2 : 1;
			clean += out.slice(k, j + 1);
			k = j;
		} else if (ch === ",") {
			let j = k + 1;
			while (j < out.length && /\s/.test(out[j])) j++;
			if (out[j] !== "}" && out[j] !== "]") clean += ch;
		} else clean += ch;
	}
	return JSON.parse(clean.replace(/^﻿/, ""));
}
