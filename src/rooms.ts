// 채팅방 기억 (2.2.0)
//
// 카톡 채팅방 하나 = 폴더 하나. 그 폴더 안 '키메라 채팅방.md' 노트의 속성에 방 이름들과 저장 설정을 적는다.
// 볼트 안 보통 노트라서 어떤 동기화(옵시디언 싱크, 아이클라우드 등)로도 다른 기기에 따라간다.
// 파일 탐색기에서는 styles.css로 가린다. 마지막으로 저장한 날은 따로 적지 않고 폴더 안 카톡 노트에서 읽는다.
// 순수 글자 처리만 여기에. 볼트를 읽고 쓰는 건 main.ts
import { P_ROOM, readProps, setProps } from "./marks";

export const ROOM_NOTE = "키메라 채팅방"; // 노트 이름 (styles.css의 가리기 규칙과 같아야 함)

export type KakaoUnit = "day" | "month" | "year";

/** 채팅방마다 기억하는 저장 설정 */
export interface RoomConf {
	names: string[]; // 카톡 파일 첫 줄에서 읽은 방 이름들 (내보낸 사람에 따라 같은 방도 이름이 다름)
	unit: KakaoUnit;
	dateFolders: boolean;
	showNames: boolean;
	nameMap: string; // "원래이름=바꿀이름" 줄마다
	speakers: string; // 저장할 사람 줄마다, 비우면 전원
	follow: FollowKey[]; // 채팅 탭 '새 채팅방 기본값'을 따르는 항목. 적힌 값 대신 기본값을 씀
	app?: ChatApp; // 가져온 대화 파일 종류 (3.4.0). 없으면 그 전에 만든 채팅방이라 카톡
	theme?: string; // 이 채팅방 노트에만 입힐 테마 (3.5.0, 테마 탭 목록과 같은 id). 없거나 비면 테마 탭을 따름
}

export type ChatApp = "kakao" | "band";
/** 채팅방 목록에 붙이는 이름 */
export const appLabel = (conf: RoomConf) => (conf.app === "band" ? "밴드" : "카톡");

/** 채팅방마다 기본값을 따를 수 있는 항목. 방 이름·저장할 사람은 방마다 달라서 뺌 */
export const FOLLOW_KEYS = ["unit", "dateFolders", "showNames", "nameMap"] as const;
export type FollowKey = (typeof FOLLOW_KEYS)[number];
const isFollowKey = (v: unknown): v is FollowKey => (FOLLOW_KEYS as readonly unknown[]).includes(v);

/** 기본값을 따르는 항목을 기본값으로 채운 설정 (실제로 저장에 쓰는 값) */
export function resolveRoom(conf: RoomConf, def: RoomConf): RoomConf {
	const out: RoomConf = { ...conf, follow: [...conf.follow] };
	for (const k of conf.follow) (out as any)[k] = def[k];
	return out;
}

/** 채팅방 노트 본문: 이 노트를 우연히 본 사람이 당황하지 않게 */
export const ROOM_BODY = [
	"이 노트는 키메라 플러그인이 이 폴더의 채팅방을 기억하려고 만든 노트입니다.",
	"",
	"- 방 이름과 저장 설정이 이 노트의 속성에 들어 있습니다. 덕분에 다른 기기에서도 같은 채팅방으로 이어서 저장할 수 있습니다.",
	"- 파일 탐색기에서는 키메라가 가려 둡니다. 검색이나 빠른 전환기에 보이면 그냥 두셔도 됩니다.",
	"- 설정은 설정 > 키메라 > 채팅 > 채팅방에서 고칩니다.",
	"- 이 노트를 지우면 키메라가 이 채팅방을 잊습니다. 저장된 채팅 노트는 지워지지 않습니다.",
	"- 이 노트의 이름을 바꾸거나 이 노트만 다른 폴더로 옮기지 마십시오. 폴더째 옮기는 것은 괜찮습니다.",
	"",
].join("\n");

const isUnit = (v: unknown): v is KakaoUnit => v === "day" || v === "month" || v === "year";

/** 채팅방 노트 글 → 설정. 채팅방 노트가 아니면 null. 빠진 값은 fallback에서 */
export function readRoom(text: string, fallback: RoomConf): RoomConf | null {
	const v = readProps(text)[P_ROOM];
	if (!v || typeof v !== "object" || Array.isArray(v)) return null;
	const o = v as Record<string, unknown>;
	const str = (x: unknown, d: string) => (typeof x === "string" ? x : d);
	const bool = (x: unknown, d: boolean) => (typeof x === "boolean" ? x : d);
	return {
		names: Array.isArray(o.names) ? o.names.map((x) => String(x).trim()).filter((x) => x) : [],
		unit: isUnit(o.unit) ? o.unit : fallback.unit,
		dateFolders: bool(o.dateFolders, fallback.dateFolders),
		showNames: bool(o.showNames, fallback.showNames),
		nameMap: str(o.nameMap, fallback.nameMap),
		speakers: str(o.speakers, fallback.speakers),
		// 3.0까지 만든 채팅방은 follow가 없음 → 따로 정한 값 그대로 (예전과 같게)
		follow: Array.isArray(o.follow) ? [...new Set(o.follow.filter(isFollowKey))] : [],
		...(o.app === "kakao" || o.app === "band" ? { app: o.app } : {}),
		...(typeof o.theme === "string" && o.theme ? { theme: o.theme } : {}),
	};
}

/**
 * 설정을 적은 채팅방 노트 글. cur가 있으면 속성만 바꾸고 본문은 그대로.
 * 기본값을 따르는 항목도 지금 기본값을 같이 적어 둠 (3.0 이하 키메라가 읽어도 같은 값이 되게)
 */
export function roomText(conf: RoomConf, cur: string | null = null): string {
	return setProps(cur ?? ROOM_BODY, { [P_ROOM]: conf });
}

/**
 * 카톡 파일 첫 줄에서 방 이름. 못 읽으면 null
 * "보라 님과 카카오톡 대화" (모바일·PC 한국어), "KakaoTalk Chats with 보라" / "KakaoTalk Chats 보라" (안드로이드 영어),
 * "보라 with KakaoTalk Chats" (PC 영어)
 */
export function roomNameOf(head: string): string | null {
	const first = head.replace(/^﻿/, "").split(/\r?\n/).find((l) => l.trim() !== "")?.trim();
	if (!first) return null;
	const pats = [/^(.+?) 님과 카카오톡 대화$/, /^KakaoTalk Chats with (.+)$/i, /^KakaoTalk Chats (.+)$/i, /^(.+?) with KakaoTalk Chats$/i];
	for (const re of pats) {
		const m = re.exec(first);
		if (m && m[1].trim()) return m[1].trim();
	}
	return null;
}

/** 밴드 채팅 파일 이름 "BAND_Chat_슈쥬.txt"에서 방 이름. 아니면 null */
export function bandRoomName(fileName: string): string | null {
	const m = /^BAND_Chat_(.+?)(?: \(\d+\))?\.txt$/i.exec(fileName.trim());
	return m && m[1].trim() ? m[1].trim() : null;
}

// ── 2.1까지 저장한 카톡 폴더 → 채팅방 (업데이트 버튼) ──

export interface RoomGuess {
	folder: string; // 채팅방 폴더로 볼 곳 ("" = 볼트 맨 바깥)
	unit: KakaoUnit;
	dateFolders: boolean;
}

const YEAR = /^\d{4}$/;
const MONTH = /^(\d{4})\.\d{2}$/;
const DAY = /^(\d{4})\.(\d{2})\.\d{2}$/;

/**
 * 카톡 노트 하나의 경로 + 속성 → 그 노트를 저장했을 채팅방 폴더와 설정 짐작.
 * 일별 '년/년.월/년.월.일.md', 월별 '년/년.월.md', 년별 '년.md'면 날짜 폴더 위가 채팅방 폴더. 카톡 노트가 아니면 null
 */
export function guessRoom(path: string, props: Record<string, unknown>): RoomGuess | null {
	const segs = path.split("/");
	const base = segs.pop()!.replace(/\.md$/, "");
	const up = (n: number) => segs.slice(0, Math.max(0, segs.length - n)).join("/");
	const last = segs[segs.length - 1] ?? "";
	const last2 = segs[segs.length - 2] ?? "";
	if (typeof props["chimaera-count"] === "number") {
		const d = DAY.exec(base);
		if (d && last === `${d[1]}.${d[2]}` && last2 === d[1]) return { folder: up(2), unit: "day", dateFolders: true };
		return { folder: up(0), unit: "day", dateFolders: false };
	}
	if (!Array.isArray(props["chimaera-days"])) return null;
	const m = MONTH.exec(base);
	if (m) return last === m[1] ? { folder: up(1), unit: "month", dateFolders: true } : { folder: up(0), unit: "month", dateFolders: false };
	if (YEAR.test(base)) return { folder: up(0), unit: "year", dateFolders: true };
	return { folder: up(0), unit: "month", dateFolders: false };
}

/** 노트마다 짐작한 것 → 폴더마다 하나 (저장 단위·날짜 폴더는 많은 쪽) */
export function mergeGuesses(guesses: RoomGuess[]): RoomGuess[] {
	const by = new Map<string, RoomGuess[]>();
	for (const g of guesses) by.set(g.folder, [...(by.get(g.folder) ?? []), g]);
	const most = <T>(xs: T[]): T => {
		const n = new Map<T, number>();
		for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
		return [...n].sort((a, b) => b[1] - a[1])[0][0];
	};
	return [...by].map(([folder, gs]) => ({ folder, unit: most(gs.map((g) => g.unit)), dateFolders: most(gs.map((g) => g.dateFolders)) }));
}

/** 카톡 노트 속성 + 제목 → 저장된 날들 (YYYY.MM.DD). 일별은 제목, 월별·년별은 chimaera-days */
export function savedDays(basename: string, fm: Record<string, unknown> | undefined, titleDate: (b: string) => string | null): string[] {
	if (!fm) return [];
	if (typeof fm["chimaera-count"] === "number") {
		const d = titleDate(basename);
		return d ? [d] : [];
	}
	const days = fm["chimaera-days"];
	if (!Array.isArray(days)) return [];
	return days.map((e) => String(e).split("=")[0]).filter((k) => /^\d{4}\.\d{2}\.\d{2}$/.test(k));
}
