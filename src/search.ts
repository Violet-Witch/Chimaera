// 키메라 검색: 최근 것부터 보여 줌.
// 카톡 노트는 말풍선(메시지) 단위로 찾고 화자·날짜를 읽음. 키메라가 쓰지 않은 글과 이름 없이 저장된 카톡 줄은 줄 단위, 화자 없음
// 찾을 말: 띄어 쓴 낱말이 모두 들어 있어야 걸림. 낱말마다 띄어쓰기는 무시 ("사과감자" → "사과 감자"도 걸림)
import type { App, TFile } from "obsidian";
import { countNames, parseChat, stampDate, titleDate, visible } from "./chat";
import { isKakaoFile, splitFrontmatter } from "./marks";
import { ROOM_NOTE } from "./rooms";

/** 찾는 단위 하나 (말풍선 하나 또는 줄 하나) */
export interface Unit {
	start: number; // 파일 전체 기준 첫 줄 번호 (0부터, 속성 칸 포함)
	lines: { line: number; text: string }[]; // 빈 줄 뺀 줄들 (보이는 글자)
	speaker: string | null;
	text: string; // 줄들을 줄바꿈으로 이은 것
	norm: string; // 비교용: 작은 글자로, 띄어쓰기·줄바꿈 뺌
	date: string; // YYYY.MM.DD
	ts: number; // 같은 날 안에서 순서 (카톡 아닌 글의 생성 시각)
}

export interface Hit extends Unit {
	path: string;
	basename: string;
	line: number; // 데려갈 줄: 찾은 말이 처음 나오는 줄
}

export interface Query {
	text: string;
	speaker: string; // "" = 전부 (화자 없는 줄 포함), 그 밖 = 그 사람만
	others: boolean; // 키메라가 쓰지 않은 글(카톡 노트가 아닌 글)도 찾기
	from: string; // YYYY.MM.DD 또는 ""
	to: string;
	inScope: (file: TFile) => boolean;
}

export const norm = (s: string) => s.toLowerCase().replace(/[\s\u200C]+/g, ""); // \u200C: 메시지 안 빈 줄 자리

/** 찾을 말 → 낱말들 (비교용) */
/**
 * 최근 검색어 목록에 하나 넣기 (3.1.0): 맨 앞에 두고, 같은 말(띄어쓰기 몇 칸이든)은 하나만, max개 넘으면 오래된 것부터 뺌
 */
export function pushHistory(list: readonly string[], query: string, max: number): string[] {
	const q = query.trim().replace(/\s+/g, " ");
	if (!q || max <= 0) return list.slice(0, Math.max(0, max));
	return [q, ...list.filter((x) => x !== q)].slice(0, max);
}

export function tokens(q: string): string[] {
	return [...new Set(q.trim().split(/\s+/).map(norm).filter((t) => t))];
}

/** 낱말들을 글자 사이 띄어쓰기를 허용해서 찾는 정규식 (칠하기·선택용) */
export function tokenRegex(toks: string[]): RegExp | null {
	if (!toks.length) return null;
	const esc = (c: string) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	// 긴 낱말 먼저 (짧은 낱말이 긴 낱말 일부를 먼저 먹지 않게)
	const parts = [...toks].sort((a, b) => b.length - a.length).map((t) => [...t].map(esc).join("\\s*"));
	return new RegExp(parts.join("|"), "gi");
}

interface Cached {
	mtime: number;
	text: string;
	kakao: boolean;
	norm: string; // 파일 전체 비교용 (먼저 거르기)
	units?: Unit[];
	unitsKnown?: number; // units를 만들 때의 known 판 번호
}

/** 파일 내용을 들고 있다가 바뀐 것만 다시 읽음 */
export class ChatIndex {
	private files = new Map<string, Cached>();
	private knownSet = new Set<string>();
	private knownList: string[] = [];
	private knownVer = 0;
	private knownDirty = true;
	private loading: Promise<void> | null = null;
	private namesSig = "";
	private candList: [string, number][] = [];

	/** names: 설정의 '이름' 목록 (비면 키메라가 판단) */
	constructor(private app: App, private names: () => ReadonlySet<string> = () => new Set(), private me: () => string = () => "") {}

	/** 그 말의 화자. 이름 없이 쓴 답장(화자 "")은 내 이름으로 (내 이름이 없으면 화자 없음) */
	private who(u: Unit): string | null {
		return u.speaker === "" ? this.me().trim() || null : u.speaker;
	}

	/** 카톡 노트에서 줄 맨 앞 "…: "로 나온 말 전부와 나온 횟수 (많이 나온 순). 설정의 이름 고르기용 */
	get candidates(): [string, number][] {
		return this.candList;
	}

	/** 키메라 카톡 노트인지 (읽어 둔 것 기준, 옛 주석 표시 포함). 아직 안 읽었으면 null */
	isKakao(path: string): boolean | null {
		return this.files.get(path)?.kakao ?? null;
	}

	forget(path: string) {
		const c = this.files.get(path);
		this.files.delete(path);
		if (!c || c.kakao) this.knownDirty = true;
	}

	/** 화자로 볼 이름들 */
	get known(): ReadonlySet<string> {
		return this.knownSet;
	}
	/** 화자 목록 (많이 나온 순) */
	get speakers(): string[] {
		return this.knownList;
	}

	/** 바뀐 파일 다시 읽기 */
	load(): Promise<void> {
		if (!this.loading) this.loading = this.doLoad().finally(() => (this.loading = null));
		return this.loading;
	}

	private async doLoad() {
		const live = new Set<string>();
		let n = 0;
		for (const f of this.app.vault.getMarkdownFiles()) {
			live.add(f.path);
			const c = this.files.get(f.path);
			const mtime = f.stat?.mtime ?? 0;
			if (c && c.mtime === mtime) continue;
			const text = await this.app.vault.cachedRead(f);
			const kakao = isKakaoFile(text);
			if (kakao || c?.kakao) this.knownDirty = true;
			this.files.set(f.path, { mtime, text, kakao, norm: norm(visible(text)) });
			if (++n % 200 === 0) await new Promise((r) => setTimeout(r, 0));
		}
		for (const p of [...this.files.keys()]) if (!live.has(p)) this.forget(p);
		const names = this.names();
		const sig = [...names].join("|");
		if (sig !== this.namesSig) {
			this.namesSig = sig;
			this.knownDirty = true;
		}
		if (this.knownDirty) {
			const total = new Map<string, number>();
			for (const c of this.files.values()) {
				if (!c.kakao) continue;
				for (const [k, v] of countNames(splitFrontmatter(c.text).body.split("\n"))) total.set(k, (total.get(k) ?? 0) + v);
			}
			this.candList = [...total].sort((a, b) => b[1] - a[1]);
			// 이름 목록이 있으면 그것만 (많이 나온 순, 노트에 아직 없는 이름은 뒤에). 없으면 두 번 이상 나온 말
			this.knownList = names.size
				? [...names].sort((a, b) => (total.get(b) ?? 0) - (total.get(a) ?? 0))
				: this.candList.filter(([, v]) => v >= 2).map(([k]) => k);
			this.knownSet = new Set(this.knownList);
			this.knownVer++;
			this.knownDirty = false;
		}
	}

	private unitsOf(f: TFile, c: Cached): Unit[] {
		if (c.units && c.unitsKnown === this.knownVer) return c.units;
		c.units = buildUnits(f, c.text, c.kakao, this.knownSet, this.names());
		c.unitsKnown = this.knownVer;
		return c.units;
	}

	async search(q: Query): Promise<Hit[]> {
		await this.load();
		const toks = tokens(q.text);
		// 찾을 말 없이 기간만 고르면 그 기간 메시지를 전부 (날짜 검색, 3.1.0)
		if (!toks.length && !q.from && !q.to) return [];
		const out: Hit[] = [];
		for (const f of this.app.vault.getMarkdownFiles()) {
			if (!q.inScope(f) || f.basename === ROOM_NOTE) continue; // 채팅방 노트는 안 찾음
			const c = this.files.get(f.path);
			if (!c || (!c.kakao && !q.others)) continue;
			if (!toks.every((t) => c.norm.includes(t))) continue;
			for (const u of this.unitsOf(f, c)) {
				const speaker = this.who(u);
				if (q.speaker !== "" && speaker !== q.speaker) continue;
				if (q.from && u.date < q.from) continue;
				if (q.to && u.date > q.to) continue;
				if (!toks.every((t) => u.norm.includes(t))) continue;
				// 찾은 말이 처음 나오는 줄 (긴 메시지 안쪽에서 찾았으면 그 줄로 데려가려고)
				const at = toks.length ? u.lines.find((l) => toks.some((t) => norm(l.text).includes(t)))?.line ?? u.start : u.start;
				out.push({ ...u, speaker, path: f.path, basename: f.basename, line: at });
			}
		}
		return out.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.ts - a.ts || (a.path === b.path ? b.line - a.line : a.path < b.path ? 1 : -1)));
	}

	/**
	 * 날짜로 검색 (3.1.0): 그날 대화가 있는 카톡 노트마다 그날 첫 메시지 하나.
	 * 그날 대화가 하나도 없으면 가장 가까운 다음 날, 그것도 없으면 가장 가까운 앞 날. date는 실제로 찾은 날
	 */
	async dayStarts(date: string, inScope: (file: TFile) => boolean): Promise<{ date: string; hits: Hit[] }> {
		await this.load();
		const firsts = new Map<string, Hit>(); // "날짜\n경로" → 그날 그 노트의 첫 메시지
		let after = "";
		let before = "";
		for (const f of this.app.vault.getMarkdownFiles()) {
			if (!inScope(f) || f.basename === ROOM_NOTE) continue;
			const c = this.files.get(f.path);
			if (!c || !c.kakao) continue;
			for (const u of this.unitsOf(f, c)) {
				if (u.date > date && (!after || u.date < after)) after = u.date;
				if (u.date < date && u.date > before) before = u.date;
				const k = `${u.date}\n${f.path}`;
				const cur = firsts.get(k);
				if (!cur || u.start < cur.start) firsts.set(k, { ...u, speaker: this.who(u), path: f.path, basename: f.basename, line: u.start });
			}
		}
		const pick = (d: string) => [...firsts.values()].filter((h) => h.date === d).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
		const exact = pick(date);
		if (exact.length) return { date, hits: exact };
		const near = after || before;
		return { date: near, hits: near ? pick(near) : [] };
	}
}

/** 파일 한 개 → 찾는 단위들 */
export function buildUnits(f: TFile, text: string, kakao: boolean, known: ReadonlySet<string>, names: ReadonlySet<string> = new Set()): Unit[] {
	const { fm, body } = splitFrontmatter(text);
	const offset = fm ? fm.split("\n").length - 1 : 0;
	const lines = body.split("\n");
	const ctime = f.stat?.ctime ?? 0;
	const fileDate = titleDate(f.basename) ?? stampDate(ctime);
	const out: Unit[] = [];
	const unit = (start: number, ls: { line: number; text: string }[], speaker: string | null, date: string, ts: number): Unit => {
		const t = ls.map((l) => l.text).join("\n");
		return { start, lines: ls, speaker, text: t, norm: norm(t), date, ts };
	};
	if (!kakao) {
		lines.forEach((l, i) => {
			const t = l.replace(/\r$/, "");
			if (t.trim()) out.push(unit(offset + i, [{ line: offset + i, text: t }], null, fileDate, ctime));
		});
		return out;
	}
	// 메시지 첫 줄 + 이어지는 줄 (빈 줄로 나뉜 문단까지) = 말풍선 하나
	let cur: { start: number; ls: { line: number; text: string }[]; speaker: string | null; date: string } | null = null;
	const flush = () => {
		if (cur) out.push(unit(cur.start, cur.ls, cur.speaker, cur.date, 0));
		cur = null;
	};
	parseChat(lines, known, names).forEach((c, i) => {
		const line = offset + i;
		if (c.kind === "start") {
			flush();
			cur = { start: line, ls: [{ line, text: c.text }], speaker: c.speaker, date: c.date ?? fileDate };
		} else if (c.kind === "cont" && cur) {
			cur.ls.push({ line, text: c.text });
		} else if (c.kind === "blank") {
			// 메시지 안 빈 줄은 건너뜀 (다음 이름 줄이 오면 그때 끝남)
		} else {
			flush();
			// 이름 없이 저장된 날의 줄은 줄 하나씩, 화자 없음
			if (c.kind === "plain" || c.kind === "cont") out.push(unit(line, [{ line, text: c.text }], null, c.date ?? fileDate, 0));
		}
	});
	flush();
	return out;
}
