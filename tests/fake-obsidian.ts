// 테스트용 가짜 obsidian 모듈 (실제 디스크 폴더를 볼트로 씀)
import * as fs from "fs";
import * as path from "path";
import { parse as yamlParse } from "yaml";
export const parseYaml = (s: string) => yamlParse(s);
export const log: string[] = [];
export class TAbstractFile { path = ""; name = ""; parent: TFolder | null = null; vault!: Vault; }
export class TFile extends TAbstractFile { basename = ""; extension = ""; stat = { ctime: 0, mtime: 0, size: 0 }; }
export class TFolder extends TAbstractFile { get children(): TAbstractFile[] { return this.vault.childrenOf(this.path); } }
export function normalizePath(p: string) { return p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "") || "/"; }
export class Notice { constructor(m: any) { if (typeof m === "string") log.push("[알림] " + m); else log.push("[진행 알림 열림]"); } hide() { log.push("[진행 알림 닫힘]"); } setMessage() { return this; } }
const stub: any = () => ({ setText() {}, addEventListener() {}, disabled: false, createSpan: () => stub(), createDiv: () => stub(), createEl: () => stub() });
(globalThis as any).document = { createDocumentFragment: () => stub() };
(globalThis as any).window = { setTimeout: (f: any, ms: number) => setTimeout(f, ms), clearTimeout };
function parseFm(text: string): any {
  const m = /^---\n([\s\S]*?)\n---/.exec(text); if (!m) return undefined;
  // 진짜 옵시디언처럼 YAML로 읽음 (chimaera-count 같은 이름, JSON 값까지). 못 읽으면 아래 간이 해석
  try { const y = yamlParse(m[1]); if (y && typeof y === "object" && !Array.isArray(y)) return y; } catch { /* 아래로 */ }
  const o: any = {}; let key = "";
  for (const line of m[1].split("\n")) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) { key = kv[1]; const v = kv[2].trim();
      if (v.startsWith("[")) o[key] = v.slice(1, -1).split(",").map(s => s.trim()).filter(Boolean);
      else if (v === "") o[key] = []; else o[key] = v; }
    else { const li = /^\s*-\s*(.*)$/.exec(line); if (li && key) o[key].push(li[1].trim()); }
  }
  return o;
}
export class Vault {
  constructor(public root: string) {}
  adapter = { list: async (p: string) => { const abs = path.join(this.root, p); const ns = fs.readdirSync(abs); const at = (n: string) => (p ? p + "/" + n : n);
    return { files: ns.filter(n => !fs.statSync(path.join(abs, n)).isDirectory()).map(at), folders: ns.filter(n => fs.statSync(path.join(abs, n)).isDirectory()).map(at) }; },
    exists: async (p: string) => fs.existsSync(path.join(this.root, p)),
    read: async (p: string) => fs.readFileSync(path.join(this.root, p), "utf8") };
  private mk(rel: string): TAbstractFile | null {
    const abs = path.join(this.root, rel); if (!fs.existsSync(abs)) return null;
    const st = fs.statSync(abs); const f = st.isDirectory() ? new TFolder() : new TFile();
    f.vault = this; f.path = rel; f.name = path.basename(rel);
    const pr = path.dirname(rel); if (rel) { const pf = new TFolder(); pf.vault = this; pf.path = pr === "." ? "/" : pr; pf.name = path.basename(pf.path); f.parent = pf; }
    if (f instanceof TFile) { (f as any).stat = { ctime: st.birthtimeMs, mtime: st.mtimeMs, size: st.size }; f.extension = path.extname(rel).slice(1); f.basename = path.basename(rel, "." + f.extension); }
    return f;
  }
  childrenOf(rel: string) { const abs = path.join(this.root, rel); return fs.readdirSync(abs).map(n => this.mk(rel ? rel + "/" + n : n)!); }
  getAbstractFileByPath(p: string) { return p === "/" ? this.mk("") : this.mk(p); }
  getRoot() { return this.mk("") as TFolder; }
  getResourcePath(f: TFile) { return "app://local/" + encodeURI(f.path); }
  getAllLoadedFiles(): TAbstractFile[] { const out: TAbstractFile[] = []; const walk = (rel: string) => { for (const c of this.childrenOf(rel)) { if (c.name.startsWith(".")) continue; out.push(c); if (c instanceof TFolder) walk(c.path); } }; walk(""); return out; }
  getMarkdownFiles() { return this.getAllLoadedFiles().filter((f): f is TFile => f instanceof TFile && f.extension === "md"); }
  getFiles() { return this.getAllLoadedFiles().filter((f): f is TFile => f instanceof TFile); }
  async read(f: TFile) { return fs.readFileSync(path.join(this.root, f.path), "utf8"); }
  async cachedRead(f: TFile) { return this.read(f); }
  async modify(f: TFile, d: string) { fs.writeFileSync(path.join(this.root, f.path), d); log.push("수정 " + f.path); }
  async create(p: string, d: string) { fs.writeFileSync(path.join(this.root, p), d); log.push("생성 " + p); }
  async createFolder(p: string) { fs.mkdirSync(path.join(this.root, p)); log.push("폴더 " + p); }
  async process(f: TFile, fn: (s: string) => string) { const o = await this.read(f); const n = fn(o); if (n !== o) await this.modify(f, n); return n; }
  on() { return {}; }
}
export class App { vault: Vault; metadataCache: any; fileManager: any; workspace: any = { on() { return {}; }, onLayoutReady() {}, getLeavesOfType() { return []; }, getLeaf() { return { openFile: async () => {} }; } };
  local: Record<string, unknown> = {}; // 옵시디언 볼트별 localStorage 흉내 (기기마다, 동기화 안 됨)
  loadLocalStorage(k: string) { return this.local[k] ?? null; }
  saveLocalStorage(k: string, v: unknown) { if (v === null || v === undefined) delete this.local[k]; else this.local[k] = v; }
  constructor(root: string) { this.vault = new Vault(root);
    const vault = this.vault;
    this.metadataCache = {
      on() { return {}; },
      getFileCache: (f: TFile) => { const t = fs.readFileSync(path.join(root, f.path), "utf8");
        return { frontmatter: parseFm(t), links: [...t.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(m => ({ link: m[1] })) }; },
      fileToLinktext: (f: TFile) => { const same = vault.getMarkdownFiles().filter(x => x.basename === f.basename); return same.length > 1 ? f.path.replace(/\.md$/, "") : f.basename; },
      getFirstLinkpathDest: (lp: string) => vault.getMarkdownFiles().find(x => x.path.replace(/\.md$/, "") === lp) ?? vault.getMarkdownFiles().find(x => x.basename === lp) ?? null,
    };
    this.fileManager = { trashFile: async (f: TFile) => { const abs = path.join(root, f.path); if (fs.statSync(abs).isDirectory()) fs.rmdirSync(abs); else fs.rmSync(abs); log.push("휴지통 " + f.path); },
      generateMarkdownLink: (f: TFile, from: string, sub = "", alias = "") => `[[${f.path === from && sub ? "" : this.metadataCache.fileToLinktext(f)}${sub}${alias ? "|" + alias : ""}]]` }; } }
export class Plugin { manifest = { id: "chimaera" }; data: any = null; constructor(public app: App) {}
  async loadData() { return this.data; } async saveData(d: any) { this.data = JSON.parse(JSON.stringify(d)); }
  cleanups: (() => void)[] = []; register(fn: () => void) { this.cleanups.push(fn); }
  addSettingTab() {} addRibbonIcon() {} registerEvent() {} addCommand() {} registerView() {} registerMarkdownPostProcessor() {} registerMarkdownCodeBlockProcessor() {} }
export class PluginSettingTab {}
export class ItemView { constructor(public leaf: any) {} } export class MarkdownView {} export class WorkspaceLeaf {}
export function addIcon(..._a: any[]) {} export class Modal {} export class Setting {} export class Menu {}
export class FuzzySuggestModal<T> { constructor(public app: any) {} setPlaceholder(_s: string) {} open() {} close() {} }
