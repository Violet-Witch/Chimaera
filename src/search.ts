// 키메라 검색: 줄 단위로 찾고 최근 것부터 보여 줌. 카톡 노트는 화자·날짜를 읽고, 다른 글은 화자 없음
import type { App, TFile } from "obsidian";
import { countNames, parseChat, stampDate, titleDate, unescapeMd } from "./chat";
import { isKakaoFile, splitFrontmatter } from "./marks";

export interface Hit {
	path: string;
	basename: string;
	line: number; // 파일 전체 기준 줄 번호 (0부터, 속성 칸 포함)
	speaker: string | null;
	text: string; // 보이는 글자
	date: string; // YYYY.MM.DD
	ts: number; // 같은 날 안에서 순서 (카톡 아닌 글의 생성 시각)
}

export interface Query {
	text: string;
	speaker: string; // "" = 화자 있는 줄 전부, NO_SPEAKER = 화자 없는 줄까지 전부, 그 밖 = 그 사람만
	from: string; // YYYY.MM.DD 또는 ""
	to: string;
	inScope: (file: TFile) => boolean;
}

export const NO_SPEAKER = "\u0000none";

interface Cached {
	mtime: number;
	text: string;
	kakao: boolean;
	lines?: Hit[];
	linesKnown?: number; // lines를 만들 때의 known 판 번호
}

/** 파일 내용을 들고 있다가 바뀐 것만 다시 읽음 */
export class ChatIndex {
	private files = new Map<string, Cached>();
	private knownSet = new Set<string>();
	private knownList: string[] = [];
	private knownVer = 0;
	private knownDirty = true;
	private loading: Promise<void> | null = null;
	private notSig = "";

	private candList: [string, number][] = [];

	/** names: 설정의 '이름' 목록 (비면 키메라가 판단) */
	constructor(private app: App, private names: () => ReadonlySet<string> = () => new Set()) {}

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

	/** 카톡 노트들에서 이름으로 쓰인 것 (모두 합쳐 두 번 이상 나온 이름) */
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
			this.files.set(f.path, { mtime, text, kakao });
			if (++n % 200 === 0) await new Promise((r) => setTimeout(r, 0));
		}
		for (const p of [...this.files.keys()]) if (!live.has(p)) this.forget(p);
		const names = this.names();
		const sig = [...names].join("|");
		if (sig !== this.notSig) {
			this.notSig = sig;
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

	private linesOf(f: TFile, c: Cached): Hit[] {
		if (c.lines && c.linesKnown === this.knownVer) return c.lines;
		c.lines = buildLines(f, c.text, c.kakao, this.knownSet, this.names());
		c.linesKnown = this.knownVer;
		return c.lines;
	}

	async search(q: Query): Promise<Hit[]> {
		await this.load();
		const needle = q.text.trim().toLowerCase();
		if (!needle) return [];
		const out: Hit[] = [];
		for (const f of this.app.vault.getMarkdownFiles()) {
			if (!q.inScope(f)) continue;
			const c = this.files.get(f.path);
			if (!c) continue;
			if (!c.text.toLowerCase().includes(needle) && !unescapeMd(c.text).toLowerCase().includes(needle)) continue;
			for (const h of this.linesOf(f, c)) {
				if (q.speaker === "" && h.speaker === null) continue;
				if (q.speaker !== "" && q.speaker !== NO_SPEAKER && h.speaker !== q.speaker) continue;
				if (q.from && h.date < q.from) continue;
				if (q.to && h.date > q.to) continue;
				if (!h.text.toLowerCase().includes(needle)) continue;
				out.push(h);
			}
		}
		return out.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.ts - a.ts || (a.path === b.path ? b.line - a.line : a.path < b.path ? 1 : -1)));
	}
}

/** 파일 한 개 → 검색할 줄들 */
export function buildLines(f: TFile, text: string, kakao: boolean, known: ReadonlySet<string>, names: ReadonlySet<string> = new Set()): Hit[] {
	const { fm, body } = splitFrontmatter(text);
	const offset = fm ? fm.split("\n").length - 1 : 0;
	const lines = body.split("\n");
	const ctime = f.stat?.ctime ?? 0;
	const fileDate = titleDate(f.basename) ?? stampDate(ctime);
	const base = { path: f.path, basename: f.basename };
	const out: Hit[] = [];
	if (!kakao) {
		lines.forEach((l, i) => {
			const t = l.replace(/\r$/, "");
			if (t.trim()) out.push({ ...base, line: offset + i, speaker: null, text: t, date: fileDate, ts: ctime });
		});
		return out;
	}
	parseChat(lines, known, names).forEach((c, i) => {
		if (c.kind === "start" || c.kind === "cont" || c.kind === "plain") {
			// 이어지는 줄은 앞 메시지 화자로 침 (여러 줄 메시지)
			out.push({ ...base, line: offset + i, speaker: c.kind === "plain" ? null : c.speaker, text: c.text, date: c.date ?? fileDate, ts: 0 });
		}
	});
	return out;
}
