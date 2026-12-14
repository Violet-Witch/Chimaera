// 키메라 검색 창 (오른쪽 사이드바). 카톡 메시지 검색처럼: 찾을 말 + 폴더·화자·기간·다른 글 → 최근 것부터
import { ItemView, WorkspaceLeaf } from "obsidian";
import type { ViewStateResult } from "obsidian";
import { inputDate } from "./chat";
import { Hit, tokenRegex, tokens } from "./search";
import type Chimaera from "./main";

export const SEARCH_VIEW = "chimaera-search";

interface SearchState {
	query: string;
	speaker: string; // "" = 전부, 그 밖 = 그 사람만
	others: boolean; // 키메라가 쓰지 않은 글도 찾기
	from: string; // YYYY-MM-DD (달력 입력값)
	to: string;
	open: boolean; // 조건 칸 펼침
	scroll: number;
	shown: number;
}

const PAGE = 200;

export class ChimaeraSearchView extends ItemView {
	private st: SearchState = { query: "", speaker: "", others: false, from: "", to: "", open: false, scroll: 0, shown: PAGE };
	private hits: Hit[] = [];
	private needle = "";
	private inputEl!: HTMLInputElement;
	private historyEl!: HTMLElement;
	private condEl!: HTMLDetailsElement;
	private summaryEl!: HTMLElement;
	private speakerEl!: HTMLSelectElement;
	private othersEl!: HTMLInputElement;
	private fromEl!: HTMLInputElement;
	private toEl!: HTMLInputElement;
	private dayEl!: HTMLInputElement;
	private rooms = new Map<string, string>(); // 날짜로 검색 결과에 붙일 채팅방 이름 (노트 경로 → 이름)
	private countEl!: HTMLElement;
	private listEl!: HTMLElement;
	private expanded = new Set<string>();
	private timer = 0;
	private saveTimer = 0;
	private runId = 0;
	private ready = false;

	constructor(leaf: WorkspaceLeaf, private plugin: Chimaera) {
		super(leaf);
	}

	getViewType() {
		return SEARCH_VIEW;
	}
	getDisplayText() {
		return "키메라 검색";
	}
	getIcon() {
		return "search";
	}

	getState(): Record<string, unknown> {
		return { ...super.getState(), ...this.st };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const s = (state ?? {}) as Partial<SearchState>;
		const next: SearchState = { ...this.st };
		if (typeof s.query === "string") next.query = s.query;
		if (typeof s.speaker === "string") next.speaker = s.speaker;
		if (typeof s.others === "boolean") next.others = s.others;
		// 2.0.0의 '없음 (화자 없는 줄까지 전부)' → 전체 + 다른 글도
		if (next.speaker === "\u0000none") {
			next.speaker = "";
			next.others = true;
		}
		if (typeof s.from === "string") next.from = s.from;
		if (typeof s.to === "string") next.to = s.to;
		if (typeof s.open === "boolean") next.open = s.open;
		if (typeof s.scroll === "number") next.scroll = s.scroll;
		if (typeof s.shown === "number") next.shown = s.shown;
		this.st = next;
		if (this.ready) {
			this.syncInputs();
			await this.run(true);
		}
		await super.setState(state, result);
	}

	focusInput() {
		window.setTimeout(() => this.inputEl?.focus(), 50);
	}

	async onOpen() {
		const root = this.contentEl;
		root.empty();
		root.addClass("chimaera-search-view");

		const top = root.createDiv({ cls: "chimaera-sv-top" });
		this.inputEl = top.createEl("input", { type: "search", cls: "chimaera-sv-input", attr: { placeholder: "찾을 말" } });
		this.inputEl.addEventListener("input", () => {
			this.st.query = this.inputEl.value;
			window.clearTimeout(this.timer);
			this.timer = window.setTimeout(() => this.run(false), 400);
		});
		this.inputEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				window.clearTimeout(this.timer);
				this.run(false);
				this.plugin.addSearchHistory(this.st.query);
			}
		});
		// 입력 칸을 떠나면(다른 곳을 누르거나 모바일 키보드를 닫으면) 그 검색어를 기록
		this.inputEl.addEventListener("blur", () => this.plugin.addSearchHistory(this.st.query));

		// 최근 검색어 (3.1.0): 조건 줄 바로 위. 누르면 그 말로 다시 찾고, ×로 하나씩 지움
		this.historyEl = top.createDiv({ cls: "chimaera-sv-history" });

		this.condEl = top.createEl("details", { cls: "chimaera-sv-cond" });
		this.summaryEl = this.condEl.createEl("summary");
		this.condEl.addEventListener("toggle", () => {
			this.st.open = this.condEl.open;
			this.app.workspace.requestSaveLayout();
		});

		const body = this.condEl.createDiv({ cls: "chimaera-sv-cond-body" });
		body.createDiv({ cls: "chimaera-sv-label", text: "폴더 (안 고르면 볼트 전체)" });
		const s = this.plugin.settings;
		this.plugin.folderTree(body, this.expanded, {
			selected: s.searchFolders,
			deep: s.searchDeep,
			off: s.searchOff,
			onChange: async (sel, deep, off) => {
				s.searchFolders = sel;
				s.searchDeep = deep;
				s.searchOff = off;
				await this.plugin.saveSettings();
				this.run(false);
			},
		});

		body.createDiv({ cls: "chimaera-sv-label", text: "화자" });
		this.speakerEl = body.createEl("select", { cls: "dropdown chimaera-sv-speaker" });
		this.speakerEl.addEventListener("change", () => {
			this.st.speaker = this.speakerEl.value;
			this.run(false);
		});

		const othersLabel = body.createEl("label", { cls: "chimaera-sv-others" });
		this.othersEl = othersLabel.createEl("input", { type: "checkbox" });
		othersLabel.createSpan({ text: "키메라가 쓰지 않은 글도 찾기" });
		this.othersEl.addEventListener("change", () => {
			this.st.others = this.othersEl.checked;
			this.run(false);
		});

		body.createDiv({ cls: "chimaera-sv-label", text: "기간" });
		const dates = body.createDiv({ cls: "chimaera-sv-dates" });
		this.fromEl = dates.createEl("input", { type: "date" });
		dates.createSpan({ text: "~" });
		this.toEl = dates.createEl("input", { type: "date" });
		const clear = dates.createEl("button", { text: "비우기", cls: "chimaera-sv-clear" });
		this.fromEl.addEventListener("change", () => {
			this.st.from = this.fromEl.value;
			this.run(false);
		});
		this.toEl.addEventListener("change", () => {
			this.st.to = this.toEl.value;
			this.run(false);
		});
		clear.addEventListener("click", () => {
			this.st.from = "";
			this.st.to = "";
			this.syncInputs();
			this.run(false);
		});
		body.createDiv({ cls: "chimaera-sv-hint", text: "찾을 말 없이 기간만 고르면 그 기간 메시지를 전부 보여 줍니다." });

		// 날짜로 검색 (3.1.0): 날짜를 고르면 그날 첫 메시지로. 채팅방이 여럿이면 목록에서 고름
		body.createDiv({ cls: "chimaera-sv-label", text: "날짜로 검색" });
		const day = body.createDiv({ cls: "chimaera-sv-dates" });
		this.dayEl = day.createEl("input", { type: "date" });
		const goBtn = day.createEl("button", { text: "검색", cls: "chimaera-sv-clear" });
		const go = () => { if (this.dayEl.value) void this.goToDay(this.dayEl.value); };
		this.dayEl.addEventListener("change", go);
		goBtn.addEventListener("click", go);

		this.countEl = root.createDiv({ cls: "chimaera-sv-count" });
		this.listEl = root.createDiv({ cls: "chimaera-sv-list" });
		// 스크롤 위치 기억 (사이드바 탭을 옮겼다 와도, 옵시디언을 다시 켜도)
		root.addEventListener("scroll", () => {
			if (!this.ready) return;
			this.st.scroll = root.scrollTop;
			window.clearTimeout(this.saveTimer);
			this.saveTimer = window.setTimeout(() => this.app.workspace.requestSaveLayout(), 500);
		});

		this.fillSpeakers();
		this.syncInputs();
		this.showHistory();
		await this.plugin.chatIndex.load();
		this.fillSpeakers();
		this.ready = true;
		await this.run(true);
	}

	/** 최근 검색어 칩을 다시 그림 (기록이 바뀌거나 설정을 바꿨을 때) */
	showHistory() {
		const box = this.historyEl;
		if (!box) return;
		box.empty();
		const list = this.plugin.searchHistory();
		box.toggleClass("is-empty", list.length === 0);
		for (const q of list) {
			const chip = box.createDiv({ cls: "chimaera-sv-chip", attr: { title: q } });
			chip.createSpan({ cls: "chimaera-sv-chip-text", text: q });
			const x = chip.createSpan({ cls: "chimaera-sv-chip-x", text: "×", attr: { "aria-label": "이 검색어 지우기" } });
			x.addEventListener("mousedown", (e) => e.preventDefault()); // 입력 칸 blur로 지금 말이 기록되지 않게
			x.addEventListener("click", (e) => {
				e.stopPropagation();
				this.plugin.removeSearchHistory(q);
			});
			chip.addEventListener("mousedown", (e) => e.preventDefault());
			chip.addEventListener("click", () => {
				window.clearTimeout(this.timer);
				this.st.query = q;
				this.inputEl.value = q;
				this.run(false);
				this.plugin.addSearchHistory(q);
			});
		}
	}

	/** 날짜로 검색: 그날 대화가 있는 노트가 하나면 바로 데려가고, 여럿이면 채팅방마다 한 줄씩 보여 줌 */
	async goToDay(value: string) {
		const date = inputDate(value);
		if (!date) return;
		const { date: found, hits } = await this.plugin.chatIndex.dayStarts(date, (f) => this.plugin.inSearchScope(f));
		this.runId++; // 진행 중인 검색 결과가 덮어쓰지 않게
		if (!hits.length) {
			this.hits = [];
			this.listEl.empty();
			this.countEl.setText("채팅 대화가 있는 날이 없습니다.");
			return;
		}
		this.rooms = await this.plugin.roomLabels(hits.map((h) => h.path));
		const moved = found !== date ? `${date}에는 대화가 없어 가장 가까운 날(${found})로 ` : "";
		if (hits.length === 1) {
			this.countEl.setText(moved ? `${moved}데려갔습니다.` : "");
			await this.plugin.jumpTo(hits[0], "");
			return;
		}
		this.hits = hits;
		this.needle = "";
		this.st.shown = PAGE;
		this.listEl.empty();
		this.countEl.setText(`${moved}${found} 대화가 있는 채팅방 ${hits.length}곳`);
		for (const h of hits) this.item(h, this.rooms.get(h.path));
		this.contentEl.scrollTop = 0;
	}

	/** 노트가 바뀌었을 때 화자 목록 다시 (검색은 사용자가 다시 할 때만) */
	private fillSpeakers() {
		const sel = this.speakerEl;
		sel.empty();
		sel.createEl("option", { value: "", text: "전체" });
		const names = this.plugin.chatIndex.speakers;
		for (const n of names) sel.createEl("option", { value: n, text: n });
		if (this.st.speaker && !names.includes(this.st.speaker))
			sel.createEl("option", { value: this.st.speaker, text: this.st.speaker });
		sel.value = this.st.speaker;
	}

	private syncInputs() {
		this.inputEl.value = this.st.query;
		this.condEl.open = this.st.open;
		this.speakerEl.value = this.st.speaker;
		this.othersEl.checked = this.st.others;
		this.fromEl.value = this.st.from;
		this.toEl.value = this.st.to;
		this.updateSummary();
	}

	private updateSummary() {
		const s = this.plugin.settings;
		const parts: string[] = [];
		const nf = new Set([...s.searchFolders, ...s.searchDeep]).size;
		parts.push(nf ? `폴더 ${nf}개` : "볼트 전체");
		parts.push(this.st.speaker === "" ? "화자 전체" : this.st.speaker);
		if (this.st.others) parts.push("다른 글도");
		if (this.st.from || this.st.to) parts.push(`${inputDate(this.st.from) || "처음"} ~ ${inputDate(this.st.to) || "끝"}`);
		this.summaryEl.setText("조건: " + parts.join(" · "));
	}

	/** restore: 저장해 둔 스크롤·보인 개수를 되살림 */
	private async run(restore: boolean) {
		const id = ++this.runId;
		this.updateSummary();
		this.app.workspace.requestSaveLayout();
		const q = this.st.query.trim();
		if (!q && !this.st.from && !this.st.to) {
			this.hits = [];
			this.countEl.setText("");
			this.listEl.empty();
			return;
		}
		const hits = await this.plugin.chatIndex.search({
			text: q,
			speaker: this.st.speaker,
			others: this.st.others,
			from: inputDate(this.st.from),
			to: inputDate(this.st.to),
			inScope: (f) => this.plugin.inSearchScope(f),
		});
		if (id !== this.runId) return; // 그새 새로 찾음
		this.hits = hits;
		this.needle = q;
		if (!restore) {
			this.st.shown = PAGE;
			this.st.scroll = 0;
		}
		this.render();
		this.contentEl.scrollTop = restore ? this.st.scroll : 0;
	}

	private render() {
		this.listEl.empty();
		this.countEl.setText(this.hits.length ? `${this.hits.length}개` : "찾은 말이 없습니다.");
		const shown = Math.min(this.st.shown, this.hits.length);
		for (let i = 0; i < shown; i++) this.item(this.hits[i]);
		if (shown < this.hits.length) {
			const more = this.listEl.createEl("button", { cls: "chimaera-sv-more", text: `더 보기 (${this.hits.length - shown}개 남음)` });
			more.addEventListener("click", () => {
				const top = this.contentEl.scrollTop;
				this.st.shown += PAGE;
				this.render();
				this.contentEl.scrollTop = top;
			});
		}
	}

	private item(h: Hit, room?: string) {
		const el = this.listEl.createDiv({ cls: "chimaera-sv-item" });
		const meta = el.createDiv({ cls: "chimaera-sv-meta" });
		if (room) meta.createSpan({ cls: "chimaera-sv-who", text: room });
		else meta.createSpan({ cls: "chimaera-sv-who", text: h.speaker ?? "화자 없음" });
		meta.createSpan({ cls: "chimaera-sv-date", text: h.date });
		meta.createSpan({ cls: "chimaera-sv-file", text: h.basename, attr: { title: h.path } });
		highlight(el.createDiv({ cls: "chimaera-sv-preview" }), h.text.replace(/\n+/g, " "), this.needle);
		el.addEventListener("click", () => {
			if (this.needle) this.plugin.addSearchHistory(this.needle);
			this.plugin.jumpTo(h, this.needle);
		});
	}

	async onClose() {
		this.contentEl.empty();
	}
}

/** 찾은 말을 칠한 미리보기 (낱말마다, 띄어쓰기 무시). 긴 글은 처음 찾은 곳 근처만 */
function highlight(el: HTMLElement, text: string, query: string) {
	const re = tokenRegex(tokens(query));
	const first = re ? text.search(re) : -1;
	const start = first > 40 ? first - 30 : 0;
	const shown = text.slice(start, start + 300);
	if (start > 0) el.appendText("…");
	let at = 0;
	if (re) {
		re.lastIndex = 0;
		for (const m of shown.matchAll(re)) {
			if (!m[0]) continue;
			el.appendText(shown.slice(at, m.index));
			el.createEl("mark", { text: m[0] });
			at = m.index! + m[0].length;
		}
	}
	el.appendText(shown.slice(at));
	if (start + 300 < text.length) el.appendText("…");
}
