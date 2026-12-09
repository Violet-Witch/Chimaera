import {
	App,
	addIcon,
	MarkdownView,
	Menu,
	Modal,
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	TAbstractFile,
	TFile,
	TFolder,
	WorkspaceLeaf,
	normalizePath,
} from "obsidian";
import {
	DayBlock,
	FormatOptions,
	KakaoFormat,
	KakaoMessage,
	KakaoReader,
	detectFormat,
	pcSpeaker,
	buildDayFile,
	buildPeriodFile,
	dayKey,
	mergeDayFile,
	mergePeriodFile,
	monthKey,
	toBlocks,
} from "./kakao";
import { titleDate } from "./chat";
import { KakaoUnit, ROOM_NOTE, RoomConf, RoomGuess, guessRoom, mergeGuesses, readRoom, roomNameOf, roomText, savedDays } from "./rooms";
import type { ButtonComponent } from "obsidian";
import { Character, InlineRecord, applyBottom, applyInline, hasOurMarks, removeAll, renameInRecords } from "./links";
import { P_INDEX, hasOldMarks, isKakaoFile, migrate, readProps, setProps } from "./marks";
import { Picked, checkFolder, folderIn, inheritedFrom, setDeep, uncheckFolder } from "./folders";
import { BubbleOptions, bubbleProcessor } from "./bubbles";
import { ChatIndex, Hit, tokenRegex, tokens } from "./search";
import { ChimaeraSearchView, SEARCH_VIEW } from "./searchView";
import { addBookmarkLine, cleanBookmarkName, defaultBookmarkName, sortBookmarks } from "./bookmarks";
import { EXAMPLE_LANG, exampleProcessor } from "./example";
import { GUIDE_NAME, guideText } from "./guide";

type LinkMode = "bottom" | "inline";
type Conflict = "skip" | "overwrite";

interface Settings {
	linkEnabled: boolean;
	linkSourceFolders: string[];
	linkSourceDeep: string[]; // 하위 폴더까지 포함할 노트 폴더
	linkTargetFolders: string[];
	linkTargetDeep: string[];
	linkSourceOff: string[]; // 하위까지에 딸려 온 폴더 중 하나만 끈 것 (1.0.0 뒤에 생김)
	linkTargetOff: string[];
	linkTargetFolder?: string; // 0.6 이하 (옮기기용)
	linkAliasProperty: string;
	linkTitleExcludes: string[]; // 제목으로는 안 찾을 인물 파일 경로
	linkMode: LinkMode;
	inlineLog: Record<string, InlineRecord[]>; // 0.4 이하 버전이 남긴 제자리 기록 (지우기용으로만 읽음)
	linkRenames: { from: string[]; path: string }[]; // 이름이 바뀐 인물 파일 (옛 링크 글자들 → 지금 경로). 다음 걸기·지우기 때 글에 반영하고 비움
	linkCheckFolders: string[]; // 링크 없는 글 찾기: 찾을 폴더
	linkCheckDeep: string[];
	linkCheckOff: string[];

	indexFolders: string[];
	indexDeep: string[]; // 안쪽 폴더들에도 인덱스 만들 폴더 (자기 자신은 앞 체크로 따로)
	indexOff: string[];

	kakaoEnabled: boolean;
	kakaoOutputFolder: string;
	kakaoUnit: KakaoUnit;
	kakaoFolderName: string; // 고른 곳 안에 새로 만들 폴더 이름. 비우면 바로 저장
	kakaoDateFolders: boolean; // 년·월 폴더로 나누기
	kakaoShowNames: boolean;
	kakaoNameMap: string; // "원래이름=바꿀이름" 줄마다
	kakaoSpeakers: string; // 뽑을 발화자, 줄마다. 비우면 전원
	kakaoConflict: Conflict;
	kakaoFrom: string; // YYYY-MM-DD, 비우면 처음부터
	kakaoTo: string; // YYYY-MM-DD, 비우면 끝까지
	kakaoDelFolders: string[]; // 키메라가 만든 카톡 지우기: 지울 폴더
	kakaoDelDeep: string[];
	kakaoDelOff: string[];

	bubbleEnabled: boolean; // 말풍선 보기
	bubbleFolders: string[]; // 말풍선을 보여 줄 폴더 (비면 키메라 카톡 노트 전부)
	bubbleDeep: string[];
	bubbleOff: string[];
	settingsTab: string; // 설정 화면에서 마지막에 본 탭
	bubbleMyName: string; // 오른쪽에 둘 이름
	bubbleMineColor: string; // 비면 테마 기본색
	bubbleOtherColor: string;
	bubbleFontScale: number; // 말풍선 글자 크기, 본문 글자에 대한 % (2.4.0)
	bubbleOpenReading: boolean; // 카톡 노트를 열면 읽기 모드로
	chatNames: string[]; // 이름 목록: 이 말만 화자로 봄 (비면 키메라가 판단). 카톡을 가져올 때 그 대화 이름이 자동으로 들어감

	searchFolders: string[]; // 키메라 검색: 찾을 폴더 (비면 볼트 전체)
	searchDeep: string[];
	searchOff: string[];

	bookmarkFolder: string; // 책갈피 폴더 (2.3.0). 분류마다 노트 하나. 없으면 처음 넣을 때 만듦. 비우면 볼트 맨 바깥
	bookmarkLastCategory: string; // 마지막으로 넣은 분류 (창을 열면 처음 고른 값)
}

const DEFAULTS: Settings = {
	linkEnabled: true,
	linkSourceFolders: [],
	linkSourceDeep: [],
	linkTargetFolders: [],
	linkTargetDeep: [],
	linkSourceOff: [],
	linkTargetOff: [],
	linkAliasProperty: "aliases",
	linkTitleExcludes: [],
	linkMode: "bottom",
	inlineLog: {},
	linkRenames: [],
	linkCheckFolders: [],
	linkCheckDeep: [],
	linkCheckOff: [],

	indexFolders: [],
	indexDeep: [],
	indexOff: [],

	kakaoEnabled: true,
	kakaoOutputFolder: "",
	kakaoUnit: "day",
	kakaoFolderName: "카톡",
	kakaoDateFolders: true,
	kakaoShowNames: true,
	kakaoNameMap: "",
	kakaoSpeakers: "",
	kakaoConflict: "skip",
	kakaoFrom: "",
	kakaoTo: "",
	kakaoDelFolders: [],
	kakaoDelDeep: [],
	kakaoDelOff: [],

	bubbleEnabled: true,
	bubbleFolders: [],
	bubbleDeep: [],
	bubbleOff: [],
	settingsTab: "link",
	bubbleMyName: "",
	bubbleMineColor: "",
	bubbleOtherColor: "",
	bubbleFontScale: 100,
	bubbleOpenReading: false,
	chatNames: [],

	searchFolders: [],
	searchDeep: [],
	searchOff: [],

	bookmarkFolder: "책갈피",
	bookmarkLastCategory: "",
};

// 리본 아이콘: 마녀 모자 쓰고 개껌 물고 슈크림 흘리는 사과 (24칸 그림을 100칸으로 키움)
const ICON_ID = "chimaera-apple";
const ICON_SVG = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><g class="apple"> <path d="M7.2 10.4C5.6 11.4 5 13 5 15c0 .9.15 1.7.4 2.4"/> <path d="M8.3 21.1c1.2.5 2.6.3 3.7-.2 1.1.5 2.5.7 3.7.2 1.9-.9 3.3-3.3 3.3-6.1 0-2-.6-3.6-2.2-4.6"/> <path d="M9.6 13.3v.9M14.4 13.3v.9"/> </g> <g class="hat"> <path d="M8.2 9.2 11 3.8c.9-1.7 3.2-2.3 4.9-.8"/> <path d="M12.8 4.6 16 9.2"/> <path d="M3 10.2c2.5-1.6 15.5-1.6 18 0-2.5 1.2-15.5 1.2-18 0z"/> </g> <g class="bone" fill="currentColor" stroke="none"> <rect x="9.2" y="17.3" width="5.6" height="1.5" rx=".4"/> <circle cx="9.2" cy="17.25" r=".95"/><circle cx="9.2" cy="18.85" r=".95"/> <circle cx="14.8" cy="17.25" r=".95"/><circle cx="14.8" cy="18.85" r=".95"/> </g> <g class="cream"> <path d="M7.4 18.9c.8.5.9 1.6.3 2.2-.3 1.2-1.7 1.6-2.6 1-1 .3-1.9-.6-1.5-1.6-.4-.9.4-1.8 1.3-1.6.6-.8 1.8-.7 2.5 0z" fill="currentColor" stroke-width="1"/> <path d="M4.2 22.2v.9" stroke-width="1.2"/> </g></g>`;

const say = (msg: string, ms = 6000) => new Notice(msg, ms);
const warn = (msg: string) => new Notice(msg, 9000);

const UNKNOWN_FORMAT =
	"키메라가 읽을 수 있는 언어가 아닙니다. (카톡 파일이 맞는데도 이 알림이 뜬다면 파일 앞 열 줄을 개발자에게 보내 주십시오)";
const nameWarning = (bad: string[]) =>
	`키메라가 그 이름으로는 둥지를 지을 수 없습니다. (폴더 이름에 쓸 수 없는 문자: ${bad.join(" ")})`;
const BIG_FILE = 50 * 1024 * 1024;
const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** 파일을 조금씩 잘라 한 줄씩 내주기 (큰 파일도 메모리를 조금만 씀) */
async function* fileLines(file: File): AsyncGenerator<string> {
	const reader = file.stream().getReader();
	const decoder = new TextDecoder("utf-8");
	let buf = "";
	let first = true;
	while (true) {
		const { value, done } = await reader.read();
		buf += decoder.decode(value ?? new Uint8Array(), { stream: !done });
		if (first) {
			buf = buf.replace(/^\uFEFF/, "");
			first = false;
		}
		let i: number;
		while ((i = buf.indexOf("\n")) !== -1) {
			yield buf.slice(0, i).replace(/\r$/, "");
			buf = buf.slice(i + 1);
		}
		// 줄바꿈 없이 끝없이 긴 덩어리(카톡이 아닌 파일)는 잘라서 내보냄
		if (buf.length > 1_000_000) {
			yield buf;
			buf = "";
		}
		if (done) break;
	}
	if (buf) yield buf.replace(/\r$/, "");
}

async function* textLines(text: string): AsyncGenerator<string> {
	for (const l of text.split("\n")) yield l.replace(/\r$/, "");
}

/** 큰 파일 먹이기 전 확인 */
function confirmBig(app: App, file: File): Promise<boolean> {
	return new Promise((resolve) => {
		const m = new Modal(app);
		let answered = false;
		m.titleEl.setText("키메라가 배탈이 날 수도 있습니다");
		m.contentEl.createEl("p", { text: `파일이 ${(file.size / 1024 / 1024).toFixed(1)}MB로 꽤 큽니다. 그래도 먹이시겠습니까?` });
		new Setting(m.contentEl)
			.addButton((b) => b.setButtonText("그만두기").onClick(() => { answered = true; m.close(); resolve(false); }))
			.addButton((b) => b.setButtonText("먹이기").setCta().onClick(() => { answered = true; m.close(); resolve(true); }));
		m.onClose = () => { if (!answered) resolve(false); };
		m.open();
	});
}

/** 키메라가 만든 카톡 지우기 전 확인 */
function confirmDelete(app: App, n: number): Promise<boolean> {
	return new Promise((resolve) => {
		const m = new Modal(app);
		let answered = false;
		m.titleEl.setText("키메라가 카톡을 토해 냅니다");
		m.contentEl.createEl("p", { text: `키메라가 만든 카톡 파일 ${n}개를 휴지통으로 보냅니다. 위키링크를 걸어 둔 파일도 같이 지워집니다.` });
		new Setting(m.contentEl)
			.addButton((b) => b.setButtonText("그만두기").onClick(() => { answered = true; m.close(); resolve(false); }))
			.addButton((b) => b.setButtonText("지우기").setWarning().onClick(() => { answered = true; m.close(); resolve(true); }));
		m.onClose = () => { if (!answered) resolve(false); };
		m.open();
	});
}

// 키메라가 만든 인덱스 표시 (읽기 화면엔 안 보임)
const OLD_INDEX_MARKER = "<!--chimaera-index-->"; // 1.0.0까지의 인덱스 표시. 지금은 속성(P_INDEX)

const lines = (s: string) =>
	s.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);

const inFolder = (path: string, folder: string) =>
	folder === "" || path.startsWith(folder + "/");

/** 기억한 채팅방 (rooms.ts) */
export interface Room {
	file: TFile; // 채팅방 노트
	folder: string; // 채팅방 폴더 ("" = 볼트 맨 바깥)
	conf: RoomConf;
}

/** 가져오기 창에서 고른 것 */
export interface ImportPlan {
	folder: string; // 저장할 폴더 (채팅방 폴더)
	conf: RoomConf;
	room: TFile | null; // 기억한 채팅방 노트. null이면 새 채팅방 (가져오기 전에 만듦)
	addName: string | null; // 이 채팅방 이름으로 새로 기억할 방 이름
	fromLast: string | null; // 이 날(YYYY.MM.DD, 마지막으로 저장한 날)부터 저장
}

const folderOf = (f: TFile) => (f.parent && f.parent.path !== "/" ? f.parent.path : "");
const isRoomNote = (f: TFile) => f.basename === ROOM_NOTE;
const joinPath = (...parts: string[]) => normalizePath(parts.filter((x) => x).join("/")).replace(/^\/$/, "");

export default class Chimaera extends Plugin {
	settings!: Settings;
	settingTab?: ChimaeraSettingTab;

	/** 카톡이 실제로 저장될 폴더 */
	kakaoBase(): string {
		const name = this.settings.kakaoFolderName.trim();
		const parent = this.settings.kakaoOutputFolder;
		return normalizePath([parent, name].filter((x) => x).join("/")).replace(/^\/$/, "");
	}

	// ── 채팅방 기억 (2.2.0) ─────────────────────────────

	/** 새 채팅방에 쓸 저장 설정: 카톡 탭의 '새 채팅방 기본값' */
	defaultRoomConf(): RoomConf {
		const s = this.settings;
		return { names: [], unit: s.kakaoUnit, dateFolders: s.kakaoDateFolders, showNames: s.kakaoShowNames, nameMap: s.kakaoNameMap, speakers: s.kakaoSpeakers };
	}

	/** 볼트에서 채팅방 노트를 모두 찾음 (폴더 경로 순) */
	async rooms(): Promise<Room[]> {
		const def = this.defaultRoomConf();
		const out: Room[] = [];
		for (const f of this.app.vault.getMarkdownFiles()) {
			if (!isRoomNote(f)) continue;
			const conf = readRoom(await this.app.vault.cachedRead(f), def);
			if (conf) out.push({ file: f, folder: folderOf(f), conf });
		}
		return out.sort((a, b) => a.folder.localeCompare(b.folder, "ko", { numeric: true }));
	}

	/** 폴더 안(하위 포함) 키메라 카톡 노트 중 가장 늦은 날 YYYY.MM.DD. 없으면 null */
	lastSavedDay(folder: string): string | null {
		const prefix = folder ? folder + "/" : "";
		const files = this.app.vault.getMarkdownFiles();
		// 이 폴더 안에 다른 채팅방 폴더가 있으면 그 안 노트는 그 채팅방 것
		const deeper = files.filter(isRoomNote).map(folderOf).filter((r) => r !== folder && r.startsWith(prefix));
		let best: string | null = null;
		for (const f of files) {
			if (prefix && !f.path.startsWith(prefix)) continue;
			if (deeper.some((r) => f.path.startsWith(r + "/"))) continue;
			const fm = this.app.metadataCache.getFileCache(f)?.frontmatter as Record<string, unknown> | undefined;
			for (const d of savedDays(f.basename, fm, titleDate)) if (!best || d > best) best = d;
		}
		return best;
	}

	/** 새 채팅방 폴더 기본값: 카톡 탭 저장 위치. 거기가 이미 다른 채팅방이면 그 옆에 방 이름으로 */
	newRoomFolder(name: string | null, rooms: Room[]): string {
		const used = new Set(rooms.map((r) => r.folder));
		const base = this.kakaoBase();
		if (!used.has(base)) return base;
		const stem = (name ?? "").replace(/[\[\]#^|*"\\/<>:?]/g, "").replace(/^\.+/, "").trim() || this.settings.kakaoFolderName.trim() || "카톡";
		let cand = joinPath(this.settings.kakaoOutputFolder, stem);
		for (let i = 2; used.has(cand); i++) cand = joinPath(this.settings.kakaoOutputFolder, `${stem} ${i}`);
		return cand;
	}

	async saveRoom(file: TFile, conf: RoomConf) {
		await this.app.vault.process(file, (t) => roomText(conf, t));
	}

	/** 채팅방 노트를 만들거나(이미 있으면 설정만 바꿈) 방 이름을 더함 */
	private async rememberRoom(plan: ImportPlan) {
		const names = plan.addName && !plan.conf.names.includes(plan.addName) ? [...plan.conf.names, plan.addName] : plan.conf.names;
		const conf = { ...plan.conf, names };
		const file = plan.room ?? this.app.vault.getAbstractFileByPath(joinPath(plan.folder, `${ROOM_NOTE}.md`));
		if (file instanceof TFile) {
			if (names !== plan.conf.names || !plan.room) await this.saveRoom(file, conf);
			return;
		}
		await this.ensureFolder(plan.folder);
		await this.app.vault.create(joinPath(plan.folder, `${ROOM_NOTE}.md`), roomText(conf));
	}

	/**
	 * 2.1까지 저장한 카톡 폴더를 채팅방으로 등록 (업데이트 버튼).
	 * 노트 경로로 채팅방 폴더·저장 단위·날짜 폴더를 짐작하고, 나머지 설정은 지금 카톡 탭 값.
	 * 방 이름은 옛 노트에 없어서 비워 둠 → 다음에 가져올 때 그 채팅방을 한 번 고르면 기억함.
	 * 이미 채팅방 안인 폴더, 볼트 맨 바깥은 건너뜀. 만든 개수를 돌려줌
	 */
	private async roomsFromOldNotes(guesses: RoomGuess[]): Promise<number> {
		const taken = (await this.rooms()).map((r) => r.folder);
		const inside = (f: string, r: string) => r === "" || f === r || f.startsWith(r + "/");
		const depth = (f: string) => f.split("/").length;
		let made = 0;
		// 깊은 폴더부터: 바깥 폴더를 먼저 만들면 안쪽 채팅방이 거기에 묻힘
		for (const g of mergeGuesses(guesses).sort((a, b) => depth(b.folder) - depth(a.folder))) {
			if (g.folder === "" || taken.some((r) => inside(g.folder, r))) continue;
			const conf: RoomConf = { ...this.defaultRoomConf(), unit: g.unit, dateFolders: g.dateFolders };
			await this.app.vault.create(joinPath(g.folder, `${ROOM_NOTE}.md`), roomText(conf));
			taken.push(g.folder);
			made++;
		}
		return made;
	}

	// 채팅방 노트를 파일 탐색기에서 가릴지: 기기마다 (옵시디언 볼트별 localStorage, 동기화 안 됨). 기본은 가림
	private static readonly HIDE_ROOMS_KEY = "chimaera-room-notes";

	get roomNotesHidden(): boolean {
		return this.app.loadLocalStorage?.(Chimaera.HIDE_ROOMS_KEY) !== "show";
	}

	setRoomNotesHidden(hidden: boolean) {
		this.app.saveLocalStorage?.(Chimaera.HIDE_ROOMS_KEY, hidden ? null : "show");
		this.applyRoomNoteHiding();
	}

	/** styles.css의 가리기 규칙은 body.chimaera-hide-rooms 아래에서만 켜짐 */
	applyRoomNoteHiding() {
		document.body?.toggleClass("chimaera-hide-rooms", this.roomNotesHidden);
	}

	onunload() {
		document.body?.removeClass("chimaera-hide-rooms");
	}

	/** 채팅방 잊기: 채팅방 노트만 휴지통으로 (카톡 노트는 그대로) */
	async forgetRoom(file: TFile) {
		await this.app.fileManager.trashFile(file);
		say("키메라가 이 채팅방을 잊었습니다. (저장된 카톡 노트는 그대로)");
	}

	/** 폴더 이름에 쓸 수 없는 문자 (모든 기기 공통 + 윈도우) */
	static badNameChars(name: string): string[] {
		const bad = new Set<string>();
		for (const ch of name) if ('[]#^|*"\\/<>:?'.includes(ch)) bad.add(ch);
		if (name.trim().startsWith(".")) bad.add("맨 앞의 .");
		return [...bad];
	}

	async onload() {
		const saved = (await this.loadData()) ?? {};
		// 0.1 버전에서 줄글로 저장된 값 옮기기
		if (typeof saved.linkSourceFolders === "string") saved.linkSourceFolders = lines(saved.linkSourceFolders);
		if (typeof saved.linkTitleExcludes === "string") saved.linkTitleExcludes = [];
		// 0.6 이하: 노트·글 폴더는 늘 하위까지 포함이었음 → 하위까지 켠 상태로 옮기기
		if (!saved.linkSourceDeep && Array.isArray(saved.linkSourceFolders)) saved.linkSourceDeep = [...saved.linkSourceFolders];
		if (!saved.linkTargetFolders && saved.linkTargetFolder) {
			saved.linkTargetFolders = [saved.linkTargetFolder];
			saved.linkTargetDeep = [saved.linkTargetFolder];
		}
		delete saved.linkTargetFolder;
		delete saved.bubbleNotNames; // 1.4.0 개발 중에만 있던 설정 (이름이 아닌 말 → 이름 목록으로 바뀜)
		delete saved.indexEnabled; // 2.1.0에서 인덱스 '사용' 토글이 없어짐 (늘 켜짐)
		this.settings = Object.assign({}, DEFAULTS, saved);

		this.settingTab = new ChimaeraSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		// 폴더가 생기거나 지워지거나 이름이 바뀌면 설정 목록 새로 고침
		const folderChanged = () => this.settingTab?.refresh();
		this.registerEvent(this.app.vault.on("create", (f) => { if (f instanceof TFolder) folderChanged(); }));
		this.registerEvent(this.app.vault.on("delete", (f) => { if (f instanceof TFolder) folderChanged(); }));
		addIcon(ICON_ID, ICON_SVG);
		this.addRibbonIcon(ICON_ID, "키메라", () => new ChimaeraModal(this.app, this).open());

		// 폴더 우클릭 메뉴
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile) => {
				// 분류 노트: 파일 탐색기 우클릭, 노트 오른쪽 위 ⋯ 메뉴 (2.3.0)
				if (file instanceof TFile && this.isBookmarkNote(file)) {
					menu.addItem((item) =>
						item.setTitle("책갈피 시간순으로 정렬").setIcon("arrow-down-wide-narrow").onClick(() => void this.sortBookmarkNote(file))
					);
					return;
				}
				if (file instanceof TFolder && file.path === (this.settings.bookmarkFolder || "/")) {
					menu.addItem((item) =>
						item.setTitle("책갈피 모두 시간순으로 정렬").setIcon("arrow-down-wide-narrow").onClick(() => void this.sortAllBookmarks())
					);
				}
				if (!(file instanceof TFolder)) return;
				menu.addItem((item) =>
					item.setTitle("이 폴더에 인덱스 만들기").setIcon("list").onClick(() => this.runIndex([file.path]))
				);
				menu.addItem((item) =>
					item.setTitle("이 폴더 인덱스 지우기").setIcon("trash").onClick(() => this.removeIndex([file.path]))
				);
			})
		);

		// 이름이 바뀌면 골라둔 폴더·제자리 기록도 따라가기
		this.registerEvent(
			this.app.vault.on("rename", async (file, oldPath) => {
				const s = this.settings;
				const log = s.inlineLog;
				let dirty = false;
				if (log[oldPath]) {
					log[file.path] = log[oldPath];
					delete log[oldPath];
					dirty = true;
				}
				if (file instanceof TFolder) {
					const move = (p: string) =>
						p === oldPath ? file.path : p.startsWith(oldPath + "/") ? file.path + p.slice(oldPath.length) : p;
					s.linkSourceFolders = s.linkSourceFolders.map(move);
					s.indexFolders = s.indexFolders.map(move);
					s.indexDeep = s.indexDeep.map(move);
					s.linkTitleExcludes = s.linkTitleExcludes.map(move);
					s.linkTargetFolders = s.linkTargetFolders.map(move);
					s.linkSourceDeep = s.linkSourceDeep.map(move);
					s.linkTargetDeep = s.linkTargetDeep.map(move);
					s.linkSourceOff = s.linkSourceOff.map(move);
					s.linkTargetOff = s.linkTargetOff.map(move);
					s.indexOff = s.indexOff.map(move);
					s.linkCheckFolders = s.linkCheckFolders.map(move);
					s.linkCheckDeep = s.linkCheckDeep.map(move);
					s.linkCheckOff = s.linkCheckOff.map(move);
					s.kakaoDelFolders = s.kakaoDelFolders.map(move);
					s.kakaoDelDeep = s.kakaoDelDeep.map(move);
					s.kakaoDelOff = s.kakaoDelOff.map(move);
					s.searchFolders = s.searchFolders.map(move);
					s.searchDeep = s.searchDeep.map(move);
					s.searchOff = s.searchOff.map(move);
					s.bubbleFolders = s.bubbleFolders.map(move);
					s.bubbleDeep = s.bubbleDeep.map(move);
					s.bubbleOff = s.bubbleOff.map(move);
					s.kakaoOutputFolder = move(s.kakaoOutputFolder);
					s.bookmarkFolder = move(s.bookmarkFolder);
					for (const r of s.linkRenames) r.path = move(r.path);
					for (const k of Object.keys(log)) {
						const nk = move(k);
						if (nk !== k) { log[nk] = log[k]; delete log[k]; }
					}
					dirty = true;
					this.settingTab?.refresh();
				}
				if (file instanceof TFile && file.extension === "md") {
					const i = s.linkTitleExcludes.indexOf(oldPath);
					if (i !== -1) { s.linkTitleExcludes[i] = file.path; dirty = true; }
					// 인물 파일 이름이 바뀌면 글마다 남긴 기록 속 링크 대상도 고쳐야 함.
					// 이 순간에 글을 고치면 옵시디언의 링크 자동 고침과 부딪혀(옵시디언이 옛 위치에 링크를 써 넣음) 글이 망가지고,
					// 링크 글자도 아직 경로가 붙은 모양(인물/멍뭉)으로 나옴 → 적어 두었다가 다음 걸기·지우기 때 반영(applyRenames)
					const prev = s.linkRenames.find((r) => r.path === oldPath);
					if (prev) {
						prev.path = file.path;
						dirty = true;
					}
					if (this.inEffective(file, s.linkSourceFolders, s.linkSourceDeep, s.linkSourceOff)) {
						const oldBase = oldPath.replace(/^.*\//, "").replace(/\.md$/, "");
						const oldLinks = [oldBase, oldPath.replace(/\.md$/, "")];
						if (prev) prev.from.push(...oldLinks.filter((l) => !prev.from.includes(l)));
						else s.linkRenames.push({ from: oldLinks, path: file.path });
						dirty = true;
					}
				}
				if (dirty) await this.saveSettings();
			})
		);

		// 명령 팔레트에서도 쓸 수 있게 남겨둠
		this.addCommand({ id: "open-panel", name: "키메라 열기", callback: () => new ChimaeraModal(this.app, this).open() });
		this.addCommand({ id: "link-characters", name: "백링크 걸기", callback: () => this.runLinks() });
		this.addCommand({ id: "unlink-characters", name: "백링크 지우기", callback: () => this.removeLinks() });
		this.addCommand({ id: "make-index", name: "인덱스 만들기", callback: () => this.runIndex() });
		this.addCommand({ id: "remove-index", name: "인덱스 지우기", callback: () => this.removeIndex() });
		this.addCommand({ id: "import-kakao", name: "카톡 파일 가져오기", callback: () => this.pickKakaoFile() });
		this.addCommand({ id: "open-search", name: "키메라 검색", callback: () => this.openSearch() });
		this.addCommand({ id: "make-guide", name: "사용법 노트 만들기", callback: () => void this.makeGuide() });
		this.addCommand({
			id: "sort-bookmarks",
			name: "책갈피 시간순으로 정렬",
			checkCallback: (checking) => {
				const f = this.app.workspace.getActiveFile();
				const ok = !!f && this.isBookmarkNote(f);
				if (ok && !checking) void this.sortBookmarkNote(f);
				return ok;
			},
		});
		this.addCommand({ id: "sort-all-bookmarks", name: "책갈피 모두 시간순으로 정렬", callback: () => this.sortAllBookmarks() });

		// ── 말풍선 보기·검색 (1.4.0)
		this.chatIndex = new ChatIndex(this.app, () => new Set(this.settings.chatNames));
		this.registerView(SEARCH_VIEW, (leaf) => new ChimaeraSearchView(leaf, this));
		this.registerMarkdownPostProcessor(bubbleProcessor(() => this.bubbleOptions()));
		// 예시 말풍선 코드블록 (3.0.0). 말풍선 보기를 꺼도 예시는 보임
		this.registerMarkdownCodeBlockProcessor(EXAMPLE_LANG, exampleProcessor(() => ({
			myName: this.settings.bubbleMyName,
			mineColor: this.settings.bubbleMineColor,
			otherColor: this.settings.bubbleOtherColor,
		})));
		this.applyRoomNoteHiding(); // 채팅방 노트 숨기기 (2.2.0, 기기마다)
		const forget = (f: TAbstractFile) => { if (f instanceof TFile) this.chatIndex.forget(f.path); };
		this.registerEvent(this.app.vault.on("modify", forget));
		this.registerEvent(this.app.vault.on("delete", forget));
		this.registerEvent(this.app.vault.on("rename", (f, old) => { this.chatIndex.forget(old); forget(f); }));
		this.registerEvent(this.app.workspace.on("file-open", (f) => this.openReadingIfKakao(f)));
		this.app.workspace.onLayoutReady?.(() => {
			// 화자 이름 목록을 미리 모아 둠 (말풍선이 "참고: …" 같은 내용 줄을 이름으로 오해하지 않게)
			this.chatIndex.load().then(() => this.rerenderPreviews());
		});
	}

	chatIndex!: ChatIndex;


	bubbleOptions(): BubbleOptions | null {
		const s = this.settings;
		if (!s.bubbleEnabled) return null;
		return {
			myName: s.bubbleMyName,
			mineColor: s.bubbleMineColor,
			otherColor: s.bubbleOtherColor,
			fontScale: s.bubbleFontScale,
			known: this.chatIndex.known,
			names: new Set(s.chatNames),
			inScope: (path) => this.inBubbleScope(path),
			onMenu: (x, y, id, sourcePath, text) => this.bubbleMenu(x, y, id, sourcePath, text),
		};
	}

	/** 말풍선 우클릭·길게 누르기 메뉴 (2.2.0) */
	bubbleMenu(x: number, y: number, id: string | null, sourcePath: string, text = "") {
		const menu = new Menu();
		const sel = window.getSelection()?.toString() ?? "";
		if (sel) menu.addItem((i) => i.setTitle("복사").setIcon("copy").onClick(() => void navigator.clipboard.writeText(sel)));
		menu.addItem((i) => i.setTitle("책갈피에 넣기").setIcon("bookmark-plus").onClick(() => this.openBookmarkModal(id, sourcePath, text)));
		menu.addItem((i) => i.setTitle("책갈피 링크 복사").setIcon("bookmark").onClick(() => void this.copyBookmark(id, sourcePath)));
		menu.showAtPosition({ x, y });
	}

	/** 그 메시지 블록 링크([[노트#^ID]])를 클립보드에. 링크 모양은 옵시디언 설정(위키링크·경로) 그대로 */
	async copyBookmark(id: string | null, sourcePath: string) {
		if (!id) {
			warn("키메라가 이 말풍선을 물 수 없습니다. (예전 카톡 노트: 설정 > 삭제·업데이트 탭의 '업데이트'를 먼저 눌러 주십시오)");
			return;
		}
		const f = this.app.vault.getAbstractFileByPath(sourcePath);
		if (!(f instanceof TFile)) return;
		const link = this.app.fileManager.generateMarkdownLink(f, "", "#^" + id);
		await navigator.clipboard.writeText(link);
		say(`키메라가 책갈피를 물어 왔습니다. (${link} 복사됨)`);
	}

	/** 책갈피 폴더의 분류 노트들 (이름순) */
	bookmarkCategories(): string[] {
		const dir = this.settings.bookmarkFolder;
		const f = this.app.vault.getAbstractFileByPath(dir || "/");
		if (!(f instanceof TFolder)) return [];
		return f.children
			.filter((c): c is TFile => c instanceof TFile && c.extension === "md")
			.map((c) => c.basename)
			.sort((a, b) => a.localeCompare(b, "ko"));
	}

	/** 책갈피에 넣기 창 (2.3.0) */
	openBookmarkModal(id: string | null, sourcePath: string, text: string) {
		if (!id) {
			warn("키메라가 이 말풍선을 물 수 없습니다. (예전 카톡 노트: 설정 > 삭제·업데이트 탭의 '업데이트'를 먼저 눌러 주십시오)");
			return;
		}
		new BookmarkModal(this.app, this, id, sourcePath, text).open();
	}

	/**
	 * 책갈피 폴더의 분류 노트에 그 메시지 링크 한 줄을 시간순 자리에 넣음. 분류 노트·폴더가 없으면 만듦.
	 * name이 비면 메시지 첫 줄 앞부분. 넣었으면 "added", 이미 있으면 "dup", 분류 이름이 잘못됐으면 "bad"
	 */
	async addBookmark(id: string, sourcePath: string, name: string, category: string, text = ""): Promise<"added" | "dup" | "bad"> {
		const s = this.settings;
		const cat = category.trim();
		if (!cat) {
			warn("키메라가 책갈피를 어디에 묻을지 모릅니다. (분류 이름을 적어 주십시오)");
			return "bad";
		}
		const bad = Chimaera.badNameChars(cat);
		if (bad.length) {
			warn(`키메라가 그 이름으로는 책갈피를 묻을 수 없습니다. (분류 이름에 쓸 수 없는 문자: ${bad.join(" ")})`);
			return "bad";
		}
		const src = this.app.vault.getAbstractFileByPath(sourcePath);
		if (!(src instanceof TFile)) return "bad";
		const label = cleanBookmarkName(name) || cleanBookmarkName(defaultBookmarkName(text)) || src.basename;
		const notePath = joinPath(s.bookmarkFolder, `${cat}.md`);
		const link = this.app.fileManager.generateMarkdownLink(src, notePath, "#^" + id, label);
		const line = `- ${link}`;
		if (s.bookmarkFolder) await this.ensureFolder(s.bookmarkFolder);
		const note = this.app.vault.getAbstractFileByPath(notePath);
		let added = true;
		if (note instanceof TFile) {
			await this.app.vault.process(note, (old) => {
				const r = addBookmarkLine(old, line);
				added = r.added;
				return r.text;
			});
		} else {
			await this.app.vault.create(notePath, line + "\n");
		}
		if (s.bookmarkLastCategory !== cat) {
			s.bookmarkLastCategory = cat;
			await this.saveSettings();
		}
		if (added) say(`키메라가 책갈피를 '${cat}'에 묻어 두었습니다. (${label})`);
		else say(`키메라가 이미 '${cat}'에 묻어 둔 책갈피입니다. (그대로 둠)`);
		return added ? "added" : "dup";
	}

	/** 지금 연 분류 노트의 책갈피 줄을 시간순으로 다시 늘어놓기 */
	async sortBookmarkNote(f: TFile | null) {
		if (!f || f.extension !== "md") return;
		let moved = false;
		await this.app.vault.process(f, (old) => {
			const t = sortBookmarks(old);
			moved = t !== old;
			return t;
		});
		say(moved ? "키메라가 책갈피를 시간순으로 다시 묻었습니다." : "키메라가 옮길 책갈피가 없습니다. (이미 시간순)");
	}

	/** 책갈피 폴더 바로 안의 노트(= 분류 노트)인지 */
	isBookmarkNote(f: TFile): boolean {
		return f.extension === "md" && (f.parent?.path ?? "/") === (this.settings.bookmarkFolder || "/");
	}

	/** 책갈피 폴더의 분류 노트 전부를 시간순으로 */
	async sortAllBookmarks() {
		const dir = this.app.vault.getAbstractFileByPath(this.settings.bookmarkFolder || "/");
		const notes = dir instanceof TFolder ? dir.children.filter((c): c is TFile => c instanceof TFile && c.extension === "md") : [];
		if (!notes.length) {
			say("키메라가 정렬할 책갈피를 찾지 못했습니다. (책갈피 폴더에 분류 노트 없음)");
			return;
		}
		let moved = 0;
		for (const f of notes) {
			await this.app.vault.process(f, (old) => {
				const t = sortBookmarks(old);
				if (t !== old) moved++;
				return t;
			});
		}
		say(moved ? `키메라가 책갈피를 시간순으로 다시 묻었습니다. (분류 ${moved}개 정렬)` : "키메라가 옮길 책갈피가 없습니다. (이미 시간순)");
	}

	/** 말풍선을 보여 줄 폴더 안인지 (아무 폴더도 안 고르면 키메라 카톡 노트 전부) */
	inBubbleScope(path: string): boolean {
		const s = this.settings;
		if (!s.bubbleFolders.length && !s.bubbleDeep.length) return true;
		const i = path.lastIndexOf("/");
		return folderIn(i === -1 ? "/" : path.slice(0, i), s.bubbleFolders, s.bubbleDeep, s.bubbleOff);
	}

	/** 읽기 모드 화면을 새로 그림 (말풍선 설정이 바뀌었을 때) */
	rerenderPreviews() {
		for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
			const v = leaf.view;
			if (v instanceof MarkdownView) v.previewMode?.rerender(true);
		}
	}

	/** 키메라 카톡 노트인지 (옵시디언이 읽어 둔 속성, 없으면 검색 색인의 판정 = 1.0.0 옛 주석 표시도 포함) */
	isKakaoNote(f: TFile): boolean {
		const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
		if (fm && (typeof fm["chimaera-count"] === "number" || Array.isArray(fm["chimaera-days"]))) return true;
		return this.chatIndex.isKakao(f.path) === true;
	}

	private readingDone = new WeakMap<WorkspaceLeaf, string>();

	/** 카톡 노트를 열면 읽기 모드로. 같은 탭에서 같은 노트로 돌아올 때는 사용자가 고른 모드 그대로 */
	private openReadingIfKakao(f: TFile | null) {
		if (!f || !this.settings.bubbleOpenReading) return;
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view || view.file !== f) return;
		const leaf = view.leaf;
		if (this.readingDone.get(leaf) === f.path) return;
		this.readingDone.set(leaf, f.path);
		if (!this.isKakaoNote(f) || !this.inBubbleScope(f.path) || view.getMode() === "preview") return;
		const st = leaf.getViewState();
		leaf.setViewState({ ...st, state: { ...st.state, mode: "preview" } });
	}

	async openSearch() {
		const ws = this.app.workspace;
		let leaf = ws.getLeavesOfType(SEARCH_VIEW)[0];
		if (!leaf) {
			leaf = ws.getRightLeaf(false) ?? ws.getLeaf("split");
			await leaf.setViewState({ type: SEARCH_VIEW, active: true });
		}
		ws.revealLeaf(leaf);
		(leaf.view as ChimaeraSearchView).focusInput?.();
	}

	/** 검색 결과 줄로 데려가기. 이미 열린 탭이 있으면 그 탭, 없으면 가운데 최근 탭 */
	async jumpTo(hit: Hit, query: string) {
		const ws = this.app.workspace;
		const file = this.app.vault.getAbstractFileByPath(hit.path);
		if (!(file instanceof TFile)) return;
		let leaf = ws.getLeavesOfType("markdown").find((l) => (l.view as MarkdownView).file?.path === hit.path && l.getRoot() === ws.rootSplit);
		const reuse = !!leaf;
		if (!leaf) {
			const recent = ws.getMostRecentLeaf(ws.rootSplit);
			leaf = recent && !recent.getViewState().pinned ? recent : ws.getLeaf("tab");
			const reading = this.settings.bubbleOpenReading && this.isKakaoNote(file) && this.inBubbleScope(file.path);
			if (reading) this.readingDone.set(leaf, file.path);
			await leaf.openFile(file, { active: true, state: reading ? { mode: "preview" } : undefined });
		}
		ws.setActiveLeaf(leaf, { focus: true });
		if (reuse) ws.revealLeaf(leaf);
		const view = leaf.view;
		if (!(view instanceof MarkdownView)) return;
		const line = hit.line;
		if (view.getMode() === "source") {
			const ed = view.editor;
			const text = ed.getLine(line) ?? "";
			// 찾은 낱말 하나를 선택 (띄어쓰기 무시). 이스케이프 등으로 못 찾으면 줄 전체
			const re = tokenRegex(tokens(query));
			const m = re ? re.exec(text) : null;
			const from = { line, ch: m ? m.index : 0 };
			const to = { line, ch: m ? m.index + m[0].length : text.length };
			ed.setSelection(from, to);
			ed.scrollIntoView({ from, to }, true);
			return;
		}
		// 읽기 모드: 찾은 줄로 스크롤하고, 그 메시지의 말풍선 조각을 모두 잠깐 칠함
		view.setEphemeralState({ line });
		const flash = (tries: number) => {
			const root = view.previewMode.containerEl;
			const el = root.querySelector(`[data-line="${line}"]`) as HTMLElement | null;
			if (!el) {
				if (tries > 0) window.setTimeout(() => flash(tries - 1), 120);
				return;
			}
			el.scrollIntoView({ block: "center" });
			const pieces = Array.from(root.querySelectorAll(`.chimaera-bubble[data-msg="${hit.start}"]`)) as HTMLElement[];
			const targets = pieces.length ? pieces : [(el.closest(".chimaera-bubble") as HTMLElement | null) ?? el];
			for (const t of targets) {
				t.removeClass("chimaera-flash");
				void t.offsetWidth;
				t.addClass("chimaera-flash");
				window.setTimeout(() => t.removeClass("chimaera-flash"), 1600);
			}
		};
		window.setTimeout(() => flash(10), 60);
	}

	/** 검색 범위에 드는 파일인지 (아무 폴더도 안 고르면 볼트 전체) */
	inSearchScope(f: TFile): boolean {
		const s = this.settings;
		if (!s.searchFolders.length && !s.searchDeep.length) return true;
		return folderIn(f.parent?.path ?? "", s.searchFolders, s.searchDeep, s.searchOff);
	}

	folderTree(parent: HTMLElement, expanded: Set<string>, opt: TreeOptions) {
		return new FolderTree(this.app, parent, expanded, opt);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	openSettings() {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const setting = (this.app as any).setting;
		setting?.open();
		setting?.openTabById(this.manifest.id);
	}

	closeSettings() {
		(this.app as any).setting?.close();
	}

	/** 사용법 노트를 볼트 맨 위에 만들고 읽기 모드로 엶 (같은 이름이 있으면 번호, 있던 노트는 안 덮어씀) (3.0.0) */
	async makeGuide(): Promise<string> {
		let path = `${GUIDE_NAME}.md`;
		for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = `${GUIDE_NAME} ${n}.md`;
		await this.app.vault.create(path, guideText());
		const file = this.app.vault.getAbstractFileByPath(path);
		this.closeSettings();
		if (file instanceof TFile) await this.app.workspace.getLeaf(true).openFile(file, { state: { mode: "preview" } });
		return path;
	}

	allFolders(): string[] {
		return this.app.vault
			.getAllLoadedFiles()
			.filter((f): f is TFolder => f instanceof TFolder && f.path !== "/" && !f.path.split("/").some((p) => p.startsWith(".")))
			.map((f) => f.path)
			.sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
	}

	/** 헷갈림 없이 그 파일을 가리키는 링크 글자 (옵시디언 설정 따름) */
	linkTextFor(file: TFile, sourcePath = ""): string {
		return this.app.metadataCache.fileToLinktext(file, sourcePath, true);
	}

	// ── 공통 ───────────────────────────────────────────

	/** 체크한 폴더 + 하위까지 켠 폴더의 안쪽 폴더들 - 뺀 폴더 (실제로 있는 것만). 규칙은 folders.ts */
	effectiveFolders(selected: string[], deep: string[], off: string[]): Set<string> {
		return new Set(this.allFolders().filter((f) => folderIn(f, selected, deep, off)));
	}

	private inEffective(file: TFile, selected: string[], deep: string[], off: string[]): boolean {
		return folderIn(file.parent?.path ?? "", selected, deep, off);
	}

	/** 고른 폴더들 안의 노트 (하위는 하위까지 켠 경우만) */
	private notesIn(selected: string[], deep: string[], off: string[]): TFile[] {
		const set = this.effectiveFolders(selected, deep, off);
		// 채팅방 노트는 백링크·링크 없는 글·카톡 지우기에서 뺌
		return this.app.vault.getMarkdownFiles().filter((f) => set.has(f.parent?.path ?? "") && !isRoomNote(f));
	}

	private async ensureFolder(path: string) {
		if (path === "") return;
		let cur = "";
		for (const p of path.split("/")) {
			cur = cur ? `${cur}/${p}` : p;
			if (!this.app.vault.getAbstractFileByPath(cur)) await this.app.vault.createFolder(cur);
		}
	}

	private async writeFile(path: string, content: string) {
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFile) await this.app.vault.modify(existing, content);
		else await this.app.vault.create(path, content);
	}

	// ── 1. 백링크 ──────────────────────────────────────

	/** 고른 인물 폴더 안 인물 파일들 (대상 폴더 안 파일은 제외) */
	characterFiles(): TFile[] {
		const s = this.settings;
		const targets = this.effectiveFolders(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff);
		return this.notesIn(s.linkSourceFolders, s.linkSourceDeep, s.linkSourceOff)
			.filter((f) => !targets.has(f.parent?.path ?? ""))
			.sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
	}

	private collectCharacters(): Character[] {
		const excludes = new Set(this.settings.linkTitleExcludes);
		const prop = this.settings.linkAliasProperty.trim();
		const chars: Character[] = [];
		for (const file of this.characterFiles()) {
			const terms: string[] = [];
			if (!excludes.has(file.path)) terms.push(file.basename);
			const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
			const raw = prop ? fm?.[prop] : undefined;
			const aliases = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
			for (const a of aliases) {
				const t = String(a).trim();
				if (t && !terms.includes(t)) terms.push(t);
			}
			if (terms.length > 0) chars.push({ path: file.path, linkText: this.linkTextFor(file), name: file.basename, terms });
		}
		return chars;
	}

	async runLinks() {
		const s = this.settings;
		if (s.linkSourceFolders.length + s.linkSourceDeep.length === 0 || s.linkTargetFolders.length + s.linkTargetDeep.length === 0) {
			warn("키메라는 당신을 죽일 것입니다. (링크할 노트/글 폴더 미지정)");
			this.openSettings();
			return;
		}
		const targetNotes = this.notesIn(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff);
		if (this.effectiveFolders(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff).size === 0) {
			warn(`키메라가 대상 폴더를 찾지 못했습니다. (링크를 달 글 폴더: ${[...s.linkTargetFolders, ...s.linkTargetDeep].join(", ")})`);
			return;
		}
		await this.applyRenames();
		const chars = this.collectCharacters();
		let changed = 0;

		for (const file of targetNotes) {
			const resolve = (lt: string) => this.app.metadataCache.getFirstLinkpathDest(lt, file.path)?.path ?? null;
			const legacy = s.inlineLog[file.path];
			let did = false;
			await this.app.vault.process(file, (data) => {
				let base = data;
				// 옛 버전이 설정에 남긴 제자리 기록이 있으면 먼저 풀기
				if (legacy) base = removeAll(base, legacy).text ?? base;
				const next = (s.linkMode === "inline" ? applyInline(base, chars, resolve) : applyBottom(base, chars)) ?? base;
				if (next === data) return data;
				did = true;
				return next;
			});
			if (legacy) delete s.inlineLog[file.path];
			if (did) changed++;
		}
		await this.saveSettings();
		say(
			changed
				? `키메라가 글 ${changed}개에 발자국을 남겼습니다. (노트 ${chars.length}개 기준, 링크 건 글 ${changed}개)`
				: "키메라가 남길 발자국이 없습니다. (바뀐 글 없음)"
		);
	}

	/** 키메라가 건 링크만 지움 (볼트 전체에서 키메라 표시가 있는 글만) */
	async removeLinks() {
		const s = this.settings;
		let changed = 0;
		let missing = 0;
		await this.applyRenames();

		for (const file of this.app.vault.getMarkdownFiles()) {
			const legacy = s.inlineLog[file.path] ?? [];
			const cached = await this.app.vault.cachedRead(file);
			if (!legacy.length && !hasOurMarks(cached)) continue;
			let did = false;
			await this.app.vault.process(file, (data) => {
				const r = removeAll(data, legacy);
				missing += r.left;
				if (r.text === null) return data;
				// 옛 표시를 속성으로 옮기기만 한 글(카톡·인덱스 등)은 '정리한 글'로 세지 않음
				if (r.text !== migrate(data)) did = true;
				return r.text;
			});
			if (did) changed++;
		}
		s.inlineLog = {};
		await this.saveSettings();
		say(
			`키메라가 발자국을 핥아 지웠습니다. (정리한 글 ${changed}개)` +
				(missing ? `\n키메라가 당신의 발자국을 구경하고 왔습니다. (손으로 고쳐져 못 찾은 링크 ${missing}개)` : ""),
			missing ? 9000 : 6000
		);
	}

	/**
	 * 적어 둔 인물 이름 바뀜을 글마다 남긴 기록(제자리·맨 아래 줄)에 반영.
	 * 이름이 바뀐 직후가 아니라 걸기·지우기 직전에 해야 옵시디언의 링크 자동 고침이 끝난 뒤라 안전하고,
	 * 링크 글자도 옵시디언이 본문에 써 넣는 모양(멍뭉)과 같게 나옴
	 */
	private async applyRenames() {
		const s = this.settings;
		if (s.linkRenames.length === 0) return;
		const jobs: { from: string[]; to: string }[] = [];
		for (const r of s.linkRenames) {
			const f = this.app.vault.getAbstractFileByPath(r.path);
			if (f instanceof TFile) jobs.push({ from: r.from, to: this.linkTextFor(f) });
		}
		if (jobs.length) {
			for (const note of this.app.vault.getMarkdownFiles()) {
				const t = await this.app.vault.cachedRead(note);
				if (!hasOurMarks(t)) continue;
				await this.app.vault.process(note, (d) => jobs.reduce((x, j) => renameInRecords(x, j.from, j.to) ?? x, d));
			}
		}
		s.linkRenames = [];
		await this.saveSettings();
	}

	// ── 2. 인덱스 ──────────────────────────────────────

	async runIndex(folders: string[] = this.indexTargets()) {
		if (folders.length === 0) {
			warn("키메라가 인덱스 폴더를 먹고싶어합니다. (인덱스 폴더 미지정)");
			this.openSettings();
			return;
		}
		let made = 0;
		const blocked: string[] = [];
		// 깊은 폴더부터: 위쪽 인덱스를 쓸 때 안쪽 인덱스가 이미 있어야 하위 폴더 줄에 링크가 걸림
		const depth = (p: string) => p.split("/").length;
		const ordered = [...folders].sort((a, b) => depth(b) - depth(a));
		for (const path of ordered) {
			const folder = this.app.vault.getAbstractFileByPath(path);
			if (!(folder instanceof TFolder)) continue;
			const indexName = `${folder.name}.md`;

			const subfolders = folder.children
				.filter((c): c is TFolder => c instanceof TFolder && !c.name.startsWith("."))
				.sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
			const notes = folder.children
				.filter((c): c is TFile => c instanceof TFile && c.extension === "md" && c.name !== indexName && !isRoomNote(c))
				.sort((a, b) => a.basename.localeCompare(b.basename, "ko", { numeric: true }));
			if (subfolders.length === 0 && notes.length === 0) continue;

			const out = [`# ${folder.name}`, ""];
			if (subfolders.length) {
				out.push("## 📁 하위 폴더", "");
				for (const sf of subfolders) {
					// 하위 폴더에 인덱스(폴더이름.md)가 있을 때만 링크
					const idx = this.app.vault.getAbstractFileByPath(normalizePath(`${sf.path}/${sf.name}.md`));
					out.push(idx instanceof TFile ? `- [[${this.linkTextFor(idx, `${folder.path}/${indexName}`)}|📁 ${sf.name}]]` : `- 📁 ${sf.name}`);
				}
				out.push("");
			}
			if (notes.length) {
				out.push("## 📄 노트", "");
				for (const n of notes) {
					const lt = this.linkTextFor(n, `${folder.path}/${indexName}`);
					out.push(lt === n.basename ? `- [[${lt}]]` : `- [[${lt}|${n.basename}]]`);
				}
				out.push("");
			}

			const indexPath = normalizePath(`${folder.path}/${indexName}`);
			const existing = this.app.vault.getAbstractFileByPath(indexPath);
			if (existing instanceof TFile && !(await this.isOurIndex(existing))) {
				// 같은 이름인데 키메라가 만든 게 아님 → 손 안 댐
				blocked.push(indexPath);
				continue;
			}
			await this.writeFile(indexPath, setProps(out.join("\n").replace(/\s+$/, "") + "\n", { [P_INDEX]: true }));
			made++;
		}
		let msg = made
			? `키메라가 폴더 ${made}개를 둥지에 보관했습니다. (인덱스 ${made}개 생성)`
			: "키메라 둥지에 넣을 게 없습니다. (빈 폴더)";
		if (blocked.length) msg += `\n키메라는 남의 둥지를 건드리지 않습니다. (같은 이름 파일이 있어 건너뜀: ${blocked.join(", ")})`;
		say(msg, blocked.length ? 12000 : 6000);
	}

		indexTargets(): string[] {
		return [...this.effectiveFolders(this.settings.indexFolders, this.settings.indexDeep, this.settings.indexOff)];
	}

	/** 키메라가 만든 인덱스인지 (표시가 있는지) */
	private async isOurIndex(file: TFile): Promise<boolean> {
		const text = await this.app.vault.cachedRead(file);
		return text.includes(OLD_INDEX_MARKER) || readProps(text)[P_INDEX] === true;
	}

	async removeIndex(folders: string[] = this.indexTargets()) {
		let removed = 0;
		for (const path of folders) {
			const folder = this.app.vault.getAbstractFileByPath(path);
			if (!(folder instanceof TFolder)) continue;
			const f = this.app.vault.getAbstractFileByPath(normalizePath(`${folder.path}/${folder.name}.md`));
			if (f instanceof TFile && (await this.isOurIndex(f))) {
				await this.app.fileManager.trashFile(f);
				removed++;
			}
		}
		say(`키메라가 인덱스 ${removed}개를 먹어 치웠습니다. (휴지통으로 이동)`);
	}

	// ── 링크 없는 글 찾기 ──────────────────────────────

	/** 고른 폴더 안에서 나가는 위키링크가 하나도 없는 글 */
	unlinkedIn(selected: string[], deep: string[], off: string[]): TFile[] {
		return this.notesIn(selected, deep, off)
			.filter((f) => !(this.app.metadataCache.getFileCache(f)?.links?.length))
			.sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
	}

	showUnlinked() {
		const s = this.settings;
		if (s.linkCheckFolders.length + s.linkCheckDeep.length === 0) {
			warn("키메라가 살펴볼 폴더를 모릅니다. (링크 없는 글 찾을 폴더 미지정)");
			return;
		}
		const files = this.unlinkedIn(s.linkCheckFolders, s.linkCheckDeep, s.linkCheckOff);
		if (files.length === 0) {
			say("키메라가 링크 없는 글을 찾지 못했습니다. (모든 글에 링크 있음)");
			return;
		}
		new FileListModal(this.app, this, `링크 없는 글 ${files.length}개`, files).open();
	}

	// ── 키메라가 만든 카톡 지우기 ──────────────────────

	/** 고른 폴더 안의 키메라 카톡 파일 (위키링크를 걸어 둔 파일도 포함) */
	async kakaoFilesIn(selected: string[], deep: string[], off: string[]): Promise<TFile[]> {
		const out: TFile[] = [];
		for (const f of this.notesIn(selected, deep, off)) if (isKakaoFile(await this.app.vault.cachedRead(f))) out.push(f);
		return out;
	}

	async deleteKakao(files: TFile[]) {
		for (const f of files) await this.app.fileManager.trashFile(f);
		say(`키메라가 카톡 ${files.length}개를 토해 냈습니다. (휴지통으로 이동)`);
	}

	async pickDeleteKakao() {
		const s = this.settings;
		if (s.kakaoDelFolders.length + s.kakaoDelDeep.length === 0) {
			warn("키메라가 치울 폴더를 모릅니다. (지울 카톡 폴더 미지정)");
			return;
		}
		const files = await this.kakaoFilesIn(s.kakaoDelFolders, s.kakaoDelDeep, s.kakaoDelOff);
		if (files.length === 0) {
			say("키메라가 치울 카톡이 없습니다. (키메라가 만든 카톡 파일 없음)");
			return;
		}
		if (await confirmDelete(this.app, files.length)) await this.deleteKakao(files);
	}

	// ── 업데이트 ───────────────────────────────────────

	/**
	 * 옛 버전이 남긴 것을 지금 형식으로 옮김. 여러 번 눌러도 됨(옮길 게 없으면 아무것도 안 바꿈).
	 * 지금 하는 일: 1.0.0까지의 주석 표시 → 속성, 2.1까지의 카톡 노트 → 메시지 단위 블록(2.2.0),
	 * 2.1까지의 카톡 폴더 → 채팅방(2.2.0).
	 * 다음에 형식이 또 바뀌면 여기에 줄을 더함.
	 */
	async runUpdate() {
		let moved = 0;
		let split = 0;
		let seen = 0;
		await this.applyRenames();
		// 메시지 나누기는 말풍선 보기와 같은 이름 판단을 씀
		await this.chatIndex.load();
		const known = this.chatIndex.known;
		const names = new Set(this.settings.chatNames);
		const guesses: RoomGuess[] = [];
		for (const file of this.app.vault.getMarkdownFiles()) {
			if (++seen % 50 === 0) await sleep(0); // 파일이 많아도 화면이 안 멈추게
			const cur = await this.app.vault.cachedRead(file);
			const old = hasOldMarks(cur);
			const kakao = isKakaoFile(cur);
			if (!old && !kakao) continue;
			let didMove = false;
			let didSplit = false;
			await this.app.vault.process(file, (data) => {
				const m = migrate(data);
				didMove = m !== data;
				const b = isKakaoFile(m) ? toBlocks(m, titleDate(file.basename), known, names) : m;
				didSplit = b !== m;
				const g = guessRoom(file.path, readProps(b));
				if (g) guesses.push(g);
				return b;
			});
			if (didMove) moved++;
			if (didSplit) split++;
		}
		const rooms = await this.roomsFromOldNotes(guesses);
		const parts = [
			moved ? `옛 표시를 속성으로 옮긴 파일 ${moved}개` : "",
			split ? `메시지 단위로 나눈 카톡 ${split}개` : "",
			rooms ? `채팅방으로 기억한 폴더 ${rooms}개` : "",
		].filter((x) => x);
		if (!parts.length) say("키메라에게 빠질 털이 없습니다. (옮길 옛 표시 없음)");
		else if (rooms) say(`키메라가 털갈이를 마쳤습니다. (${parts.join(", ")})\n채팅방의 방 이름은 다음에 카톡을 가져올 때 그 채팅방을 한 번 고르면 기억합니다.`, 12000);
		else say(`키메라가 털갈이를 마쳤습니다. (${parts.join(", ")})`);
	}

	// ── 3. 카톡 ────────────────────────────────────────

	pickKakaoFile() {
		new KakaoImportModal(this.app, this).open();
	}

	private kakaoNameOk(): boolean {
		const bad = Chimaera.badNameChars(this.settings.kakaoFolderName);
		if (bad.length) warn(nameWarning(bad));
		return bad.length === 0;
	}

	/** 채팅방 폴더 경로 검사 (칸마다) */
	private folderOk(folder: string): boolean {
		const bad = [...new Set(folder.split("/").flatMap((seg) => Chimaera.badNameChars(seg)))];
		if (bad.length) warn(nameWarning(bad));
		return bad.length === 0;
	}

	/**
	 * 고르거나 끌어다 놓은 파일 처리 (조금씩 잘라 읽음).
	 * plan: 가져오기 창에서 고른 채팅방. 없으면 카톡 탭 설정 그대로 (채팅방 기억 안 함)
	 */
	async importKakaoFile(file: File, plan?: ImportPlan) {
		if (plan ? !this.folderOk(plan.folder) : !this.kakaoNameOk()) return;
		try {
			// 앞부분만 핥아보고 카톡이 아니면 바로 뱉기
			const fmt = detectFormat(await file.slice(0, 65536).text());
			if (!fmt) {
				warn(UNKNOWN_FORMAT);
				return;
			}
			if (file.size > BIG_FILE && !(await confirmBig(this.app, file))) return;
			if (plan) await this.rememberRoom(plan);
			await this.importKakaoLines(fmt, () => fileLines(file), file.name, plan);
		} catch (e) {
			console.error("[키메라] 카톡 가져오기 실패", e);
			warn("키메라가 카톡 파일을 탈취당했습니다. (카톡 가져오기 실패)");
		}
	}

	/** 글자 통째로 받는 쪽 (작은 파일·테스트용) */
	async importKakao(raw: string) {
		if (!this.kakaoNameOk()) return;
		const text = raw.replace(/^﻿/, "");
		const fmt = detectFormat(text.slice(0, 65536));
		if (!fmt) {
			warn(UNKNOWN_FORMAT);
			return;
		}
		await this.importKakaoLines(fmt, () => textLines(text), "");
	}

	private async importKakaoLines(fmt: KakaoFormat, open: () => AsyncIterable<string>, label: string, plan?: ImportPlan) {
		const s = this.settings;
		// 채팅방을 골랐으면 그 채팅방 설정, 아니면 카톡 탭 설정
		const c = plan?.conf ?? this.defaultRoomConf();
		const base = plan ? plan.folder : this.kakaoBase();
		const nameMap = new Map<string, string>();
		for (const l of lines(c.nameMap)) {
			const i = l.indexOf("=");
			if (i > 0) nameMap.set(l.slice(0, i).trim(), l.slice(i + 1).trim());
		}
		const opt: FormatOptions = { showNames: c.showNames, nameMap, speakers: new Set(lines(c.speakers)) };
		let from = s.kakaoFrom ? s.kakaoFrom.replace(/-/g, ".") : "";
		const to = s.kakaoTo ? s.kakaoTo.replace(/-/g, ".") : "";
		// 마지막으로 저장한 날부터 (그날 포함: 그날 나중에 오간 말도 더하려고)
		const fromLast = plan?.fromLast && plan.fromLast > from ? plan.fromLast : null;
		if (fromLast) from = fromLast;
		const unit = c.unit;

		const folderFor = (y: number, m?: number) => {
			if (!c.dateFolders) return base;
			const parts = [base, `${y}`];
			if (m !== undefined) parts.push(monthKey(y, m));
			return parts.filter((x) => x).join("/");
		};
		const at = async (folder: string, name: string) => {
			await this.ensureFolder(folder);
			return normalizePath(folder ? `${folder}/${name}.md` : `${name}.md`);
		};

		// 진행 알림 + 그만 버튼 (끝날 때까지 떠 있음)
		let cancelled = false;
		let days = 0;
		const frag = document.createDocumentFragment();
		const text = frag.createSpan({ text: `키메라가 언어를 배우고 있습니다.${label ? ` (${label})` : ""}` });
		const countEl = frag.createDiv({ cls: "chimaera-progress", text: "삼킬 준비 중" });
		const stopBtn = frag.createEl("button", { text: "그만", cls: "chimaera-stop" });
		stopBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			cancelled = true;
			stopBtn.disabled = true;
			countEl.setText("이번 날까지만 삼키고 멈춥니다");
		});
		void text;
		const progress = new Notice(frag, 0);
		let lastPaint = 0;
		const paint = () => {
			const now = Date.now();
			if (cancelled || now - lastPaint < 200) return;
			lastPaint = now;
			countEl.setText(`${days}일째 삼키는 중`);
		};

		let added = 0;
		let extended = 0;
		let skipped = 0;
		let inRange = 0;
		const saved = new Set<string>(); // 노트에 적힌 이름 (이름 바꾸기 적용 뒤) → 설정의 이름 목록에 자동으로 넣음

		const writeDay = async (b: DayBlock) => {
			const path = await at(folderFor(b.year, b.month), b.key);
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFile && s.kakaoConflict === "skip") {
				const r = mergeDayFile(await this.app.vault.read(existing), b, opt);
				if (r.text !== null) await this.app.vault.modify(existing, r.text);
				if (r.extended) extended++;
				else skipped++;
				return;
			}
			const content = buildDayFile(b, opt);
			if (content === null) return;
			await this.writeFile(path, content);
			added++;
		};

		const writeGroup = async (key: string, gb: DayBlock[]) => {
			const u = unit as "month" | "year";
			const path = await at(u === "month" ? folderFor(gb[0].year) : base, key);
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFile && s.kakaoConflict === "skip") {
				const r = mergePeriodFile(await this.app.vault.read(existing), gb, opt, u);
				added += r.added;
				extended += r.extended;
				skipped += r.skipped;
				if (r.text !== null) await this.app.vault.modify(existing, r.text);
				return;
			}
			const content = buildPeriodFile(gb, opt, u);
			if (content === null) return;
			await this.writeFile(path, content);
			added += gb.length;
		};

		// 하루치가 끝날 때마다 저장 (월별·년별은 그 달·그 해가 끝날 때)
		let group: { key: string; blocks: DayBlock[] } | null = null;
		const flushDay = async (b: DayBlock) => {
			days++;
			if (unit === "day") await writeDay(b);
			else {
				const key = unit === "month" ? monthKey(b.year, b.month) : `${b.year}`;
				if (group && group.key !== key) {
					await writeGroup(group.key, group.blocks);
					group = null;
				}
				if (!group) group = { key, blocks: [] };
				group.blocks.push(b);
			}
			paint();
			if (days % 10 === 0) await sleep(0); // 화면 숨 쉴 틈
		};

		try {
			// PC 양식은 알림 거르기에 쓸 "실제로 말한 사람"을 먼저 한 바퀴 돌아 모음
			const speakers = new Set<string>();
			if (fmt === "pc-ko" || fmt === "pc-en") {
				for await (const l of open()) {
					if (cancelled) break;
					const sp = pcSpeaker(fmt, l);
					if (sp) speakers.add(sp);
				}
			}

			const reader = new KakaoReader(fmt, speakers);
			let day: DayBlock | null = null;
			const take = async (m: KakaoMessage) => {
				const key = dayKey(m.year, m.month, m.day);
				if ((from && key < from) || (to && key > to)) return;
				inRange++;
				if (opt.showNames && (opt.speakers.size === 0 || opt.speakers.has(m.sender))) saved.add(nameMap.get(m.sender) ?? m.sender);
				if (day && day.key !== key) {
					await flushDay(day);
					day = null;
				}
				if (!day) day = { key, year: m.year, month: m.month, day: m.day, msgs: [] };
				day.msgs.push(m);
			};

			for await (const l of open()) {
				if (cancelled) break;
				const m = reader.feed(l);
				if (m) await take(m);
			}
			const last = reader.end();
			if (last && !cancelled) await take(last);
			// 그만 눌렀어도 거기까지 읽은 날은 저장 (개수 표시가 남아 다음에 이어서 들어감)
			if (day) await flushDay(day);
			if (group) await writeGroup((group as { key: string }).key, (group as { blocks: DayBlock[] }).blocks);
		} finally {
			progress.hide();
		}

		// 이 대화의 이름을 이름 목록에 (말풍선·검색이 내용 줄을 이름으로 오해하지 않게)
		const newNames = [...saved].filter((n) => !s.chatNames.includes(n));
		if (newNames.length) {
			const wasEmpty = s.chatNames.length === 0;
			s.chatNames = [...s.chatNames, ...newNames];
			await this.saveSettings();
			this.settingTab?.refresh();
			await this.chatIndex.load();
			this.rerenderPreviews();
			if (wasEmpty && this.chatIndex.candidates.some(([n]) => !s.chatNames.includes(n)))
				say("키메라가 이 대화의 이름을 외웠습니다. 예전 카톡 노트의 이름은 설정 > 말풍선 보기 > 이름에서 골라 주십시오.", 12000);
		}

		if (inRange === 0 && !cancelled) {
			warn(fromLast ? `키메라가 새로 삼킬 말을 찾지 못했습니다. (마지막으로 저장한 날 ${fromLast} 뒤로 새 대화 없음)` : "키메라가 고른 기간에서 삼킬 말을 찾지 못했습니다. (기간 설정 확인)");
			return;
		}
		const parts = [`새로 ${added}일치`];
		if (fromLast) parts.unshift(`${fromLast}부터`);
		if (extended) parts.push(`이어 붙인 날 ${extended}일`);
		if (skipped) parts.push(`이미 있어 건너뛴 날 ${skipped}일`);
		if (cancelled) say(`키메라가 삼키다 말았습니다. (${parts.join(", ")}, 같은 파일을 다시 넣으면 이어서 삼킵니다)`, 9000);
		else say(`키메라가 언어를... 삼켰습니다! (${parts.join(", ")})`);
	}

}

// ── 버튼 창 ────────────────────────────────────────────

class ChimaeraModal extends Modal {
	constructor(app: App, private plugin: Chimaera) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		const pl = this.plugin;
		const s = pl.settings;
		contentEl.empty();
		this.modalEl.addClass("chimaera-modal");
		this.titleEl.setText("키메라");

		const run = (fn: () => void) => () => {
			fn(); // 파일 선택 창 같은 건 클릭 직후에 열어야 해서 먼저 실행
			this.close();
		};

		if (s.linkEnabled) {
			new Setting(contentEl)
				.setName("백링크")
				.setDesc(`링크를 달 글 폴더 ${pl.effectiveFolders(s.linkTargetFolders, s.linkTargetDeep, s.linkTargetOff).size}개`)
				.addButton((b) => b.setButtonText("걸기").setCta().onClick(run(() => pl.runLinks())));
		}
		new Setting(contentEl)
			.setName("인덱스")
			.setDesc(`대상 폴더 ${pl.indexTargets().length}개`)
			.addButton((b) => b.setButtonText("만들기").setCta().onClick(run(() => pl.runIndex())));
		if (s.kakaoEnabled) {
			new Setting(contentEl)
				.setName("카톡")
				.setDesc("카톡에서 내보낸 txt 파일을 채팅방 폴더에 저장합니다.")
				.addButton((b) => b.setButtonText("가져오기").setCta().onClick(run(() => pl.pickKakaoFile())));
		}
		new Setting(contentEl)
			.setName("검색")
			.setDesc("오른쪽 사이드바에 검색 창을 엽니다.")
			.addButton((b) => b.setButtonText("열기").setCta().onClick(run(() => pl.openSearch())));
		new Setting(contentEl)
			.setName("사용법")
			.setDesc("기능마다 쓰는 법이 든 노트를 볼트 맨 위에 만들고 엽니다.")
			.addButton((b) => b.setButtonText("만들기").onClick(run(() => void pl.makeGuide())));
		new Setting(contentEl).addButton((b) =>
			b.setButtonText("설정 열기").onClick(() => {
				this.close();
				pl.openSettings();
			})
		);
	}

	onClose() {
		this.contentEl.empty();
	}
}

// ── 책갈피에 넣기 창 (2.3.0) ──────────────────────────

const NEW_CATEGORY = "\u0000new";
// 옵시디언 앱이 자판 이벤트(keyboardWillShow/Hide)를 보내는 기기인지. 한 번 받으면 그 뒤로는 이벤트만 믿음 (3.0.0)
let keyboardEventsSeen = false;

class BookmarkModal extends Modal {
	constructor(app: App, private plugin: Chimaera, private id: string, private sourcePath: string, private text: string) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		const pl = this.plugin;
		const s = pl.settings;
		contentEl.empty();
		this.modalEl.addClass("chimaera-bookmark-modal");
		this.containerEl.addClass("chimaera-bookmark-container");
		this.titleEl.setText("책갈피에 넣기");
		this.fitKeyboard();

		const fallback = defaultBookmarkName(this.text);
		let name = "";
		new Setting(contentEl)
			.setName("이름")
			.setDesc("비워 두면 메시지 첫 줄 앞부분이 들어갑니다.")
			.addText((t) => {
				t.setPlaceholder(fallback || "책갈피 이름").onChange((v) => (name = v));
				t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); void submit(); } });
				window.setTimeout(() => t.inputEl.focus(), 0);
			});

		const cats = pl.bookmarkCategories();
		let picked = cats.includes(s.bookmarkLastCategory) ? s.bookmarkLastCategory : cats[0] ?? NEW_CATEGORY;
		let fresh = "";
		let newRow: Setting | null = null;
		let newInput: HTMLInputElement | null = null;
		new Setting(contentEl)
			.setName("분류")
			.setDesc(`책갈피 폴더(${s.bookmarkFolder || "볼트 맨 바깥"}) 안의 노트입니다. 같은 분류끼리 메시지 시간순으로 모입니다.`)
			.addDropdown((d) => {
				for (const c of cats) d.addOption(c, c);
				d.addOption(NEW_CATEGORY, "새 분류 만들기…");
				d.setValue(picked).onChange((v) => {
					picked = v;
					newRow?.settingEl.toggle(v === NEW_CATEGORY);
					if (v === NEW_CATEGORY) newInput?.focus();
				});
			});
		newRow = new Setting(contentEl)
			.setName("새 분류 이름")
			.addText((t) => {
				newInput = t.inputEl;
				t.setPlaceholder("예: 웃긴 말").onChange((v) => (fresh = v));
				t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); void submit(); } });
			});
		newRow.settingEl.toggle(picked === NEW_CATEGORY);

		let busy = false;
		const submit = async () => {
			if (busy) return;
			busy = true;
			const cat = picked === NEW_CATEGORY ? fresh : picked;
			const r = await pl.addBookmark(this.id, this.sourcePath, name, cat, this.text).catch((e) => {
				console.error(e);
				warn("키메라가 책갈피를 떨어뜨렸습니다. (책갈피 넣기 실패)");
				return "fail" as const;
			});
			busy = false;
			if (r !== "bad") this.close();
		};
		new Setting(contentEl)
			.addButton((b) => b.setButtonText("그만두기").onClick(() => this.close()))
			.addButton((b) => b.setButtonText("넣기").setCta().onClick(() => void submit()));
	}

	private unfit: (() => void) | null = null;

	/**
	 * 폰 자판에 칸이 가려지지 않게: 자판이 올라와 있으면 창을 위로 옮기고 높이를 자판 뺀 화면에 맞춤(styles.css),
	 * 커서가 간 칸을 보이는 곳으로 스크롤. 자판이 다 올라온 뒤에도 한 번 더.
	 *
	 * 자판이 올라왔는지는 셋 중 하나라도 맞으면 (2.4.1):
	 * - 옵시디언 모바일 앱이 보내는 keyboardWillShow/keyboardWillHide (keyboardHeight 포함).
	 *   앱은 자판이 올라와도 visualViewport를 안 줄이는 경우가 있어서 2.3.2의 높이 비교만으로는 못 알아챔
	 * - 폰에서 이 창의 글자 칸에 커서가 있음. 위 이벤트를 아직 한 번도 못 받았을 때만 (이벤트가 안 오는 기기용).
	 *   자판을 내려도 커서는 칸에 남으므로, 이벤트를 받는 기기에서 이걸 보면 창이 안 내려옴 (2.4.1 버그, 3.0.0에서 고침)
	 * - 보이는 화면 높이가 그 방향(가로·세로)에서 본 가장 큰 높이보다 120px 넘게 줄었음 (모바일 브라우저처럼 줄여 주는 경우)
	 * 블루투스 자판이거나 자판을 내리면 옵시디언 기본 자리.
	 */
	private fitKeyboard() {
		const vv = window.visualViewport;
		const tallest: Record<string, number> = {};
		let kbOpen = false;
		let kbHeight = 0;
		const reveal = () => {
			const a = document.activeElement;
			if (a instanceof HTMLElement && this.modalEl.contains(a)) a.scrollIntoView({ block: "nearest" });
		};
		const typing = () => {
			const a = document.activeElement;
			return document.body.hasClass("is-phone") && a instanceof HTMLInputElement && a.type === "text" && this.modalEl.contains(a);
		};
		const fit = () => {
			let seen = window.innerHeight;
			let shrink = 0;
			if (vv) {
				// 방향은 기기 화면 크기로 (자판 때문에 줄어드는 창 높이로 보면 세로를 가로로 착각할 수 있음)
				const side = window.screen.width > window.screen.height ? "wide" : "tall";
				tallest[side] = Math.max(tallest[side] ?? 0, vv.height, window.innerHeight);
				shrink = tallest[side] - vv.height;
				seen = vv.height;
				this.modalEl.style.setProperty("--chimaera-vv-top", `${vv.offsetTop}px`);
			}
			// 자판 높이를 알고 보이는 높이가 그만큼 안 줄었으면 직접 뺌
			const room = kbHeight && shrink < kbHeight / 2 ? seen - kbHeight : seen;
			this.modalEl.style.setProperty("--chimaera-vv-h", `${Math.max(160, room)}px`);
			this.containerEl.toggleClass("is-keyboard", kbOpen || (!keyboardEventsSeen && typing()) || shrink > 120);
			reveal();
		};
		const onShow = (e: Event) => {
			keyboardEventsSeen = true;
			kbOpen = true;
			kbHeight = Number((e as Event & { keyboardHeight?: number }).keyboardHeight) || 0;
			fit();
			window.setTimeout(reveal, 350);
		};
		const onHide = () => {
			keyboardEventsSeen = true;
			kbOpen = false;
			kbHeight = 0;
			fit();
		};
		const onFocus = () => {
			fit();
			window.setTimeout(reveal, 350);
		};
		const onBlur = () => window.setTimeout(fit, 0); // 커서가 옮겨 간 뒤에 판단
		vv?.addEventListener("resize", fit);
		vv?.addEventListener("scroll", fit);
		window.addEventListener("keyboardWillShow", onShow);
		window.addEventListener("keyboardWillHide", onHide);
		this.modalEl.addEventListener("focusin", onFocus);
		this.modalEl.addEventListener("focusout", onBlur);
		fit();
		this.unfit = () => {
			vv?.removeEventListener("resize", fit);
			vv?.removeEventListener("scroll", fit);
			window.removeEventListener("keyboardWillShow", onShow);
			window.removeEventListener("keyboardWillHide", onHide);
			this.modalEl.removeEventListener("focusin", onFocus);
			this.modalEl.removeEventListener("focusout", onBlur);
		};
	}

	onClose() {
		this.unfit?.();
		this.unfit = null;
		this.contentEl.empty();
	}
}

// ── 파일 목록 창 (링크 없는 글) ───────────────────────

class FileListModal extends Modal {
	constructor(app: App, private plugin: Chimaera, private heading: string, private files: TFile[]) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		this.titleEl.setText(this.heading);
		const list = contentEl.createDiv({ cls: "chimaera-tree chimaera-file-list" });
		for (const f of this.files) {
			const row = list.createDiv({ cls: "chimaera-row" });
			const link = row.createEl("a", { text: f.basename, href: "#", cls: "chimaera-file-link" });
			link.addEventListener("click", (e) => {
				e.preventDefault();
				this.close();
				this.plugin.closeSettings();
				void this.app.workspace.getLeaf(false).openFile(f);
			});
			const dir = f.parent && f.parent.path !== "/" ? f.parent.path : "";
			if (dir) row.createSpan({ cls: "chimaera-badge", text: dir });
		}
	}

	onClose() {
		this.contentEl.empty();
	}
}

// ── 카톡 가져오기 창 ──────────────────────────────────

const UNIT_LABEL: Record<KakaoUnit, string> = { day: "일별", month: "월별", year: "년별" };

class KakaoImportModal extends Modal {
	private picked: File | undefined;
	private roomName: string | null = null; // 파일 첫 줄에서 읽은 방 이름
	private rooms: Room[] = [];
	private choice = "new"; // 고른 채팅방 노트 경로, 또는 "new"
	private newFolder = "";
	private fromLast = true;
	private roomEl!: HTMLElement;
	private go: ButtonComponent | undefined;

	constructor(app: App, private plugin: Chimaera) {
		super(app);
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		this.titleEl.setText("카톡 가져오기");
		const s = this.plugin.settings;
		if (s.kakaoFrom || s.kakaoTo)
			contentEl.createEl("p", { text: `기간: ${s.kakaoFrom || "처음"} ~ ${s.kakaoTo || "끝"}`, cls: "setting-item-description" });
		// 사용 안내: 저장 중에 옵시디언을 끄면 그날 것이 덜 저장될 수 있음
		contentEl.createEl("p", {
			text: "식사 중인 키메라를 방해하지 마십시오. (저장이 끝날 때까지 옵시디언을 켜 두십시오)",
			cls: "chimaera-warning",
		});

		// 파일을 넣는다고 바로 저장하지 않음. 고른 파일 이름과 채팅방을 보여 주고, 아래 버튼을 눌러야 시작
		const take = async (file: File | undefined) => {
			if (!file) return;
			this.picked = file;
			drop.setText(file.name);
			await this.inspect(file);
			this.renderRoom();
			this.go?.setDisabled(false);
		};

		const drop = contentEl.createDiv({ cls: "chimaera-drop", text: "카톡에서 내보낸 txt 파일을 여기로 끌어다 놓으십시오." });
		const stop = (e: DragEvent) => {
			e.preventDefault();
			e.stopPropagation();
		};
		drop.addEventListener("dragenter", (e) => { stop(e); drop.addClass("is-over"); });
		drop.addEventListener("dragover", (e) => { stop(e); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; });
		drop.addEventListener("dragleave", (e) => { stop(e); drop.removeClass("is-over"); });
		drop.addEventListener("drop", (e) => {
			stop(e);
			drop.removeClass("is-over");
			void take(e.dataTransfer?.files?.[0]);
		});

		contentEl.createEl("p", { text: "또는 아래에서 직접 골라 주십시오.", cls: "setting-item-description" });
		const input = contentEl.createEl("input", { type: "file", cls: "chimaera-file" });
		input.addEventListener("change", () => void take(input.files?.[0]));

		this.roomEl = contentEl.createDiv({ cls: "chimaera-room-pick" });

		new Setting(contentEl).addButton((b) => {
			this.go = b;
			b.setButtonText("가져오기").setCta().setDisabled(true).onClick(() => {
				if (!this.picked) return;
				const plan = this.plan();
				this.close();
				void this.plugin.importKakaoFile(this.picked, plan);
			});
		});
	}

	/** 파일 첫 줄에서 방 이름을 읽고, 기억한 채팅방 중 그 이름이 있는 방을 고름 */
	private async inspect(file: File) {
		const pl = this.plugin;
		this.roomName = roomNameOf(await file.slice(0, 4096).text());
		this.rooms = await pl.rooms();
		const name = this.roomName;
		const match = name ? this.rooms.find((r) => r.conf.names.includes(name)) : undefined;
		this.choice = match ? match.file.path : "new";
		this.newFolder = pl.newRoomFolder(name, this.rooms);
		this.fromLast = true;
	}

	private room(): Room | undefined {
		return this.rooms.find((r) => r.file.path === this.choice);
	}

	private folder(): string {
		const r = this.room();
		return r ? r.folder : normalizePath(this.newFolder).replace(/^\/$/, "");
	}

	private renderRoom() {
		const el = this.roomEl;
		el.empty();
		if (!this.picked) return;
		const name = this.roomName;
		el.createEl("p", {
			cls: "setting-item-description",
			text: name ? `이 파일의 방 이름: ${name}` : "이 파일에서 방 이름을 읽지 못했습니다. 저장할 채팅방을 직접 골라 주십시오.",
		});

		new Setting(el)
			.setName("저장할 채팅방")
			.setDesc(this.rooms.length ? "키메라가 기억하는 채팅방입니다. 같은 방이라도 내보낸 사람에 따라 방 이름이 다를 수 있으니, 처음 보는 이름이면 직접 골라 주십시오." : "아직 기억하는 채팅방이 없습니다. 새 채팅방으로 저장하면 다음부터 이 방 이름을 알아봅니다.")
			.addDropdown((d) => {
				for (const r of this.rooms) d.addOption(r.file.path, `${r.folder || "볼트 맨 바깥"}${r.conf.names.length ? ` (${r.conf.names.join(", ")})` : ""}`);
				d.addOption("new", "새 채팅방");
				d.setValue(this.choice).onChange((v) => {
					this.choice = v;
					this.renderRoom();
				});
			});

		const lastEl = createDiv();
		const room = this.room();
		if (room) {
			const lines = [`저장 위치: ${room.folder || "볼트 맨 바깥"} · ${UNIT_LABEL[room.conf.unit]}`];
			if (name && !room.conf.names.includes(name)) lines.push(`'${name}'도 이 채팅방 이름으로 기억합니다.`);
			for (const t of lines) el.createEl("p", { cls: "setting-item-description", text: t });
		} else {
			new Setting(el)
				.setName("폴더")
				.setDesc("이 폴더에 저장하고 새 채팅방으로 기억합니다. 없으면 만듭니다. 저장 설정은 카톡 탭의 '새 채팅방 기본값'을 따르고, 나중에 설정 > 카톡 > 채팅방에서 바꿀 수 있습니다.")
				.addText((t) => t.setPlaceholder("비우면 볼트 맨 바깥").setValue(this.newFolder).onChange((v) => {
					this.newFolder = v.trim();
					this.renderLast(lastEl);
				}));
		}
		el.appendChild(lastEl);
		this.renderLast(lastEl);
	}

	/** 마지막으로 저장한 날부터 저장 (그 폴더에 저장된 날이 있을 때만) */
	private renderLast(el: HTMLElement) {
		el.empty();
		const last = this.plugin.lastSavedDay(this.folder());
		if (!last) return;
		new Setting(el)
			.setName("마지막으로 저장한 날부터 저장")
			.setDesc(`마지막으로 저장한 날: ${last}. 그날부터 저장해서 그날 나중에 오간 말도 더합니다. 끄면 처음부터 봅니다(이미 저장된 날은 '이미 저장된 날짜' 설정대로).`)
			.addToggle((t) => t.setValue(this.fromLast).onChange((v) => (this.fromLast = v)));
	}

	private plan(): ImportPlan {
		const pl = this.plugin;
		const folder = this.folder();
		// 새 채팅방 폴더로 이미 기억한 채팅방 폴더를 적었으면 그 채팅방으로 (설정을 덮어쓰지 않게)
		const room = this.room() ?? this.rooms.find((r) => r.folder === folder);
		const conf = room ? room.conf : pl.defaultRoomConf();
		const last = pl.lastSavedDay(folder);
		const name = this.roomName;
		return {
			folder,
			conf,
			room: room?.file ?? null,
			addName: name && !conf.names.includes(name) ? name : null,
			fromLast: this.fromLast && last ? last : null,
		};
	}

	onClose() {
		this.contentEl.empty();
	}
}

// ── 폴더 트리 ──────────────────────────────────────────

interface TreeOptions {
	selected: string[]; // 앞 체크: 이 폴더 자신
	deep: string[]; // 하위까지: 안쪽 폴더 전부 (지금 있는 것 + 나중에 생길 것)
	off: string[]; // 뺀 폴더: 위쪽 하위까지에 딸려 온 것 중 하나만 끈 것
	onChange: (selected: string[], deep: string[], off: string[]) => Promise<void>;
	single?: string; // 하나만 고르는 모드: 맨 위 "볼트 맨 바깥" 줄에 쓸 이름
}

/** 접었다 펴는 폴더 트리 + 검색. 펼친 상태는 설정 화면이 다시 그려져도 유지 */
class FolderTree {
	private query = "";
	private listEl!: HTMLElement;

	constructor(private app: App, parent: HTMLElement, private expanded: Set<string>, private opt: TreeOptions) {
		const wrap = parent.createDiv({ cls: "chimaera-tree" });
		const search = wrap.createEl("input", { type: "search", cls: "chimaera-search", attr: { placeholder: "폴더 이름 찾기" } });
		search.addEventListener("input", () => {
			this.query = search.value.trim();
			this.render();
		});
		this.listEl = wrap.createDiv({ cls: "chimaera-tree-list" });
		this.render();
	}

	private subfolders(f: TFolder): TFolder[] {
		return f.children
			.filter((c): c is TFolder => c instanceof TFolder && !c.name.startsWith("."))
			.sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
	}

	/** 안쪽 폴더 전부 (몇 단계든) */
	private innerFolders(f: TFolder): TFolder[] {
		return this.subfolders(f).flatMap((c) => [c, ...this.innerFolders(c)]);
	}

	private async save() {
		await this.opt.onChange(this.opt.selected, this.opt.deep, this.opt.off);
		this.render();
	}

	private async apply(n: Picked) {
		this.opt.selected = n.selected;
		this.opt.deep = n.deep;
		this.opt.off = n.off;
		await this.save();
	}

	private render() {
		this.listEl.empty();
		if (this.query) {
			const q = this.query.toLowerCase();
			const hits = this.app.vault
				.getAllLoadedFiles()
				.filter((f): f is TFolder => f instanceof TFolder && f.path !== "/" && !f.path.split("/").some((p) => p.startsWith(".")))
				.filter((f) => f.name.toLowerCase().includes(q))
				.sort((a, b) => a.path.localeCompare(b.path, "ko", { numeric: true }));
			if (hits.length === 0) this.listEl.createDiv({ cls: "chimaera-empty", text: "찾는 폴더가 없습니다." });
			for (const f of hits) this.row(f, 0, true);
			return;
		}
		const top = this.subfolders(this.app.vault.getRoot());
		if (this.opt.single !== undefined) this.rootRow();
		if (top.length === 0 && this.opt.single === undefined) this.listEl.createDiv({ cls: "chimaera-empty", text: "볼트에 폴더가 없습니다." });
		for (const f of top) this.branch(f, 0);
	}

	/** 하나만 고르는 모드의 맨 위 줄 */
	private rootRow() {
		const row = this.listEl.createDiv({ cls: "chimaera-row" });
		row.style.paddingLeft = "4px";
		row.createSpan({ cls: "chimaera-arrow" });
		const label = row.createEl("label", { cls: "chimaera-label" });
		const rb = label.createEl("input", { type: "radio" });
		rb.checked = this.opt.selected.length === 0 || this.opt.selected[0] === "";
		rb.onchange = async () => {
			this.opt.selected = [];
			await this.save();
		};
		label.createSpan({ text: this.opt.single });
	}

	private branch(f: TFolder, depth: number) {
		this.row(f, depth, false);
		if (this.expanded.has(f.path)) for (const c of this.subfolders(f)) this.branch(c, depth + 1);
	}

	private row(f: TFolder, depth: number, flat: boolean) {
		const o = this.opt;
		const kids = this.subfolders(f);
		const row = this.listEl.createDiv({ cls: "chimaera-row" });
		row.style.paddingLeft = `${depth * 18 + 4}px`;

		const arrow = row.createSpan({ cls: "chimaera-arrow" });
		if (kids.length && !flat) {
			const open = this.expanded.has(f.path);
			arrow.setText(open ? "▾" : "▸");
			arrow.addClass("is-clickable");
			arrow.onclick = () => {
				if (open) this.expanded.delete(f.path);
				else this.expanded.add(f.path);
				this.render();
			};
		}

		const label = row.createEl("label", { cls: "chimaera-label" });
		if (o.single !== undefined) {
			const rb = label.createEl("input", { type: "radio" });
			rb.checked = o.selected[0] === f.path;
			rb.onchange = async () => {
				o.selected = [f.path];
				await this.save();
			};
			label.createSpan({ text: flat ? f.path : f.name });
			return;
		}

		// 체크 규칙은 folders.ts: 켜면 안쪽까지 같이 켜지고, 끄면 안쪽까지 같이 꺼짐.
		// 위쪽 하위까지에 딸려 켜진 폴더도 하나만 끌 수 있음(뺀 폴더로 적힘)
		const cur: Picked = { selected: o.selected, deep: o.deep, off: o.off };
		const isIn = (p: string) => folderIn(p, o.selected, o.deep, o.off);
		const from = o.off.includes(f.path) ? undefined : inheritedFrom(f.path, o.deep, o.off);

		const cb = label.createEl("input", { type: "checkbox" });
		cb.checked = isIn(f.path);
		cb.onchange = () => this.apply(cb.checked ? checkFolder(f.path, kids.length > 0, cur) : uncheckFolder(f.path, cur));
		label.createSpan({ text: flat ? f.path : f.name });
		if (from !== undefined) label.setAttr("title", `'${from}'의 하위까지에 포함되어 있습니다.`);

		// 접혀 있을 때 안쪽 상태 보여 주기
		if (kids.length && !flat && !this.expanded.has(f.path)) {
			const inner = this.innerFolders(f);
			const on = inner.filter((c) => isIn(c.path)).length;
			const all = on === inner.length;
			if (all && o.deep.includes(f.path)) row.createSpan({ cls: "chimaera-badge", text: "안쪽 전부" });
			else if (on && !(all && from !== undefined)) row.createSpan({ cls: "chimaera-badge", text: `안쪽 ${on}개` });
		}

		if (kids.length) {
			const deepLabel = row.createEl("label", { cls: "chimaera-deep" });
			const dcb = deepLabel.createEl("input", { type: "checkbox" });
			const own = o.deep.includes(f.path);
			dcb.checked = own || from !== undefined;
			dcb.disabled = !own && from !== undefined; // 위쪽에서 딸려 온 것은 위쪽에서 끔
			dcb.onchange = () => this.apply(setDeep(f.path, dcb.checked, cur));
			deepLabel.createSpan({ text: "하위까지" });
		}
	}
}

// ── 설정 화면 ──────────────────────────────────────────

class ChimaeraSettingTab extends PluginSettingTab {
	private expandedLink = new Set<string>();
	private expandedIndex = new Set<string>();
	private expandedTarget = new Set<string>();
	private expandedKakao = new Set<string>();
	private expandedCheck = new Set<string>();
	private expandedKakaoDel = new Set<string>();
	private expandedBubble = new Set<string>();
	private expandedBookmark = new Set<string>();
	private noteQuery = "";
	private nameQuery = "";
	private openTrees = new Set<string>(); // 펼쳐 둔 폴더 트리

	constructor(app: App, private plugin: Chimaera) {
		super(app, plugin);
	}

	/** 열려 있을 때만 다시 그리기 (스크롤 위치 유지) */
	refresh() {
		if (!this.containerEl?.isShown()) return;
		window.clearTimeout(this.refreshTimer);
		this.refreshTimer = window.setTimeout(() => {
			const top = this.containerEl.scrollTop;
			this.display();
			this.containerEl.scrollTop = top;
		}, 150);
	}
	private refreshTimer = 0;

	/** 제목으로는 안 찾을 노트 목록 (검색 + 체크) */
	private noteChecklist(parent: HTMLElement) {
		const s = this.plugin.settings;
		const paint = this.fold(
			parent,
			"notes",
			() => (s.linkTitleExcludes.length ? `노트 ${s.linkTitleExcludes.length}개 체크함` : "체크한 노트 없음"),
			(body) => this.noteChecklistBody(body, () => paint())
		);
	}

	private noteChecklistBody(parent: HTMLElement, onChange: () => void) {
		const pl = this.plugin;
		const s = pl.settings;
		const wrap = parent.createDiv({ cls: "chimaera-tree" });
		const files = pl.characterFiles();
		if (files.length === 0) {
			wrap.createDiv({ cls: "chimaera-empty", text: "링크할 노트 폴더를 먼저 골라 주십시오." });
			return;
		}
		const search = wrap.createEl("input", { type: "search", cls: "chimaera-search", attr: { placeholder: "노트 이름 찾기" } });
		search.value = this.noteQuery;
		const list = wrap.createDiv({ cls: "chimaera-tree-list" });
		const render = () => {
			list.empty();
			const q = this.noteQuery.toLowerCase();
			// 체크한 것 먼저
			const shown = files
				.filter((f) => !q || f.basename.toLowerCase().includes(q))
				.sort((a, b) => Number(s.linkTitleExcludes.includes(b.path)) - Number(s.linkTitleExcludes.includes(a.path)));
			if (shown.length === 0) list.createDiv({ cls: "chimaera-empty", text: "찾는 노트가 없습니다." });
			for (const f of shown) {
				const row = list.createDiv({ cls: "chimaera-row" });
				const label = row.createEl("label", { cls: "chimaera-label" });
				const cb = label.createEl("input", { type: "checkbox" });
				cb.checked = s.linkTitleExcludes.includes(f.path);
				cb.onchange = async () => {
					s.linkTitleExcludes = cb.checked ? [...s.linkTitleExcludes, f.path] : s.linkTitleExcludes.filter((x) => x !== f.path);
					await pl.saveSettings();
					onChange();
				};
				label.createSpan({ text: f.basename });
				const dir = f.parent && f.parent.path !== "/" ? f.parent.path : "";
				if (dir) row.createSpan({ cls: "chimaera-badge", text: dir });
			}
		};
		search.addEventListener("input", () => {
			this.noteQuery = search.value.trim();
			render();
		});
		render();
	}

	/** 말풍선·검색의 이름 목록 (검색 + 체크). 후보는 카톡 노트에 나온 "…: " */
	private nameChecklist(parent: HTMLElement) {
		const s = this.plugin.settings;
		const paint = this.fold(
			parent,
			"names",
			() => (s.chatNames.length ? `이름 ${s.chatNames.length}개 체크함` : "체크한 이름 없음 (키메라가 판단)"),
			(body) => this.nameChecklistBody(body, () => paint())
		);
	}

	private nameChecklistBody(parent: HTMLElement, onChange: () => void) {
		const pl = this.plugin;
		const s = pl.settings;
		const wrap = parent.createDiv({ cls: "chimaera-tree" });
		const search = wrap.createEl("input", { type: "search", cls: "chimaera-search", attr: { placeholder: "이름 찾기" } });
		search.value = this.nameQuery;
		const list = wrap.createDiv({ cls: "chimaera-tree-list" });
		let timer = 0;
		const changed = async () => {
			await pl.saveSettings();
			window.clearTimeout(timer);
			timer = window.setTimeout(async () => {
				await pl.chatIndex.load();
				pl.rerenderPreviews();
				this.refresh(); // '내 이름' 고르기 목록도 맞춤
			}, 700);
		};
		const render = () => {
			list.empty();
			const counts = new Map(pl.chatIndex.candidates);
			const all = [...new Set([...s.chatNames, ...counts.keys()])];
			if (all.length === 0) {
				list.createDiv({ cls: "chimaera-empty", text: "카톡 노트를 읽는 중이거나, 아직 카톡 노트가 없습니다." });
				return;
			}
			const q = this.nameQuery.toLowerCase();
			const shown = all
				.filter((n) => !q || n.toLowerCase().includes(q))
				.sort((a, b) => Number(s.chatNames.includes(b)) - Number(s.chatNames.includes(a)) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0))
				.slice(0, 300);
			if (shown.length === 0) list.createDiv({ cls: "chimaera-empty", text: "찾는 이름이 없습니다." });
			for (const n of shown) {
				const row = list.createDiv({ cls: "chimaera-row" });
				const label = row.createEl("label", { cls: "chimaera-label" });
				const cb = label.createEl("input", { type: "checkbox" });
				cb.checked = s.chatNames.includes(n);
				cb.onchange = async () => {
					s.chatNames = cb.checked ? [...s.chatNames, n] : s.chatNames.filter((x) => x !== n);
					onChange();
					await changed();
				};
				label.createSpan({ text: n });
				row.createSpan({ cls: "chimaera-badge", text: `${counts.get(n) ?? 0}줄` });
			}
		};
		search.addEventListener("input", () => {
			this.nameQuery = search.value.trim();
			render();
		});
		render();
		if (pl.chatIndex.candidates.length === 0) pl.chatIndex.load().then(() => { if (pl.chatIndex.candidates.length) render(); });
	}

	/**
	 * 접어 둔 칸: 평소엔 "▸ 요약" 한 줄, 누르면 펼침. 속은 처음 펼칠 때 그림.
	 * 펼친 상태는 설정 화면을 다시 그려도 유지. 돌려주는 함수로 요약을 다시 씀
	 */
	private fold(parent: HTMLElement, key: string, summary: () => string, build: (body: HTMLElement) => void): () => void {
		const box = parent.createDiv({ cls: "chimaera-fold" });
		const head = box.createDiv({ cls: "chimaera-fold-head" });
		const body = box.createDiv({ cls: "chimaera-fold-body" });
		const paint = () => head.setText(`${this.openTrees.has(key) ? "▾" : "▸"} ${summary()}`);
		let built = false;
		const show = () => {
			const open = this.openTrees.has(key);
			body.toggle(open);
			if (open && !built) {
				built = true;
				build(body);
			}
			paint();
		};
		head.onclick = () => {
			if (this.openTrees.has(key)) this.openTrees.delete(key);
			else this.openTrees.add(key);
			show();
		};
		show();
		return paint;
	}

	/** 접어 둔 폴더 트리: "▸ 폴더 n개 고름" */
	private tree(parent: HTMLElement, key: string, expanded: Set<string>, opt: TreeOptions) {
		const summary = () => {
			if (opt.single !== undefined) return opt.selected[0] ? opt.selected[0] : opt.single;
			const n = new Set([...opt.selected, ...opt.deep]).size;
			return n ? `폴더 ${n}개 고름` : "고른 폴더 없음";
		};
		const paint = this.fold(parent, key, summary, (body) => {
			new FolderTree(this.app, body, expanded, {
				...opt,
				onChange: async (sel, deep, off) => {
					opt.selected = sel;
					opt.deep = deep;
					opt.off = off;
					await opt.onChange(sel, deep, off);
					paint();
				},
			});
		});
	}

	display(): void {
		const { containerEl } = this;
		const pl = this.plugin;
		const s = pl.settings;
		const save = () => pl.saveSettings();
		containerEl.empty();
		containerEl.addClass("chimaera-settings");

		// ── 탭
		const tabs: [string, string][] = [
			["link", "백링크"],
			["index", "인덱스"],
			["kakao", "카톡"],
			["bubble", "말풍선·책갈피·검색"],
			["delete", "삭제·업데이트"],
		];
		if (!tabs.some(([id]) => id === s.settingsTab)) s.settingsTab = "link";
		const bar = containerEl.createDiv({ cls: "chimaera-tabs" });
		for (const [id, label] of tabs) {
			const b = bar.createEl("button", { cls: "chimaera-tab", text: label });
			if (id === s.settingsTab) {
				b.addClass("is-active");
				// 탭 줄이 넘쳐 옆으로 밀리는 화면에서도 고른 탭이 보이게
				window.requestAnimationFrame(() => {
					if (b.offsetLeft + b.offsetWidth > bar.clientWidth) bar.scrollLeft = b.offsetLeft + b.offsetWidth - bar.clientWidth;
				});
			}
			b.onclick = async () => {
				if (s.settingsTab === id) return;
				s.settingsTab = id;
				await save();
				this.display();
				containerEl.scrollTop = 0;
			};
		}
		const el = containerEl.createDiv({ cls: "chimaera-tab-body" });

		if (s.settingsTab === "link") this.linkTab(el, save);
		else if (s.settingsTab === "index") this.indexTab(el, save);
		else if (s.settingsTab === "kakao") this.kakaoTab(el, save);
		else if (s.settingsTab === "bubble") this.bubbleTab(el, save);
		else this.deleteTab(el, save);
	}

	private linkTab(el: HTMLElement, save: () => Promise<void>) {
		const pl = this.plugin;
		const s = pl.settings;
		new Setting(el)
			.setName("백링크")
			.setHeading()
			.addButton((b) => b.setButtonText("백링크 걸기").setCta().onClick(() => pl.runLinks()));
		new Setting(el)
			.setName("사용")
			.setDesc("끄면 리본 실행 창에서 백링크 줄이 빠집니다.")
			.addToggle((t) => t.setValue(s.linkEnabled).onChange(async (v) => { s.linkEnabled = v; await save(); }));

		new Setting(el)
			.setName("링크할 노트 폴더")
			.setDesc("이 폴더 안 노트의 제목과 별명을 글에서 찾아 링크를 겁니다. '하위까지'를 켜면 안쪽 폴더의 노트도 모두 포함합니다.");
		this.tree(el, "linkSource", this.expandedLink, {
			selected: s.linkSourceFolders,
			deep: s.linkSourceDeep,
			off: s.linkSourceOff,
			onChange: async (sel, deep, off) => { s.linkSourceFolders = sel; s.linkSourceDeep = deep; s.linkSourceOff = off; await save(); this.refreshSoon(); },
		});

		new Setting(el)
			.setName("링크를 달 글 폴더")
			.setDesc("링크를 달아 줄 글들이 있는 폴더입니다. '하위까지'를 켜면 안쪽 폴더의 글도 모두 포함합니다.");
		this.tree(el, "linkTarget", this.expandedTarget, {
			selected: s.linkTargetFolders,
			deep: s.linkTargetDeep,
			off: s.linkTargetOff,
			onChange: async (sel, deep, off) => { s.linkTargetFolders = sel; s.linkTargetDeep = deep; s.linkTargetOff = off; await save(); },
		});

		new Setting(el)
			.setName("별명 속성 이름")
			.setDesc("노트에서 별명을 읽을 속성입니다. 보통은 aliases 그대로 두시면 됩니다.")
			.addText((t) => t.setValue(s.linkAliasProperty).onChange(async (v) => { s.linkAliasProperty = v; await save(); }));

		new Setting(el)
			.setName("제목으로 찾지 않을 노트")
			.setDesc("제목이 흔해서 아무 데나 걸리는 노트를 체크하면, 그 노트는 별명으로만 찾습니다.");
		this.noteChecklist(el);

		new Setting(el)
			.setName("링크 방식")
			.setDesc("맨 아래 줄: 글 맨 아래에 링크를 한 줄로 모읍니다. 제자리: 글 안에서 처음 나온 이름에 바로 링크를 겁니다.")
			.addDropdown((d) => d
				.addOption("bottom", "맨 아래 줄")
				.addOption("inline", "제자리")
				.setValue(s.linkMode)
				.onChange(async (v) => { s.linkMode = v as LinkMode; await save(); }));

		new Setting(el)
			.setName("링크 없는 글 찾기")
			.setHeading()
			.addButton((b) => b.setButtonText("찾기").setCta().onClick(() => pl.showUnlinked()));
		el.createEl("p", {
			cls: "setting-item-description",
			text: "고른 폴더에서 위키링크가 하나도 없는 글을 찾아 목록으로 보여 줍니다. 목록에서 이름을 누르면 그 글이 열립니다.",
		});
		this.tree(el, "linkCheck", this.expandedCheck, {
			selected: s.linkCheckFolders,
			deep: s.linkCheckDeep,
			off: s.linkCheckOff,
			onChange: async (sel, deep, off) => { s.linkCheckFolders = sel; s.linkCheckDeep = deep; s.linkCheckOff = off; await save(); },
		});
	}

	private indexTab(el: HTMLElement, save: () => Promise<void>) {
		const pl = this.plugin;
		const s = pl.settings;
		new Setting(el)
			.setName("인덱스")
			.setHeading()
			.addButton((b) => b.setButtonText("인덱스 만들기").setCta().onClick(() => pl.runIndex()));
		new Setting(el)
			.setName("인덱스를 만들 폴더")
			.setDesc("체크한 폴더에 폴더이름.md 인덱스를 만듭니다. '하위까지'를 켜면 안쪽 폴더 전부에도 만들고, 나중에 생기는 폴더도 포함합니다. 파일 목록에서 폴더를 우클릭해도 만들 수 있습니다.");
		this.tree(el, "index", this.expandedIndex, {
			selected: s.indexFolders,
			deep: s.indexDeep,
			off: s.indexOff,
			onChange: async (sel, deep, off) => { s.indexFolders = sel; s.indexDeep = deep; s.indexOff = off; await save(); },
		});
	}

	private kakaoTab(el: HTMLElement, save: () => Promise<void>) {
		const pl = this.plugin;
		const s = pl.settings;
		new Setting(el)
			.setName("카톡")
			.setHeading()
			.addButton((b) => b.setButtonText("카톡 가져오기").setCta().onClick(() => {
				// 설정창이 남아 있으면 저장이 시작됐는지 안 보임
				pl.closeSettings();
				pl.pickKakaoFile();
			}));
		new Setting(el)
			.setName("사용")
			.setDesc("끄면 리본 실행 창에서 카톡 줄이 빠집니다.")
			.addToggle((t) => t.setValue(s.kakaoEnabled).onChange(async (v) => { s.kakaoEnabled = v; await save(); }));

		// ── 채팅방 (2.2.0)
		new Setting(el)
			.setName("채팅방")
			.setDesc("키메라가 기억하는 카톡 채팅방입니다. 채팅방마다 그 폴더 안에 '키메라 채팅방' 노트를 두고 방 이름과 저장 설정을 적어 둡니다. 볼트 안 노트라서 다른 기기에도 동기화됩니다. 파일 탐색기에서는 아래 설정으로 가릴 수 있고, 검색이나 빠른 전환기에는 보일 수 있습니다. 그 노트를 지우면 채팅방을 잊습니다(카톡 노트는 그대로).")
			.setHeading();
		new Setting(el)
			.setName("파일 탐색기에서 채팅방 노트 숨기기")
			.setDesc("켜면 '키메라 채팅방' 노트를 파일 탐색기에서 가립니다. 이 기기에만 적용되고, 다른 기기나 같이 쓰는 사람의 화면은 그대로입니다.")
			.addToggle((t) => t.setValue(pl.roomNotesHidden).onChange((v) => pl.setRoomNotesHidden(v)));
		const roomsEl = el.createDiv({ cls: "chimaera-rooms" });
		void pl.rooms().then((rooms) => this.roomList(roomsEl, rooms));

		new Setting(el)
			.setName("새 채팅방 기본값")
			.setDesc("처음 보는 채팅방을 가져올 때 이 설정으로 채팅방을 만듭니다. 이미 기억하는 채팅방은 위 '채팅방'에서 따로 고칩니다.")
			.setHeading();

		const preview = () => {
			const base = pl.kakaoBase();
			const ex = s.kakaoUnit === "day" ? (s.kakaoDateFolders ? "2024/2024.01/2024.01.05.md" : "2024.01.05.md")
				: s.kakaoUnit === "month" ? (s.kakaoDateFolders ? "2024/2024.01.md" : "2024.01.md") : "2024.md";
			return `저장 예시: ${base ? base + "/" : ""}${ex}`;
		};
		let previewEl: HTMLElement | null = null;
		const updatePreview = () => {
			if (!previewEl) return;
			const bad = Chimaera.badNameChars(s.kakaoFolderName);
			previewEl.toggleClass("chimaera-error", bad.length > 0);
			previewEl.setText(bad.length ? nameWarning(bad) : preview());
		};

		new Setting(el)
			.setName("카톡 폴더를 만들 곳")
			.setDesc("새 채팅방 폴더를 넣을 곳입니다. 이미 있는 폴더 중에서 하나를 고릅니다.");
		this.tree(el, "kakaoOut", this.expandedKakao, {
			selected: s.kakaoOutputFolder ? [s.kakaoOutputFolder] : [],
			deep: [],
			off: [],
			single: "볼트 맨 바깥 (아무 폴더 안도 아님)",
			onChange: async (sel) => { s.kakaoOutputFolder = sel[0] ?? ""; await save(); updatePreview(); },
		});

		new Setting(el)
			.setName("카톡 폴더 이름")
			.setDesc("위에서 고른 곳 안에 이 이름으로 폴더를 새로 만들어 저장합니다. 이미 있으면 그 폴더에 이어서 저장합니다. 비우면 고른 곳에 바로 저장합니다. 이 폴더가 이미 다른 채팅방이면 가져오기 창이 방 이름으로 된 폴더를 대신 제안합니다(가져오기 창에서 바꿀 수 있음).")
			.addText((t) => t.setPlaceholder("예: 케르베로스 카톡").setValue(s.kakaoFolderName).onChange(async (v) => { s.kakaoFolderName = v; await save(); updatePreview(); }));
		previewEl = el.createEl("p", { cls: "setting-item-description chimaera-preview" });
		updatePreview();

		new Setting(el)
			.setName("저장 단위")
			.addDropdown((d) => d
				.addOption("day", "일별")
				.addOption("month", "월별")
				.addOption("year", "년별")
				.setValue(s.kakaoUnit)
				.onChange(async (v) => { s.kakaoUnit = v as KakaoUnit; await save(); updatePreview(); }));
		new Setting(el)
			.setName("년·월 폴더로 나누기")
			.setDesc("일별이면 년 폴더 안에 월 폴더를, 월별이면 년 폴더를 만들어 넣습니다. 끄면 한 폴더에 모두 저장합니다. 년별은 폴더 없이 저장합니다.")
			.addToggle((t) => t.setValue(s.kakaoDateFolders).onChange(async (v) => { s.kakaoDateFolders = v; await save(); updatePreview(); }));

		new Setting(el)
			.setName("이름 표시")
			.setDesc("끄면 '이름: ' 없이 말한 내용만 남깁니다. 끄고 저장한 날은 말풍선으로 보이지 않습니다.")
			.addToggle((t) => t.setValue(s.kakaoShowNames).onChange(async (v) => { s.kakaoShowNames = v; await save(); }));
		new Setting(el)
			.setName("이름 바꾸기")
			.setDesc("한 줄에 하나씩 원래이름=바꿀이름 으로 적습니다. (예: 케르베로스=멍멍이)")
			.addTextArea((t) => t.setValue(s.kakaoNameMap).onChange(async (v) => { s.kakaoNameMap = v; await save(); }));
		new Setting(el)
			.setName("저장할 사람")
			.setDesc("이 사람의 말만 저장하려면 카톡에 찍힌 이름 그대로 한 줄에 하나씩 적습니다. 비우면 모두 저장합니다.")
			.addTextArea((t) => t.setValue(s.kakaoSpeakers).onChange(async (v) => { s.kakaoSpeakers = v; await save(); }));
		new Setting(el)
			.setName("가져올 때마다")
			.setDesc("모든 채팅방에 같이 쓰는 설정입니다.")
			.setHeading();
		const dateSetting = (name: string, desc: string, get: () => string, set: (v: string) => void) => {
			new Setting(el).setName(name).setDesc(desc).addText((t) => {
				t.inputEl.type = "date";
				t.setValue(get()).onChange(async (v) => { set(v); await save(); });
			}).addExtraButton((b) => b.setIcon("x").setTooltip("비우기").onClick(async () => { set(""); await save(); this.refreshSoon(); }));
		};
		dateSetting("시작 날짜", "이 날짜부터의 대화만 저장합니다. 비우면 처음부터 저장합니다.", () => s.kakaoFrom, (v) => (s.kakaoFrom = v));
		dateSetting("끝 날짜", "이 날짜까지의 대화만 저장합니다. 비우면 끝까지 저장합니다.", () => s.kakaoTo, (v) => (s.kakaoTo = v));

		new Setting(el)
			.setName("이미 저장된 날짜")
			.setDesc("건너뛰기: 이미 저장된 날은 그대로 두고, 그 뒤에 새로 생긴 대화만 이어 붙입니다. 덮어쓰기: 새 내용으로 바꿉니다. 덮어쓰면 그 파일에 걸어 둔 링크도 사라집니다.")
			.addDropdown((d) => d
				.addOption("skip", "건너뛰기")
				.addOption("overwrite", "덮어쓰기")
				.setValue(s.kakaoConflict)
				.onChange(async (v) => { s.kakaoConflict = v as Conflict; await save(); }));
	}

	private expandedRooms = new Set<string>();

	/** 기억하는 채팅방 목록. 펼치면 그 채팅방 저장 설정 (고치면 채팅방 노트에 바로 저장) */
	private roomList(el: HTMLElement, rooms: Room[]) {
		const pl = this.plugin;
		el.empty();
		if (!rooms.length) {
			el.createEl("p", { cls: "setting-item-description", text: "아직 기억하는 채팅방이 없습니다. 카톡을 가져올 때 새 채팅방으로 저장하면 여기에 나옵니다." });
			return;
		}
		for (const r of rooms) {
			const conf = r.conf;
			let timer = 0;
			const save = () => {
				window.clearTimeout(timer);
				timer = window.setTimeout(() => void pl.saveRoom(r.file, conf), 400);
			};
			const open = this.expandedRooms.has(r.file.path);
			const last = pl.lastSavedDay(r.folder);
			new Setting(el)
				.setName(r.folder || "볼트 맨 바깥")
				.setDesc(`방 이름: ${conf.names.join(", ") || "없음"} · ${UNIT_LABEL[conf.unit]} · 마지막으로 저장한 날: ${last ?? "없음"}`)
				.addExtraButton((b) => b.setIcon(open ? "chevron-up" : "chevron-down").setTooltip(open ? "접기" : "설정 펼치기").onClick(() => {
					if (open) this.expandedRooms.delete(r.file.path);
					else this.expandedRooms.add(r.file.path);
					this.roomList(el, rooms);
				}));
			if (!open) continue;
			const box = el.createDiv({ cls: "chimaera-room-box" });
			new Setting(box)
				.setName("방 이름")
				.setDesc("카톡 파일 첫 줄 '○○ 님과 카카오톡 대화'의 ○○입니다. 한 줄에 하나씩. 여기 적힌 이름의 파일을 가져오면 이 채팅방을 자동으로 고릅니다.")
				.addTextArea((t) => t.setValue(conf.names.join("\n")).onChange((v) => { conf.names = lines(v); save(); }));
			new Setting(box)
				.setName("저장 단위")
				.addDropdown((d) => d
					.addOption("day", "일별")
					.addOption("month", "월별")
					.addOption("year", "년별")
					.setValue(conf.unit)
					.onChange((v) => { conf.unit = v as KakaoUnit; save(); }));
			new Setting(box)
				.setName("년·월 폴더로 나누기")
				.addToggle((t) => t.setValue(conf.dateFolders).onChange((v) => { conf.dateFolders = v; save(); }));
			new Setting(box)
				.setName("이름 표시")
				.addToggle((t) => t.setValue(conf.showNames).onChange((v) => { conf.showNames = v; save(); }));
			new Setting(box)
				.setName("이름 바꾸기")
				.setDesc("한 줄에 하나씩 원래이름=바꿀이름")
				.addTextArea((t) => t.setValue(conf.nameMap).onChange((v) => { conf.nameMap = v; save(); }));
			new Setting(box)
				.setName("저장할 사람")
				.setDesc("한 줄에 하나씩. 비우면 모두 저장합니다.")
				.addTextArea((t) => t.setValue(conf.speakers).onChange((v) => { conf.speakers = v; save(); }));
			new Setting(box)
				.setName("이 채팅방 잊기")
				.setDesc("이 폴더의 '키메라 채팅방' 노트만 휴지통으로 보냅니다. 저장된 카톡 노트는 그대로입니다.")
				.addButton((b) => b.setButtonText("잊기").setWarning().onClick(async () => {
					window.clearTimeout(timer);
					await pl.forgetRoom(r.file);
					rooms.splice(rooms.indexOf(r), 1);
					this.roomList(el, rooms);
				}));
		}
	}

	private bubbleTab(el: HTMLElement, save: () => Promise<void>) {
		const pl = this.plugin;
		const s = pl.settings;
		const redraw = async () => { await save(); pl.rerenderPreviews(); };
		new Setting(el).setName("말풍선 보기").setHeading();
		new Setting(el)
			.setName("사용")
			.setDesc("읽기 모드에서 키메라가 저장한 카톡 노트를 채팅창처럼 보여 줍니다. 파일 내용은 바꾸지 않습니다. 쓰기 모드와 키메라가 쓰지 않은 글은 그대로입니다.")
			.addToggle((t) => t.setValue(s.bubbleEnabled).onChange(async (v) => { s.bubbleEnabled = v; await redraw(); }));
		new Setting(el)
			.setName("말풍선을 보여 줄 폴더")
			.setDesc("체크한 폴더의 카톡 노트만 말풍선으로 보여 줍니다. 아무 폴더도 고르지 않으면 키메라 카톡 노트 전부에 보여 줍니다.");
		this.tree(el, "bubble", this.expandedBubble, {
			selected: s.bubbleFolders,
			deep: s.bubbleDeep,
			off: s.bubbleOff,
			onChange: async (sel, deep, off) => { s.bubbleFolders = sel; s.bubbleDeep = deep; s.bubbleOff = off; await redraw(); },
		});
		new Setting(el)
			.setName("이름")
			.setDesc("체크한 말만 말풍선·검색에서 화자로 봅니다. 카톡을 가져오면 그 대화의 이름이 자동으로 체크됩니다. 아무것도 체크하지 않으면 키메라가 알아서 판단합니다. 목록은 카톡 노트에서 줄 맨 앞에 '…: '로 나온 말입니다(많이 나온 순).");
		this.nameChecklist(el);
		new Setting(el)
			.setName("내 이름")
			.setDesc("이 이름의 말은 오른쪽에, 나머지는 왼쪽에 놓습니다.")
			.addDropdown((d) => {
				const names = pl.chatIndex.speakers;
				d.addOption("", "(고르지 않음)");
				for (const n of names) d.addOption(n, n);
				if (s.bubbleMyName && !names.includes(s.bubbleMyName)) d.addOption(s.bubbleMyName, s.bubbleMyName);
				d.setValue(s.bubbleMyName).onChange(async (v) => { s.bubbleMyName = v; await redraw(); });
				if (names.length === 0) pl.chatIndex.load().then(() => { if (pl.chatIndex.speakers.length) this.refresh(); });
			});
		const colorSetting = (name: string, cssVar: string, get: () => string, set: (v: string) => void) => {
			const st = new Setting(el).setName(name).setDesc(get() ? "직접 고른 색" : "테마 기본색");
			st.addColorPicker((c) => c.setValue(get() || themeHex(cssVar)).onChange(async (v) => { set(v); st.setDesc("직접 고른 색"); await redraw(); }));
			st.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("테마 기본색으로").onClick(async () => { set(""); await redraw(); this.refreshSoon(); }));
		};
		colorSetting("내 말풍선 색", "--interactive-accent", () => s.bubbleMineColor, (v) => (s.bubbleMineColor = v));
		colorSetting("상대 말풍선 색", "--background-secondary-alt", () => s.bubbleOtherColor, (v) => (s.bubbleOtherColor = v));
		const sizeDesc = () => `본문 글자 크기에 대한 비율입니다. 말풍선과 그 사이 글줄에만 적용되고, 이름·날짜 칩과 쓰기 모드는 그대로입니다. 지금: ${s.bubbleFontScale}%`;
		const sizeSetting = new Setting(el).setName("말풍선 글자 크기").setDesc(sizeDesc());
		sizeSetting.addSlider((sl) =>
			sl.setLimits(70, 130, 5).setValue(s.bubbleFontScale).setDynamicTooltip().onChange(async (v) => {
				s.bubbleFontScale = v;
				sizeSetting.setDesc(sizeDesc());
				await redraw();
			})
		);
		sizeSetting.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip("100%로").onClick(async () => { s.bubbleFontScale = 100; await redraw(); this.refreshSoon(); }));
		new Setting(el)
			.setName("카톡 노트는 읽기 모드로 열기")
			.setDesc("말풍선을 보여 줄 카톡 노트를 열면 바로 읽기 모드로 엽니다. 고치려면 Ctrl+E로 쓰기 모드로 바꾸면 됩니다.")
			.addToggle((t) => t.setValue(s.bubbleOpenReading).onChange(async (v) => { s.bubbleOpenReading = v; await save(); }));

		new Setting(el).setName("책갈피").setHeading();
		el.createEl("p", {
			cls: "setting-item-description",
			text: "말풍선을 우클릭(모바일은 길게 누르기)하고 '책갈피에 넣기'를 고르면, 책갈피 폴더 안 분류 노트에 그 메시지 링크가 한 줄 들어갑니다. 같은 분류끼리 메시지 시간순으로 모이고, 노트에서 줄을 옮기면 순서를 직접 바꿀 수 있습니다.",
		});
		new Setting(el)
			.setName("책갈피 폴더")
			.setDesc(`분류 노트를 넣을 폴더입니다. 아직 없는 폴더면 처음 넣을 때 만듭니다. 지금: ${s.bookmarkFolder || "볼트 맨 바깥"}`);
		this.tree(el, "bookmark", this.expandedBookmark, {
			selected: s.bookmarkFolder ? [s.bookmarkFolder] : [],
			deep: [],
			off: [],
			single: "볼트 맨 바깥 (아무 폴더 안도 아님)",
			onChange: async (sel) => { s.bookmarkFolder = sel[0] ?? ""; await save(); this.refreshSoon(); },
		});
		new Setting(el)
			.setName("시간순으로 정렬")
			.setDesc("직접 바꾼 순서를 버리고 분류 노트마다 책갈피를 메시지 시간순으로 되돌립니다. 노트 하나만 하려면 그 노트의 ⋯ 메뉴나 파일 탐색기 우클릭에서 '책갈피 시간순으로 정렬'.")
			.addButton((b) => b.setButtonText("모두 정렬").onClick(() => void pl.sortAllBookmarks()));

		new Setting(el)
			.setName("검색")
			.setHeading()
			.addButton((b) => b.setButtonText("검색 창 열기").setCta().onClick(() => { pl.closeSettings(); pl.openSearch(); }));
		el.createEl("p", {
			cls: "setting-item-description",
			text: "오른쪽 사이드바에 검색 창을 엽니다. 띄어 쓴 낱말이 모두 들어간 말풍선(키메라가 쓰지 않은 글은 줄)을 찾고, 낱말마다 띄어쓰기는 무시합니다. 폴더·화자·기간으로 좁힐 수 있고, 최근 것부터 보여 줍니다.",
		});
	}

	private deleteTab(el: HTMLElement, save: () => Promise<void>) {
		const pl = this.plugin;
		const s = pl.settings;
		new Setting(el).setName("삭제").setHeading();
		new Setting(el)
			.setName("백링크 지우기")
			.setDesc("'링크를 달 글 폴더'에서 키메라가 건 링크만 지웁니다. 손으로 건 링크는 그대로 둡니다.")
			.addButton((b) => b.setButtonText("지우기").setWarning().onClick(() => pl.removeLinks()));
		new Setting(el)
			.setName("인덱스 지우기")
			.setDesc("'인덱스를 만들 폴더'에서 키메라가 만든 인덱스만 휴지통으로 보냅니다.")
			.addButton((b) => b.setButtonText("지우기").setWarning().onClick(() => pl.removeIndex()));
		new Setting(el)
			.setName("키메라가 만든 카톡 지우기")
			.setDesc("고른 폴더에서 키메라가 저장한 카톡 파일을 모두 휴지통으로 보냅니다. 위키링크를 걸어 둔 파일도 지워집니다. 손으로 만든 글은 건드리지 않습니다.")
			.addButton((b) => b.setButtonText("지우기").setWarning().onClick(() => pl.pickDeleteKakao()));
		this.tree(el, "kakaoDel", this.expandedKakaoDel, {
			selected: s.kakaoDelFolders,
			deep: s.kakaoDelDeep,
			off: s.kakaoDelOff,
			onChange: async (sel, deep, off) => { s.kakaoDelFolders = sel; s.kakaoDelDeep = deep; s.kakaoDelOff = off; await save(); },
		});

		new Setting(el)
			.setName("업데이트")
			.setDesc("키메라 털갈이 시기(업데이트 이후)에 눌러 주십시오.")
			.addButton((b) => b.setButtonText("업데이트").onClick(() => pl.runUpdate()));

		// 삭제·업데이트 탭의 업데이트 아래에만 (3.0.1)
		new Setting(el)
			.setName("사용법")
			.setDesc("기능마다 쓰는 법이 든 노트를 볼트 맨 위에 만들고 엽니다. 실행 창과 명령 팔레트에서도 만들 수 있습니다.")
			.addButton((b) => b.setButtonText("사용법 노트 만들기").onClick(() => void pl.makeGuide()));
	}

	/** 체크 바꾼 직후 다른 칸(제외 노트 목록 등)도 맞춰 다시 그리기 */
	private refreshSoon() {
		const top = this.containerEl.scrollTop;
		this.display();
		this.containerEl.scrollTop = top;
	}
}

/** 테마 색 변수 → #rrggbb (색 고르기 칸 처음 값) */
function themeHex(cssVar: string): string {
	const el = document.body.createDiv();
	el.style.color = `var(${cssVar})`;
	const rgb = getComputedStyle(el).color;
	el.remove();
	const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb);
	if (!m) return "#888888";
	return "#" + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, "0")).join("");
}
