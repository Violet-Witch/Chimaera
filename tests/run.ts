// 가짜 볼트 테스트: tests/fixtures/vault 를 임시 폴더에 복사해서 세 기능을 실제로 돌려 봄
// 실행: npm test
// 옵시디언 화면(설정 창, 트리, 알림 모양)은 확인 못 함. 글자 처리·파일 저장만 봄.
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { App, log } from "obsidian";
import Chimaera from "../src/main";
import { checkFolder, folderIn, keepFolders, outside, setDeep, uncheckFolder } from "../src/folders";
import { applyInline, removeAll, renameInRecords } from "../src/links";
import { KakaoMessage, buildDayFile, detectFormat, parseKakao, buildPeriodFile, escapeMarkdown, groupByDay, mergeDayFile, mergePeriodFile, toBlocks } from "../src/kakao";
import { applyBottom } from "../src/links";
import { migrate, readProps, setProps, splitFrontmatter } from "../src/marks";
import { GAP, NBSP, countNames, findMessage, messageBlockId, messageBlockLine, parseChat, replyTarget, titleDate, unescapeMd, visible } from "../src/chat";
import { currentMessageLine, endsWithBlockId, insertReplyLine } from "../src/main";
import { buildUnits, pushHistory, tokenRegex, tokens } from "../src/search";
import { FOLLOW_KEYS, appLabel, bandRoomName, guessRoom, readRoom, resolveRoom, roomNameOf, roomText } from "../src/rooms";
import { buildNote, layoutPath, relink, splitNote, subDate } from "../src/resplit";
import { addBookmarkLine, bookmarkKey, cleanBookmarkName, defaultBookmarkName, sortBookmarks } from "../src/bookmarks";
import { EXAMPLE_LANG, parseExample } from "../src/example";
import { isMe, paintColors, paintSpeaker } from "../src/bubbles";
import { MIMIC_KAKAO, MIMIC_MEMO, hexColor, isMimicThemePath, kakaoColors, pickMimicLook, readMimicTheme } from "../src/mimic";
import { CHAT_ROOT, DEFAULT_LOOK, chatRoot, lookHost, lookKey, lookClasses, GLOBAL_LOOK, LAST_CUSTOM, cleanLook, cleanSavedLooks, dropSavedLook, putSavedLook, renameSavedLook, snippetFonts, fontCss, lookColors, lookFromMimic, lookPalette, mapSelector, mimicCssToChimaera, scopeChatCss } from "../src/theme";
import { guideText } from "../src/guide";
import { blockIdOf, settleScroll, watchBlockLinks } from "../src/follow";
import { filterInOrder, orderReplies, replyMessages } from "../src/replies";
import { replyItemHay, replyItemText } from "../src/main";
import * as oldKakao from "./v1.0.0/kakao";
import * as oldLinks from "./v1.0.0/links";

const FIX = path.join(__dirname, "fixtures");
let V = "";
let failed = 0;

function freshVault() {
	V = fs.mkdtempSync(path.join(os.tmpdir(), "chimaera-"));
	fs.cpSync(path.join(FIX, "vault"), V, { recursive: true });
	fs.mkdirSync(path.join(V, "빈폴더"), { recursive: true });
}
const rd = (p: string) => fs.readFileSync(path.join(V, p), "utf8");
const wr = (p: string, t: string) => {
	fs.mkdirSync(path.dirname(path.join(V, p)), { recursive: true });
	fs.writeFileSync(path.join(V, p), t);
};
/** 속성 칸을 뺀 본문 */
const bd = (p: string) => splitFrontmatter(rd(p)).body;
const exists = (p: string) => fs.existsSync(path.join(V, p));
const notices = () => log.splice(0).filter((l) => l.startsWith("[알림]"));
function check(name: string, ok: boolean, detail = "") {
	console.log(`${ok ? "  ok " : "  !! "} ${name}${!ok && detail ? `\n      ${detail}` : ""}`);
	if (!ok) failed++;
}
async function plugin() {
	const pl: any = new (Chimaera as any)(new App(V));
	await pl.onload();
	return pl;
}

(async () => {
	// ── 백링크
	console.log("백링크");
	freshVault();
	let pl = await plugin();
	let s = pl.settings;
	const orig = rd("썰/첫번째.md");
	await pl.runLinks();
	check("폴더 미지정이면 죽인다고 협박", notices()[0]?.includes("죽일 것입니다"));
	s.linkSourceFolders = ["인물"]; s.linkSourceDeep = ["인물"];
	s.linkTargetFolders = ["썰"]; s.linkTargetDeep = ["썰"];
	await pl.runLinks();
	check("맨 아래 줄 붙음", Array.isArray(readProps(rd("썰/첫번째.md"))["chimaera-links"]) && /\n\n(\[\[[^\]]+\]\] ?)+\n$/.test(rd("썰/첫번째.md")), rd("썰/첫번째.md"));
	check("본문에 주석을 안 남김", !rd("썰/첫번째.md").includes("<!--"));
	check("코드 안 이름은 안 셈", !rd("썰/두번째.md").includes("[[보라]]"));
	await pl.runLinks();
	check("다시 돌려도 안 바뀜", notices().pop()?.includes("남길 발자국이 없습니다") ?? false);
	s.linkMode = "inline";
	await pl.runLinks();
	check("제자리로 바꾸면 본문에 걸림", rd("썰/첫번째.md").includes("[[슈쥬언니|슈언니]]"));
	check("제자리로 바꾸면 맨 아래 줄 사라짐", readProps(rd("썰/첫번째.md"))["chimaera-links"] === undefined && bd("썰/첫번째.md").trimEnd().split("\n").pop() === orig.trimEnd().split("\n").pop()?.replace("슈언니", "[[슈쥬언니|슈언니]]"), rd("썰/첫번째.md"));
	await pl.removeLinks();
	check("지우면 원본 그대로", rd("썰/첫번째.md") === orig, rd("썰/첫번째.md"));
	wr("인물/이현.md", "x\n"); wr("인물/이현서.md", "x\n");
	wr("썰/이름.md", "이현서랑 이현이 만남.\n");
	await pl.runLinks();
	check("긴 이름 먼저 (이현서 안의 이현 안 잡음)", bd("썰/이름.md").startsWith("[[이현서]]랑 [[이현]]이"), rd("썰/이름.md"));
	await pl.removeLinks();

	// ── 인덱스
	console.log("인덱스");
	notices();
	s.indexFolders = []; s.indexDeep = ["일기"];
	check("하위까지만 켜면 자기 자신은 빠짐", JSON.stringify(pl.indexTargets()) === JSON.stringify(["일기/여행"]));
	s.indexFolders = ["일기", "빈폴더"]; s.indexDeep = [];
	wr("일기/여행/여행.md", "내가 쓴 노트\n");
	await pl.runIndex(["일기", "일기/여행", "빈폴더"]);
	check("인덱스 생성", readProps(rd("일기/일기.md"))["chimaera-index"] === true && bd("일기/일기.md").startsWith("# 일기\n"), rd("일기/일기.md"));
	check("남의 같은 이름 노트는 안 건드림", rd("일기/여행/여행.md") === "내가 쓴 노트\n");
	check("빈 폴더는 건너뜀", !exists("빈폴더/빈폴더.md"));
	await pl.removeIndex(["일기", "일기/여행"]);
	check("지우기는 키메라 것만", !exists("일기/일기.md") && exists("일기/여행/여행.md"));

	// 깊은 폴더부터 만들어서 한 번에 하위 폴더 링크까지
	freshVault();
	pl = await plugin();
	await pl.runIndex(["일기", "일기/여행"]);
	check("한 번 돌려도 하위 폴더 줄이 링크", rd("일기/일기.md").includes("|📁 여행]]"), rd("일기/일기.md"));
	await pl.runIndex(["일기"]);
	check("우클릭으로 하나만 돌려도 이미 있는 하위 인덱스는 링크", rd("일기/일기.md").includes("|📁 여행]]"));

	// ── 폴더 고르기 규칙
	console.log("폴더 고르기");
	{
		let c = { selected: [] as string[], deep: [] as string[], off: [] as string[] };
		const isIn = (p: string) => folderIn(p, c.selected, c.deep, c.off);
		c = checkFolder("가", true, c);
		check("상위를 켜면 하위도 켜짐", isIn("가") && isIn("가/나") && isIn("가/나/다"));
		c = uncheckFolder("가/나", c);
		check("상위 켠 채 하위 하나만 끔", isIn("가") && !isIn("가/나") && !isIn("가/나/다") && isIn("가/라"));
		c = checkFolder("가/나/다", false, c);
		check("꺼진 폴더 안쪽만 따로 켬", isIn("가/나/다") && !isIn("가/나"));
		c = checkFolder("가/나", true, c);
		check("끈 하위를 다시 켜면 원래대로", isIn("가/나") && c.off.length === 0);
		c = uncheckFolder("가/라", c);
		c = uncheckFolder("가", c);
		check("상위를 끄면 하위도 다 꺼지고 흔적 없음", !isIn("가") && !isIn("가/나") && !isIn("가/나/다") && c.selected.length + c.deep.length + c.off.length === 0, JSON.stringify(c));
		c = checkFolder("가/나", false, c);
		check("상위 꺼진 채 하위만 켬", !isIn("가") && isIn("가/나") && !isIn("가/라"));
		c = setDeep("가", true, c);
		check("하위까지만 켜면 자기 자신은 빠짐(전과 같음)", !isIn("가") && isIn("가/라"));
		check("1.0.0 설정(뺀 폴더 없음)은 전과 같은 결과", folderIn("인물/조연", ["인물"], ["인물"], []) && !folderIn("인물2", ["인물"], ["인물"], []));
		const gone = keepFolders({ selected: ["카톡", "카톡/2024", "썰"], deep: ["카톡"], off: ["카톡/2024/2024.01"] }, outside("카톡"));
		check("지운 폴더와 그 안쪽은 고른 목록에서 빠짐", JSON.stringify(gone) === JSON.stringify({ selected: ["썰"], deep: [], off: [] }), JSON.stringify(gone));
		check("이름만 비슷한 옆 폴더는 그대로", keepFolders({ selected: ["카톡2"], deep: [], off: [] }, outside("카톡")).selected[0] === "카톡2");
		freshVault();
		const pl: any = await plugin();
		pl.settings.kakaoDelFolders = ["없는폴더"];
		pl.settings.kakaoDelDeep = ["없는폴더"];
		pl.settings.searchFolders = ["썰", "사라진/폴더"];
		const changed = pl.keepFolderPicks((p: string) => exists(p));
		check("볼트에 없는 폴더는 설정에서 빠짐 (아무것도 안 골랐는데 '1개 고름'으로 뜨던 것)", changed && pl.settings.kakaoDelFolders.length === 0 && pl.settings.kakaoDelDeep.length === 0 && JSON.stringify(pl.settings.searchFolders) === '["썰"]', JSON.stringify([pl.settings.kakaoDelFolders, pl.settings.searchFolders]));
		check("바뀐 게 없으면 거짓", pl.keepFolderPicks((p: string) => exists(p)) === false);
	}

	// ── 인물 파일 이름 바뀜 (제자리)
	console.log("이름 바뀜");
	{
		const chars = [{ path: "인물/민영.md", linkText: "민영", name: "민영", terms: ["민영", "강아지"] }];
		const linked = applyInline("민영이 왔다.\n", chars, () => null)!;
		// 옵시디언이 본문 링크를 고쳐 준 경우: [[민영]] → [[멍뭉]]
		const auto = renameInRecords(linked.replace("[[민영]]", "[[멍뭉]]"), ["민영", "인물/민영"], "멍뭉")!;
		check("제목으로 걸린 링크: 이름 바뀐 뒤에도 지워짐", removeAll(auto).text === "민영이 왔다.\n" && removeAll(auto).left === 0, JSON.stringify(removeAll(auto)));
		// 자동 링크 업데이트를 꺼 둔 경우: 본문은 [[민영]] 그대로
		const manual = renameInRecords(linked, ["민영", "인물/민영"], "멍뭉")!;
		check("자동 업데이트 꺼 둔 경우도 지워짐", removeAll(manual).text === "민영이 왔다.\n" && removeAll(manual).left === 0, JSON.stringify(removeAll(manual)));
		const viaAlias = applyInline("강아지가 왔다.\n", chars, () => null)!;
		const a1 = renameInRecords(viaAlias.replace("[[민영|강아지]]", "[[멍뭉|강아지]]"), ["민영"], "멍뭉")!;
		const a2 = renameInRecords(viaAlias, ["민영"], "멍뭉")!;
		check("별명으로 걸린 링크: 두 경우 다 지워짐", removeAll(a1).text === "강아지가 왔다.\n" && removeAll(a2).text === "강아지가 왔다.\n");
		const twice = renameInRecords(auto.replace("[[멍뭉]]", "[[댕댕]]"), ["멍뭉"], "댕댕")!;
		check("두 번 바뀌어도 지워짐", removeAll(twice).text === "민영이 왔다.\n", JSON.stringify(removeAll(twice)));
	}

	// ── 카톡
	console.log("카톡");
	check("마크다운 막기(주소는 그대로)", escapeMarkdown("[[보라]] #태그 https://a.b/c_d <!--x") === "\\[\\[보라\\]\\] \\#태그 https://a.b/c_d \\<!--x", escapeMarkdown("[[보라]] #태그 https://a.b/c_d <!--x"));
	freshVault();
	pl = await plugin();
	s = pl.settings;
	check("새 채팅방 폴더 이름 기본값은 채팅", s.kakaoFolderName === "채팅");
	s.kakaoFolderName = "카톡"; // 아래 테스트는 예전 기본값 폴더로
	s.kakaoNameMap = "홍길동=보라";
	const k1 = fs.readFileSync(path.join(FIX, "kakao/1_처음내보낸거.txt"), "utf8");
	const k2 = fs.readFileSync(path.join(FIX, "kakao/2_나중에내보낸거_겹침.txt"), "utf8");
	await pl.importKakaoFile(new File([k1], "1.txt"));
	await pl.importKakaoFile(new File([k2], "2.txt"));
	check("가져오면 이름(바꾼 이름)이 이름 목록에 자동으로", JSON.stringify(s.chatNames) === JSON.stringify(["보라", "슈쥬언니", "유삐"]), JSON.stringify(s.chatNames));
	check("일별 년/월 폴더", exists("카톡/2023/2023.12/2023.12.31.md") && exists("카톡/2024/2024.02/2024.02.03.md"));
	check("이름 바꾸기", bd("카톡/2023/2023.12/2023.12.31.md").startsWith("보라: 언닝"));
	check("겹친 날 건너뜀", notices().pop()?.includes("이미 있어 건너뛴 날 2일") ?? false);

	s.kakaoFolderName = "월별"; s.kakaoUnit = "month";
	await pl.importKakaoFile(new File([k2], "2.txt"));
	await pl.importKakaoFile(new File([k1], "1.txt"));
	const month = rd("월별/2024/2024.01.md");
	check("월별: 나중에 들어온 앞날이 날짜순 자리에", month.indexOf("[24.01.01]") < month.indexOf("[24.01.20]"), month);

	const formats: Record<string, string> = {
		"안드로이드 영어": "KakaoTalk Chats x\nDate Saved : 13 October 2026 at 4:47 pm\n\n\n14 April 2024 at 4:30 pm\n14 April 2024 at 4:30 pm, 홍길동 invited 슈쥬언니.\n14 April 2024 at 4:30 pm, 홍길동 : 짠\n",
		"PC 영어": "x with KakaoTalk Chats\nDate Saved : 2026-10-13 16:58:03\n\n--------------- 14 April 2024 ---------------\n홍길동 invited 슈쥬언니.\n[홍길동] [16:30] 짠\n",
		"PC 한국어": "x 님과 카카오톡 대화\n저장한 날짜 : 2026-10-13 13:32:43\n\n--------------- 2024년 4월 14일 일요일 ---------------\n홍길동님이 슈쥬언니님을 초대했습니다.\n[홍길동] [오후 4:30] 짠\n",
		"밴드": "\uFEFF2024년 4월 14일 16:30:홍길동:짠\r\n",
		"아이폰 한국어": "x 님과 카카오톡 대화\n저장한 날짜 : 2026. 10. 13. 오후 4:47\n\n2024년 4월 14일 일요일\n2024. 4. 14. 오후 4:30: 홍길동님이 슈쥬언니님을 초대했습니다.\n2024. 4. 14. 오후 4:30, 홍길동 : 짠\n",
	};
	s.kakaoUnit = "day";
	for (const [name, txt] of Object.entries(formats)) {
		s.kakaoFolderName = name;
		await pl.importKakaoFile(new File([txt], "x.txt"));
		const p = `${name}/2024/2024.04/2024.04.14.md`;
		check(`${name} 양식`, exists(p) && bd(p) === "보라: 짠 ^k240414-001\n" && readProps(rd(p))["chimaera-count"] === 1, exists(p) ? rd(p) : "파일 없음");
	}
	s.kakaoFolderName = "x";
	await pl.importKakaoFile(new File(["x".repeat(2_000_000)], "photo.jpg"));
	check("카톡 아닌 파일은 앞만 보고 뱉음", notices().pop()?.includes("읽을 수 있는 언어가 아닙니다") ?? false);
	s.kakaoFolderName = "a#b";
	await pl.importKakaoFile(new File([k1], "1.txt"));
	check("폴더 이름 금지 문자", notices().pop()?.includes("둥지를 지을 수 없습니다") ?? false);

	// ── 옛 주석 → 속성
	// tests/v1.0.0 은 1.0.0의 kakao.ts·links.ts 그대로. 그걸로 만든 글을 옮기면 지금 버전이 만든 글과 같아야 함
	console.log("옛 표시 옮기기");
	{
		const opt = { showNames: true, nameMap: new Map<string, string>(), speakers: new Set<string>() };
		const msg = (d: number, sender: string, content: string): KakaoMessage => ({ year: 2024, month: 1, day: d, sender, content });
		const all = [msg(1, "보라", "하나"), msg(1, "유삐", "둘"), msg(3, "보라", "셋"), msg(20, "유삐", "넷")];
		const days = groupByDay(all);
		const more = groupByDay([...all.slice(0, 2), msg(1, "보라", "둘반"), ...all.slice(2), msg(20, "보라", "다섯")]);

		const oldDay = oldKakao.buildDayFile(days[0], opt)!;
		check("일별: 옮기고 블록으로 나누면 새로 만든 것과 같음", toBlocks(migrate(oldDay), "2024.01.01") === buildDayFile(days[0], opt), toBlocks(migrate(oldDay), "2024.01.01"));
		check("일별: 옛 파일도 toBlocks 하나로 (옛 주석까지)", toBlocks(oldDay, "2024.01.01") === buildDayFile(days[0], opt));
		check("일별: 본문에 주석 없음, 개수는 속성", !migrate(oldDay).includes("<!--") && readProps(migrate(oldDay))["chimaera-count"] === 2);
		check("두 번 옮겨도 그대로", migrate(migrate(oldDay)) === migrate(oldDay));
		const r1 = mergeDayFile(oldDay, days[0], opt);
		check("일별: 옛 파일에 같은 날을 다시 넣으면 건너뛰되 표시는 옮김", !r1.extended && r1.text === migrate(oldDay));
		const r2 = mergeDayFile(oldDay, more[0], opt);
		check("일별: 옛 파일에 이어 붙이고 블록으로 나누면 새로 만든 것과 같음", r2.extended && toBlocks(r2.text!, "2024.01.01") === buildDayFile(more[0], opt), r2.text ?? "null");

		for (const unit of ["month", "year"] as const) {
			const oldP = oldKakao.buildPeriodFile(days, opt, unit)!;
			check(`${unit}: 옮기고 블록으로 나누면 새로 만든 것과 같음`, toBlocks(migrate(oldP), null) === buildPeriodFile(days, opt, unit), toBlocks(migrate(oldP), null));
			check(`${unit}: 새 파일은 toBlocks 해도 그대로`, toBlocks(buildPeriodFile(days, opt, unit)!, null) === buildPeriodFile(days, opt, unit));
			const viaOld = mergePeriodFile(oldP, more, opt, unit);
			const viaNew = mergePeriodFile(buildPeriodFile(days, opt, unit), more, opt, unit);
			check(`${unit}: 옛 파일에 이어 붙이기`, viaOld.extended === 2 && toBlocks(viaOld.text!, null) === viaNew.text && !viaOld.text!.includes("<!--"), viaOld.text ?? "null");
			const again = mergePeriodFile(oldP, days, opt, unit);
			check(`${unit}: 다시 넣으면 건너뛰되 표시는 옮김`, again.skipped === 3 && again.text === migrate(oldP));
		}

		const chars = [
			{ path: "인물/보라.md", linkText: "보라", name: "보라", terms: ["보라"] },
			{ path: "인물/민영.md", linkText: "인물/민영", name: "민영", terms: ["민영", "강아지"] },
		];
		const note = "---\ntags: [썰]\n---\n보라가 강아지를 봤다.\n";
		const oldBottom = oldLinks.applyBottom(note, chars)!;
		check("맨 아래 줄: 옮기면 새로 건 것과 같음", migrate(oldBottom) === applyBottom(note, chars), migrate(oldBottom));
		check("맨 아래 줄: 다른 속성은 그대로", migrate(oldBottom).startsWith("---\ntags: [썰]\n"));
		check("맨 아래 줄: 옛 글도 지우면 원본", removeAll(oldBottom).text === note, removeAll(oldBottom).text ?? "null");
		const oldInline = oldLinks.applyInline(note, chars, () => null)!;
		check("제자리: 옮기면 새로 건 것과 같음", migrate(oldInline) === applyInline(note, chars, () => null), migrate(oldInline));
		check("제자리: 옛 글도 지우면 원본", removeAll(oldInline).text === note, removeAll(oldInline).text ?? "null");
		check("방식 바꾸기: 옛 제자리 글에 맨 아래 줄로 다시 걸기", applyBottom(oldInline, chars) === applyBottom(note, chars));

		// 카톡 일별 파일에 맨 아래 링크 줄이 붙어 있을 때: 이어 붙이는 말은 그 줄 위로
		const linkedDay = oldLinks.applyBottom(oldDay, chars)!;
		const r3 = mergeDayFile(linkedDay, more[0], opt);
		const b3 = splitFrontmatter(r3.text!).body;
		check("카톡+백링크: 이어 붙여도 링크 줄이 맨 아래", b3.endsWith("유삐: 둘\n\n보라: 둘반 ^k240101-003\n\n[[보라]]\n") && readProps(r3.text!)["chimaera-count"] === 3, r3.text ?? "null");
		check("카톡+백링크: 그 뒤 지우기도 됨", splitFrontmatter(removeAll(r3.text!).text!).body === "보라: 하나\n유삐: 둘\n\n보라: 둘반 ^k240101-003\n");
		const r3b = toBlocks(r3.text!, "2024.01.01");
		check("카톡+백링크: 블록으로 나눠도 링크 줄은 맨 아래 그대로", splitFrontmatter(r3b).body === "보라: 하나 ^k240101-001\n\n유삐: 둘 ^k240101-002\n\n보라: 둘반 ^k240101-003\n\n[[보라]]\n", r3b);

		// 옵시디언이 속성 칸을 다시 써서 모양이 바뀐 경우
		const rewritten = "---\nchimaera-days:\n  - 2024.01.01=2\n  - \"2024.01.03=1\"\ntags:\n  - 썰\n---\n[24.01.01]\n보라: 하나\n유삐: 둘\n\n[24.01.03]\n보라: 셋\n";
		const r4 = mergePeriodFile(rewritten, more, opt, "month");
		check("속성 모양이 바뀌어도 읽음", r4.skipped === 1 && r4.extended === 1 && r4.added === 1, JSON.stringify(r4));
		check("다른 속성은 안 건드림", r4.text!.includes("tags:\n  - 썰\n") && (r4.text!.match(/chimaera-days/g) ?? []).length === 1, r4.text ?? "");
		check("키메라 속성만 있던 칸은 빼면 칸째 사라짐", setProps("---\nchimaera-count: 2\n---\n글\n", { "chimaera-count": undefined }) === "글\n");
	}

	// ── 채팅방 기억 (2.2.0)
	console.log("채팅방 기억");
	{
		check("방 이름 읽기: 한국어", roomNameOf(k1) === "슈쥬언니", String(roomNameOf(k1)));
		check("방 이름 읽기: 영어 두 양식", roomNameOf(formats["안드로이드 영어"]) === "x" && roomNameOf(formats["PC 영어"]) === "x");
		check("방 이름 못 읽으면 null", roomNameOf("아무 글\n") === null);
		check("밴드 방 이름은 파일 이름에서", bandRoomName("BAND_Chat_슈쥬.txt") === "슈쥬" && bandRoomName("BAND_Chat_슈쥬 (1).txt") === "슈쥬" && bandRoomName("1.txt") === null);
		{
			const band = "\uFEFF2026년 12월 14일 21:51:보라:음\r\n2026년 12월 14일 21:51:보라:사진을 보냈습니다.\r\n2026년 12월 14일 21:52:유삐:둘째 줄\r\n이어진 줄\r\n2026년 12월 15일 9:03:보라:시간:콜론\r\n";
			check("밴드 양식 알아봄", detectFormat(band) === "band");
			const ms = parseKakao(band);
			check("밴드: 메시지·이름·날짜", ms.length === 4 && ms[0].sender === "보라" && ms[0].content === "음" && ms[1].content === "사진을 보냈습니다." && ms[3].day === 15, JSON.stringify(ms));
			check("밴드: 날짜 없는 줄은 앞 메시지에 이어 붙음", ms[2].sender === "유삐" && ms[2].content === "둘째 줄\n이어진 줄", JSON.stringify(ms[2]));
			check("밴드: 내용 속 콜론은 그대로", ms[3].content === "시간:콜론", JSON.stringify(ms[3]));
			const shot = "2026년 12월 14일 21:53:보라:메세지 삭제함\r\n2026년 12월 14일 21:59:보라:으아\r\n두줄\r\n메세지\r\n";
			const sm = parseKakao(shot);
			check("밴드: 세 줄 메시지 (실제 내보낸 파일 모양)", sm.length === 2 && sm[0].content === "메세지 삭제함" && sm[1].content === "으아\n두줄\n메세지", JSON.stringify(sm));
			const ampm = "2024년 12월 2일 오후 4:08:편의점:좋지~\r\n2024년 12월 3일 오전 9:01:보라:응\r\n이어진 줄\r\n";
			check("밴드 오전·오후 양식 알아봄", detectFormat(ampm) === "band");
			const am = parseKakao(ampm);
			check("밴드 오전·오후: 메시지·이름·날짜", am.length === 2 && am[0].sender === "편의점" && am[0].content === "좋지~" && am[0].day === 2 && am[1].sender === "보라" && am[1].content === "응\n이어진 줄" && am[1].day === 3, JSON.stringify(am));
			check("밴드가 카톡 안드로이드로 읽히지 않음", detectFormat("2020년 2월 18일 오후 8:15, 홍길동 : 언닝\n") === "mobile-ko");
		}

		freshVault();
		pl = await plugin();
		s = pl.settings;
		notices();
		const room = (folder: string) => `${folder}/키메라 채팅방.md`;
		const plan0 = { folder: "카톡/슈쥬", conf: { ...pl.defaultRoomConf(), nameMap: "홍길동=보라", follow: [] }, room: null, addName: "슈쥬언니", fromLast: null };
		await pl.importKakaoFile(new File([k1], "1.txt"), plan0);
		check("새 채팅방: 채팅방 노트 생김 + 설명 본문", exists(room("카톡/슈쥬")) && bd(room("카톡/슈쥬")).includes("키메라 플러그인이 이 폴더의 채팅방을 기억"), exists(room("카톡/슈쥬")) ? rd(room("카톡/슈쥬")) : "없음");
		let rooms = await pl.rooms();
		check("채팅방 찾기: 방 이름·설정 기억", rooms.length === 1 && rooms[0].folder === "카톡/슈쥬" && JSON.stringify(rooms[0].conf.names) === '["슈쥬언니"]' && rooms[0].conf.nameMap === "홍길동=보라", JSON.stringify(rooms));
		check("새 채팅방: 카톡 파일이면 카톡으로 기억", rooms[0].conf.app === "kakao" && appLabel(rooms[0].conf) === "카톡");
		check("종류 없는 예전 채팅방은 카톡", appLabel({ ...rooms[0].conf, app: undefined }) === "카톡");
		{
			const bandPlan = { folder: "밴드방", conf: { ...pl.defaultRoomConf(), follow: [] }, room: null, addName: "슈쥬", fromLast: null };
			await pl.importKakaoFile(new File(["2024년 1월 2일 10:00:보라:안녕\n"], "BAND_Chat_슈쥬.txt"), bandPlan);
			const br = (await pl.rooms()).find((r) => r.folder === "밴드방");
			check("새 채팅방: 밴드 파일이면 밴드로 기억", br?.conf.app === "band" && appLabel(br.conf) === "밴드", JSON.stringify(br?.conf));
			fs.rmSync(path.join(V, "밴드방"), { recursive: true, force: true });
		}
		check("채팅방 설정으로 저장 (이름 바꾸기)", bd("카톡/슈쥬/2023/2023.12/2023.12.31.md").startsWith("보라: 언닝"), bd("카톡/슈쥬/2023/2023.12/2023.12.31.md"));
		check("카톡 탭 설정은 안 바뀜", s.kakaoNameMap === "");
		const last = pl.lastSavedDay("카톡/슈쥬");
		check("마지막으로 저장한 날은 폴더 안 노트에서", last !== null && /^\d{4}\.\d{2}\.\d{2}$/.test(last) && last > "2023.12.31" && pl.lastSavedDay("다른폴더") === null, String(last));

		// 마지막으로 저장한 날부터: 지운 옛날은 다시 안 생김
		fs.rmSync(path.join(V, "카톡/슈쥬/2023/2023.12/2023.12.31.md"));
		const planLast = { folder: rooms[0].folder, conf: rooms[0].conf, room: rooms[0].file, addName: null, fromLast: last };
		notices();
		await pl.importKakaoFile(new File([k1], "1.txt"), planLast);
		check("마지막으로 저장한 날부터: 그 전 날은 안 건드림", !exists("카톡/슈쥬/2023/2023.12/2023.12.31.md") && (notices().pop()?.includes(`${last}부터`) ?? false));
		await pl.importKakaoFile(new File([k1], "1.txt"), { ...planLast, fromLast: null });
		check("끄면 처음부터 (지운 날 다시 생김)", exists("카톡/슈쥬/2023/2023.12/2023.12.31.md"));

		// 다른 사람이 내보낸 같은 방: 이름 더하기
		await pl.importKakaoFile(new File([k2], "2.txt"), { ...planLast, addName: "보라", fromLast: null });
		rooms = await pl.rooms();
		check("기존 채팅방에 방 이름 더하기", JSON.stringify(rooms[0].conf.names) === '["슈쥬언니","보라"]' && rooms[0].conf.nameMap === "홍길동=보라", JSON.stringify(rooms[0].conf));

		// 설정에서 고친 채팅방 설정이 다음 가져오기에 쓰임
		await pl.saveRoom(rooms[0].file, { ...rooms[0].conf, unit: "month" });
		rooms = await pl.rooms();
		const jan = fs.readdirSync(path.join(V, "카톡/슈쥬/2024/2024.01")).sort();
		fs.rmSync(path.join(V, "카톡/슈쥬/2024/2024.01", jan[jan.length - 1])); // 이 날은 아직 저장 안 된 날로
		await pl.importKakaoFile(new File([k2], "2.txt"), { folder: rooms[0].folder, conf: rooms[0].conf, room: rooms[0].file, addName: null, fromLast: null });
		check("채팅방 저장 단위를 바꾸면 새로 저장하는 날부터 그 단위로 (저장된 날은 원래 노트에)",
			exists("카톡/슈쥬/2024/2024.01.md") && rd("카톡/슈쥬/2024/2024.01.md").includes(jan[jan.length - 1].replace(/\.md$/, "")) && exists(`카톡/슈쥬/2024/2024.01/${jan[0]}`) && !rd("카톡/슈쥬/2024/2024.01.md").includes(jan[0].replace(/\.md$/, "") + "="), JSON.stringify(jan));

		// 새 채팅방 폴더 기본값
		s.kakaoOutputFolder = ""; s.kakaoFolderName = "카톡/슈쥬";
		check("새 채팅방 폴더: 카톡 탭 위치가 이미 채팅방이면 방 이름 폴더", pl.newRoomFolder("유삐", rooms) === "유삐" && pl.newRoomFolder(null, []) === "카톡/슈쥬");
		s.kakaoFolderName = "카톡";

		// 다른 기능에서 빼기
		check("링크 없는 글·카톡 지우기에서 채팅방 노트 빠짐",
			!pl.unlinkedIn(["카톡/슈쥬"], [], []).some((f: any) => f.basename === "키메라 채팅방") && !(await pl.kakaoFilesIn(["카톡/슈쥬"], [], [])).some((f: any) => f.basename === "키메라 채팅방"));
		await pl.runIndex(["카톡/슈쥬"]);
		check("인덱스에 채팅방 노트 안 들어감", exists("카톡/슈쥬/슈쥬.md") && !rd("카톡/슈쥬/슈쥬.md").includes("키메라 채팅방"), rd("카톡/슈쥬/슈쥬.md"));
		const hits = await pl.chatIndex.search({ text: "기억", speaker: "", others: true, from: "", to: "", inScope: () => true });
		check("검색에서 채팅방 노트 빠짐", !hits.some((h: any) => h.basename === "키메라 채팅방"));
		await pl.forgetRoom(rooms[0].file);
		check("잊기: 채팅방 노트만 지움", !exists(room("카톡/슈쥬")) && exists("카톡/슈쥬/2024/2024.01.md") && (await pl.rooms()).length === 0);
		// 업데이트 버튼: 2.1까지 저장한 카톡 폴더 → 채팅방
		const cnt = { "chimaera-count": 1 };
		const dys = { "chimaera-days": ["2024.01.05=1"] };
		check("짐작: 일별 년/월 폴더", JSON.stringify(guessRoom("카톡/2024/2024.01/2024.01.05.md", cnt)) === '{"folder":"카톡","unit":"day","dateFolders":true}');
		check("짐작: 일별 한 폴더", JSON.stringify(guessRoom("카톡/2024.01.05.md", cnt)) === '{"folder":"카톡","unit":"day","dateFolders":false}');
		check("짐작: 월별·년별", guessRoom("방/2024/2024.01.md", dys)?.folder === "방" && guessRoom("방/2024/2024.01.md", dys)?.unit === "month" && guessRoom("방/2024.md", dys)?.unit === "year" && guessRoom("방/2024.md", dys)?.folder === "방");
		check("짐작: 카톡 노트가 아니면 null", guessRoom("방/메모.md", {}) === null);
		freshVault();
		pl = await plugin();
		const day = (n: number) => `---\nchimaera-count: 1\n---\n보라: ${n}\n`;
		wr("카톡/2024/2024.01/2024.01.05.md", day(1));
		wr("카톡/2024/2024.01/2024.01.06.md", day(2));
		wr("카톡/하위방/2024.03.01.md", day(3));
		wr("월별/2024/2024.01.md", '---\nchimaera-days: ["2024.01.05=1"]\n---\n[24.01.05]\n보라: 하나\n');
		wr("있던방/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["유삐"] }));
		wr("있던방/2024.05.01.md", day(4));
		wr("2024.06.01.md", day(5));
		notices();
		await pl.runUpdate();
		const made = await pl.rooms();
		const byFolder = (f: string) => made.find((r: any) => r.folder === f);
		check("업데이트: 카톡 폴더마다 채팅방 노트", exists("카톡/키메라 채팅방.md") && exists("카톡/하위방/키메라 채팅방.md") && exists("월별/키메라 채팅방.md"), JSON.stringify(made.map((r: any) => r.folder)));
		check("업데이트: 저장 단위·날짜 폴더 짐작", byFolder("카톡")?.conf.unit === "day" && byFolder("카톡")?.conf.dateFolders === true && byFolder("월별")?.conf.unit === "month" && byFolder("카톡/하위방")?.conf.dateFolders === false);
		check("업데이트: 방 이름은 비워 둠", byFolder("카톡")?.conf.names.length === 0);
		check("업데이트: 있던 채팅방·볼트 맨 바깥은 그대로", made.length === 4 && JSON.stringify(byFolder("있던방")?.conf.names) === '["유삐"]' && !exists("키메라 채팅방.md"), JSON.stringify(made.map((r: any) => r.folder)));
		check("업데이트: 알림에 채팅방 개수·안내", notices().pop()?.includes("채팅방으로 기억한 폴더 3개") ?? false);
		check("안쪽 채팅방 노트는 바깥 채팅방의 마지막 날에 안 셈", pl.lastSavedDay("카톡") === "2024.01.06" && pl.lastSavedDay("카톡/하위방") === "2024.03.01", String(pl.lastSavedDay("카톡")));
		await pl.runUpdate();
		check("업데이트: 다시 눌러도 채팅방 안 늘어남", (await pl.rooms()).length === 4);

		// 파일 탐색기에서 채팅방 노트 숨기기: 기본 켬, 기기마다(localStorage), 플러그인 설정(동기화되는 data.json)에는 안 들어감
		check("채팅방 노트 숨기기: 기본 켬", pl.roomNotesHidden === true);
		pl.setRoomNotesHidden(false);
		await pl.saveSettings();
		check("채팅방 노트 숨기기: 끄면 기기에만 저장", pl.roomNotesHidden === false && pl.app.loadLocalStorage("chimaera-room-notes") === "show" && !JSON.stringify(pl.data ?? {}).includes("room-notes"));
		pl.setRoomNotesHidden(true);
		check("채팅방 노트 숨기기: 다시 켜면 원래대로", pl.roomNotesHidden === true && pl.app.loadLocalStorage("chimaera-room-notes") === null);

		check("readRoom: 채팅방 노트가 아니면 null",readRoom("---\ntags: [x]\n---\n글\n", pl.defaultRoomConf()) === null);
	}

	// ── 기본값 따르기·다시 나누기 (3.1.0)
	console.log("기본값 따르기·다시 나누기");
	{
		freshVault();
		pl = await plugin();
		s = pl.settings;
		const def = pl.defaultRoomConf();
		check("새 채팅방 기본값은 네 항목 모두 따르기", JSON.stringify(def.follow) === JSON.stringify(FOLLOW_KEYS));
		const old = readRoom(roomText({ ...def, unit: "month", follow: undefined as any }), def)!;
		check("3.0 채팅방(따르기 표시 없음)은 적힌 값 그대로", old.follow.length === 0 && resolveRoom(old, { ...def, unit: "year" }).unit === "month");
		const r1 = resolveRoom({ ...def, unit: "month", showNames: false, follow: ["unit"] }, { ...def, unit: "year", showNames: true });
		check("따르는 항목만 기본값으로", r1.unit === "year" && r1.showNames === false);
		const bad = readRoom(roomText({ ...def, follow: ["unit", "names", "speakers", "unit"] as any }), def)!;
		check("방 이름·저장할 사람은 따르기 못 함, 겹친 건 하나로", JSON.stringify(bad.follow) === '["unit"]', JSON.stringify(bad.follow));

		wr("방/키메라 채팅방.md", roomText({ ...def, names: ["보라"], unit: "month", follow: ["unit", "showNames"] }));
		s.kakaoUnit = "month";
		let rooms = await pl.rooms();
		check("기본값을 바꾸면 따르는 채팅방도 같이", rooms[0].eff.unit === "month");
		s.kakaoUnit = "day";
		rooms = await pl.rooms();
		check("기본값을 다시 바꾸면 또 같이", rooms[0].eff.unit === "day" && rooms[0].conf.names[0] === "보라");
		await pl.saveRoom(rooms[0].file, rooms[0].conf);
		check("저장하면 지금 기본값도 적어 둠 (예전 키메라용)", rd("방/키메라 채팅방.md").includes('"unit":"day"') && rd("방/키메라 채팅방.md").includes('"follow":["unit","showNames"]'), rd("방/키메라 채팅방.md"));
		wr("방2/키메라 채팅방.md", roomText({ ...def, names: ["달"], unit: "year", follow: [] }));
		check("모두 기본값 따르기", (await pl.followAll()) === 2 && (await pl.rooms()).every((r: any) => r.eff.unit === "day" && r.conf.follow.length === 4) && (await pl.followAll()) === 0);

		// 경로
		check("경로: 일별·월별·년별, 년·월 폴더", layoutPath("방", "day", true, "2024.01.05") === "방/2024/2024.01/2024.01.05.md" && layoutPath("방", "day", false, "2024.01.05") === "방/2024.01.05.md"
			&& layoutPath("방", "month", true, "2024.01") === "방/2024/2024.01.md" && layoutPath("", "month", false, "2024.01") === "2024.01.md" && layoutPath("방", "year", true, "2024") === "방/2024.md");

		// 노트 뜯고 다시 만들기: 가져오기와 같은 모양
		const opt = { showNames: true, nameMap: new Map<string, string>(), speakers: new Set<string>() };
		const msgs: KakaoMessage[] = [
			{ year: 2024, month: 1, day: 5, sender: "보라", content: "사과 먹을래" },
			{ year: 2024, month: 1, day: 5, sender: "달", content: "좋아" },
			{ year: 2024, month: 1, day: 6, sender: "보라", content: "둘째 날" },
			{ year: 2024, month: 2, day: 1, sender: "달", content: "이월" },
		];
		const blocks = groupByDay(msgs);
		const monthText = buildPeriodFile(blocks.slice(0, 2), opt, "month")!;
		const yearText = buildPeriodFile(blocks, opt, "year")!;
		const parts = splitNote(monthText, "2024.01")!;
		check("월별 노트 → 하루치들", parts.days.length === 2 && parts.days[0].key === "2024.01.05" && parts.days[0].count === 2 && parts.days[1].lines[0].startsWith("보라: 둘째 날"), JSON.stringify(parts.days));
		check("하루치들 → 월별 노트 (가져오기와 같음)", buildNote("month", parts.days, [], [], []) === monthText, JSON.stringify(buildNote("month", parts.days, [], [], [])));
		const yp = splitNote(yearText, "2024")!;
		check("년별 노트도 왕복", yp.days.length === 3 && buildNote("year", yp.days, [], [], []) === yearText, JSON.stringify(buildNote("year", yp.days, [], [], [])));
		check("일별로 만들면 가져오기와 같음", buildNote("day", [parts.days[0]], [], [], []) === buildDayFile(blocks[0], opt));
		const withTail = setProps(splitFrontmatter(monthText).fm + splitFrontmatter(monthText).body + "\n[[보라]]\n", { "chimaera-links": ["보라"] });
		const tp = splitNote("---\ntags: [카톡]\n" + withTail.slice(4), "2024.01")!;
		check("맨 아래 링크 줄·다른 속성은 따로 챙김", JSON.stringify(tp.links) === '["보라"]' && !tp.days[1].lines.join("\n").includes("[[보라]]") && JSON.stringify(tp.props) === '[["tags: [카톡]"]]', JSON.stringify(tp));
		const rebuilt = buildNote("day", [tp.days[0]], tp.links, [], tp.props)!;
		check("새 노트에도 링크 줄·속성", rebuilt.startsWith("---\ntags: [카톡]\nchimaera-count: 2\nchimaera-links") && rebuilt.endsWith("\n\n[[보라]]\n"), JSON.stringify(rebuilt));

		// 링크 고치기
		check("블록 링크의 날짜", subDate("#^k240105-003") === "2024.01.05" && subDate("#제목") === null);
		const rl = relink("가 [[2024.01#^k240105-001|사과]] 나 ![[2024.01]] 다 [사과](%EB%B0%A9/2024.01.md#^k240105-002) `[[2024.01]]` [밖](https://x.com/a)", (h) =>
			h.path === "2024.01" || h.path === "방/2024.01.md" ? `<${h.wiki ? "w" : "m"}${h.embed ? "!" : ""}${h.sub}|${h.alias ?? ""}>` : null);
		check("링크 고치기: 위키·삽입·마크다운(풀어 씀), 코드·주소는 그대로", rl === "가 <w#^k240105-001|사과> 나 <w!|> 다 <m#^k240105-002|사과> `[[2024.01]]` [밖](https://x.com/a)", rl);

		// 채팅방 다시 나누기: 월별 → 일별 → 월별, 책갈피·답장 링크가 같은 메시지를 가리킴
		freshVault();
		pl = await plugin();
		s = pl.settings;
		s.kakaoUnit = "month";
		wr("톡/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["보라"] }));
		wr("톡/2024/2024.01.md", monthText.replace("달: 좋아 ^k240105-002", "[[2024.01#^k240105-001]]\n달: 좋아 ^k240105-002"));
		wr("톡/2024/2024.02.md", buildPeriodFile(blocks.slice(2), opt, "month")!);
		wr("책갈피/음식.md", "- [[2024.01#^k240105-001|사과]]\n- [[2024.02#^k240201-001|이월]]\n- [[2024.01]]\n");
		rooms = await pl.rooms();
		check("모양이 맞으면 다시 나눌 노트 없음", pl.resplitTargets(rooms[0]).move.length === 0 && (await pl.resplitRoom(rooms[0])) === false);
		s.kakaoUnit = "day";
		rooms = await pl.rooms();
		check("기본값을 일별로 바꾸면 월별 노트 둘을 다시 나눔", pl.resplitTargets(rooms[0]).move.length === 2);
		notices();
		await pl.resplitRoom(rooms[0]);
		const d5 = "톡/2024/2024.01/2024.01.05.md";
		check("월별 → 일별: 날마다 노트, 옛 노트는 휴지통", exists(d5) && exists("톡/2024/2024.01/2024.01.06.md") && exists("톡/2024/2024.02/2024.02.01.md") && !exists("톡/2024/2024.01.md") && !exists("톡/2024/2024.02.md"));
		check("월별 → 일별: 개수 표시와 블록 ID 그대로", rd(d5).includes("chimaera-count: 2") && rd(d5).includes("보라: 사과 먹을래 ^k240105-001") && rd(d5).includes("달: 좋아 ^k240105-002"), rd(d5));
		check("월별 → 일별: 책갈피가 같은 메시지를 가리킴", rd("책갈피/음식.md") === "- [[2024.01.05#^k240105-001|사과]]\n- [[2024.02.01#^k240201-001|이월]]\n- [[2024.01.05]]\n", rd("책갈피/음식.md"));
		check("월별 → 일별: 노트 안 답장 링크도 고침 (같은 노트면 옵시디언처럼 [[#^ID]])", rd(d5).includes("[[#^k240105-001]]\n달: 좋아"), rd(d5));
		check("알림에 옮긴 노트 수", notices().pop()?.includes("옛 노트 2개 → 노트 3개") ?? false);
		s.kakaoUnit = "month";
		rooms = await pl.rooms();
		await pl.resplitRoom(rooms[0]);
		check("일별 → 월별: 처음 노트와 같음", rd("톡/2024/2024.01.md") === monthText.replace("달: 좋아 ^k240105-002", "[[#^k240105-001]]\n달: 좋아 ^k240105-002") && !exists(d5), rd("톡/2024/2024.01.md"));
		check("일별 → 월별: 비게 된 월 폴더는 지우고 년 폴더는 그대로", !exists("톡/2024/2024.01") && !exists("톡/2024/2024.02") && exists("톡/2024/2024.01.md"));
		check("일별 → 월별: 책갈피도 처음대로", rd("책갈피/음식.md") === "- [[2024.01#^k240105-001|사과]]\n- [[2024.02#^k240201-001|이월]]\n- [[2024.01]]\n", rd("책갈피/음식.md"));
		s.kakaoDateFolders = false;
		rooms = await pl.rooms();
		await pl.resplitRoom(rooms[0]);
		check("년·월 폴더만 끄면 같은 노트를 옮김", exists("톡/2024.01.md") && exists("톡/2024.02.md") && !exists("톡/2024/2024.01.md"));
		check("년·월 폴더만 끄면: 빈 년 폴더는 지우고 채팅방 폴더는 그대로", !exists("톡/2024") && exists("톡/키메라 채팅방.md"));
		s.kakaoDateFolders = true;
		wr("톡/2024/2024.02.md", "남의 노트\n");
		rooms = await pl.rooms();
		notices();
		check("새 자리에 다른 파일이 있으면 그 채팅방은 그대로", (await pl.resplitRoom(rooms[0])) === false && exists("톡/2024.01.md") && (notices().pop()?.includes("다른 파일") ?? false));
		fs.rmSync(path.join(V, "톡/2024/2024.02.md"));
		// 다른 파일이 남은 년·월 폴더는 그대로
		s.kakaoUnit = "day";
		s.kakaoDateFolders = true;
		rooms = await pl.rooms();
		await pl.resplitRoom(rooms[0]);
		wr("톡/2024/2024.01/사진.png", "x");
		s.kakaoUnit = "month";
		rooms = await pl.rooms();
		await pl.resplitRoom(rooms[0]);
		check("다른 파일이 남은 월 폴더는 그대로, 빈 월 폴더만 지움", exists("톡/2024/2024.01/사진.png") && !exists("톡/2024/2024.02") && exists("톡/2024/2024.01.md"));
		fs.rmSync(path.join(V, "톡/2024/2024.01/사진.png"));
		const custom = "톡/내가 정리/2024.03.md";
		wr(custom, buildPeriodFile([{ key: "2024.03.02", year: 2024, month: 3, day: 2, msgs: [{ year: 2024, month: 3, day: 2, sender: "보라", content: "삼월" }] }], opt, "month")!);
		rooms = await pl.rooms();
		check("직접 다른 곳에 정리한 노트는 단위가 같으면 그대로", !pl.resplitTargets(rooms[0]).move.some((f: any) => f.path === custom));

		// 앞으로 저장할 것만: 이미 다른 모양 노트에 저장된 날은 그 노트에 이어 붙임
		freshVault();
		pl = await plugin();
		s = pl.settings;
		const pre = { folder: "카톡/슈쥬", conf: { ...pl.defaultRoomConf(), unit: "day" as const, follow: [] }, room: null, addName: "슈쥬언니", fromLast: null };
		await pl.importKakaoFile(new File([k1], "1.txt"), pre);
		rooms = await pl.rooms();
		const dayNotes = pl.roomNotes(rooms[0]).map((f: any) => f.path).sort();
		await pl.saveRoom(rooms[0].file, { ...rooms[0].conf, unit: "month" });
		rooms = await pl.rooms();
		await pl.importKakaoFile(new File([k2], "2.txt"), { folder: rooms[0].folder, conf: rooms[0].conf, room: rooms[0].file, addName: null, fromLast: null });
		const after = pl.roomNotes(rooms[0]).map((f: any) => f.path);
		const months = after.filter((p: string) => /\d{4}\.\d{2}\.md$/.test(p));
		const monthDays = months.flatMap((p: string) => (readProps(rd(p))["chimaera-days"] as string[]).map((e) => e.split("=")[0]));
		const dailyDays = after.filter((p: string) => /\d{4}\.\d{2}\.\d{2}\.md$/.test(p)).map((p: string) => p.replace(/^.*\/|\.md$/g, ""));
		check("앞으로만: 원래 일별 노트는 그대로 있고 새 날은 월별로", dayNotes.every((p: string) => after.includes(p)) && months.length > 0, JSON.stringify(after));
		check("앞으로만: 한 날이 두 노트에 생기지 않음", monthDays.length > 0 && monthDays.every((d: string) => !dailyDays.includes(d)), JSON.stringify({ monthDays, dailyDays }));
		rooms = await pl.rooms();
		check("앞으로만으로 섞인 채팅방도 나중에 다시 나눌 수 있음", pl.resplitTargets(rooms[0]).move.length === dayNotes.length);

		// 키메라 인덱스가 있어도 빈 년·월 폴더를 치우고, 남은 인덱스는 새 노트로 다시 씀 (3.3.0)
		freshVault();
		pl = await plugin();
		s = pl.settings;
		s.kakaoUnit = "day";
		wr("톡/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["보라"] }));
		wr("톡/2024/2024.01.md", monthText);
		wr("톡/2024/2024.02.md", buildPeriodFile(blocks.slice(2), opt, "month")!);
		rooms = await pl.rooms();
		await pl.resplitRoom(rooms[0]);
		await pl.runIndex(["톡", "톡/2024", "톡/2024/2024.01", "톡/2024/2024.02"]);
		check("인덱스: 일별일 때 월 폴더마다 인덱스", exists("톡/2024/2024.01/2024.01.md") && rd("톡/2024/2024.01/2024.01.md").includes("[[2024.01.05]]"));
		wr("메모/메모.md", "내가 쓴 인덱스 아님\n");
		s.kakaoUnit = "month";
		rooms = await pl.rooms();
		await pl.resplitRoom(rooms[0]);
		check("인덱스만 남은 월 폴더도 휴지통", !exists("톡/2024/2024.01") && !exists("톡/2024/2024.02") && exists("톡/2024/2024.01.md"));
		const yi = rd("톡/2024/2024.md");
		check("남은 년 인덱스는 새 노트로 다시 씀", yi.includes("[[2024.01]]") && yi.includes("[[2024.02]]") && !yi.includes("📁"), yi);
		check("채팅방 인덱스도 다시 씀", rd("톡/톡.md").includes("📁 2024"));
		await pl.deleteKakao(await pl.kakaoFilesIn(["톡"], ["톡"], []));
		check("카톡을 다 지우면 인덱스가 있던 폴더도, 채팅방 폴더도 휴지통", !exists("톡"), fs.existsSync(path.join(V, "톡")) ? fs.readdirSync(path.join(V, "톡"), { recursive: true }).join(",") : "");
		check("남의 같은 이름 노트는 손 안 댐", rd("메모/메모.md") === "내가 쓴 인덱스 아님\n");
		// 인덱스가 없던 폴더에는 새로 안 만들고, 넣을 게 없어진 인덱스는 지움
		wr("모음/a.md", "x\n");
		wr("모음/b.md", "y\n");
		await pl.runIndex(["모음"]);
		fs.rmSync(path.join(V, "모음/a.md"));
		await pl.refreshIndexes(["모음/a.md"]);
		check("다시 쓴 인덱스에서 없어진 노트는 빠짐", !rd("모음/모음.md").includes("[[a]]") && rd("모음/모음.md").includes("[[b]]"));
		fs.rmSync(path.join(V, "모음/b.md"));
		await pl.refreshIndexes(["모음/b.md"]);
		check("넣을 게 없어진 인덱스는 휴지통", !exists("모음/모음.md"));
		wr("없던/c.md", "x\n");
		await pl.refreshIndexes(["없던/c.md"]);
		check("인덱스가 없던 폴더에는 안 만듦", !exists("없던/없던.md"));
	}

	// ── 다시 나누기: 년별을 오갈 때도 책갈피·답장 링크가 같은 메시지를 가리킴 (3.1.0)
	console.log("다시 나누기: 년별");
	{
		const opt = { showNames: true, nameMap: new Map<string, string>(), speakers: new Set<string>() };
		const m = (month: number, day: number, sender: string, content: string): KakaoMessage => ({ year: 2024, month, day, sender, content });
		const blocks = groupByDay([m(1, 5, "보라", "사과 먹을래"), m(1, 5, "달", "좋아"), m(2, 1, "보라", "이월")]);
		const reply = (t: string, to: string) => t.replace("달: 좋아 ^k240105-002", `[[${to}#^k240105-001]]\n달: 좋아 ^k240105-002`);
		const jan = buildPeriodFile(blocks.slice(0, 1), opt, "month")!;
		const feb0 = buildPeriodFile(blocks.slice(1), opt, "month")!;
		// 다른 날 메시지에 단 답장 (이월 → 1월 5일 사과)
		const feb = feb0.replace("보라: 이월 ^k240201-001", "[[2024.01#^k240105-001]]\n보라: 이월 ^k240201-001");
		freshVault();
		const pl = await plugin();
		const s = pl.settings;
		s.kakaoUnit = "month";
		wr("톡/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["보라"] }));
		wr("톡/2024/2024.01.md", reply(jan, "2024.01"));
		wr("톡/2024/2024.02.md", feb);
		wr("책갈피/음식.md", "- [[2024.01#^k240105-001|사과]]\n- [[2024.02#^k240201-001|이월]]\n- [[2024.01]]\n");
		const marks = (a: string, b: string, plain: string) => `- [[${a}#^k240105-001|사과]]\n- [[${b}#^k240201-001|이월]]\n- [[${plain}]]\n`;
		const go = async (unit: string) => { s.kakaoUnit = unit; const r = await pl.rooms(); await pl.resplitRoom(r[0]); };

		await go("year");
		const y = "톡/2024.md";
		check("월별 → 년별: 한 노트로, 옛 노트는 휴지통", exists(y) && !exists("톡/2024/2024.01.md") && !exists("톡/2024/2024.02.md") && rd(y).includes("보라: 사과 먹을래 ^k240105-001") && rd(y).includes("보라: 이월 ^k240201-001"), rd(y));
		check("월별 → 년별: 비게 된 년 폴더는 지움", !exists("톡/2024") && exists("톡/키메라 채팅방.md"));
		check("월별 → 년별: 책갈피", rd("책갈피/음식.md") === marks("2024", "2024", "2024"), rd("책갈피/음식.md"));
		check("월별 → 년별: 답장 링크 (한 노트가 되면 [[#^ID]])", rd(y).includes("[[#^k240105-001]]\n달: 좋아") && rd(y).includes("[[#^k240105-001]]\n보라: 이월"), rd(y));

		await go("day");
		const d5 = "톡/2024/2024.01/2024.01.05.md";
		check("년별 → 일별: 날마다 노트", exists(d5) && exists("톡/2024/2024.02/2024.02.01.md") && !exists(y));
		check("년별 → 일별: 책갈피", rd("책갈피/음식.md") === marks("2024.01.05", "2024.02.01", "2024.01.05"), rd("책갈피/음식.md"));
		check("년별 → 일별: 답장 링크", rd(d5).includes("[[#^k240105-001]]\n달: 좋아"), rd(d5));
		check("년별 → 일별: 다른 날로 갈라진 같은 노트 링크([[#^ID]])는 원래 메시지 노트를 가리킴", rd("톡/2024/2024.02/2024.02.01.md").includes("[[2024.01.05#^k240105-001]]\n보라: 이월"), rd("톡/2024/2024.02/2024.02.01.md"));

		await go("year");
		check("일별 → 년별: 한 노트로", exists(y) && !exists(d5) && !exists("톡/2024/2024.02/2024.02.01.md"));
		check("일별 → 년별: 책갈피", rd("책갈피/음식.md") === marks("2024", "2024", "2024"), rd("책갈피/음식.md"));
		check("일별 → 년별: 답장 링크", rd(y).includes("[[#^k240105-001]]\n달: 좋아") && rd(y).includes("[[#^k240105-001]]\n보라: 이월"), rd(y));

		await go("month");
		check("년별 → 월별: 처음 노트와 같음 (같은 노트 링크는 [[#^ID]])", rd("톡/2024/2024.01.md") === reply(jan, "") && rd("톡/2024/2024.02.md") === feb && !exists(y), rd("톡/2024/2024.01.md") + rd("톡/2024/2024.02.md"));
		check("년별 → 월별: 책갈피도 처음대로", rd("책갈피/음식.md") === marks("2024.01", "2024.02", "2024.01"), rd("책갈피/음식.md"));
	}

	// ── 답장 (3.1.0)
	console.log("답장");
	{
		check("답장 링크: 위키·별명·마크다운", JSON.stringify(replyTarget("[[2024.01.05#^k240105-003]]")) === '{"path":"2024.01.05","id":"k240105-003"}'
			&& replyTarget("[[톡/2024.01#^k240105-003|사과]]")?.path === "톡/2024.01"
			&& JSON.stringify(replyTarget("[사과](%ED%86%A1/2024.01.05.md#^k240105-003)")) === '{"path":"톡/2024.01.05.md","id":"k240105-003"}');
		check("같은 노트 안 답장 링크([[#^ID]], [](#^ID))도 답장 (옵시디언이 같은 노트 메시지를 고르면 이렇게 만듦)", JSON.stringify(replyTarget("[[#^k260103-022]]")) === '{"path":"","id":"k260103-022"}' && replyTarget("[^k260103-022](#^k260103-022)")?.id === "k260103-022");
		const cs = parseChat(["보라: 사과 ^k260103-021", "", "[[#^k260103-021]]", "달: 좋아 ^k260103-022"], new Set(), new Set(["보라", "달"]));
		check("같은 노트 답장 링크 줄은 링크로 안 나오고 말풍선 인용으로", cs[2].kind === "reply" && cs[3].kind === "start" && cs[3].reply === "[[#^k260103-021]]", JSON.stringify(cs));
		check("답장 링크 아님: 블록 없는 링크, 삽입, 글이 섞인 줄", replyTarget("[[2024.01.05]]") === null && replyTarget("![[2024.01.05#^k240105-003]]") === null && replyTarget("봐 [[2024.01.05#^k240105-003]]") === null);
		const names = new Set(["보라", "달"]);
		const c = parseChat(["보라: 사과 ^k240105-001", "", "[[2024.01.05#^k240105-001]]", "달: 오 맛있겠다", "진짜로", "", "보라: 응"], new Set(), names);
		check("링크 줄 + 바로 아래 메시지 = 답장", c[2].kind === "reply" && c[3].kind === "start" && c[3].speaker === "달" && c[3].text === "오 맛있겠다" && c[3].reply === "[[2024.01.05#^k240105-001]]" && c[4].kind === "cont" && c[6].kind === "start" && !c[6].reply, JSON.stringify(c));
		const c2 = parseChat(["보라: 사과 ^k240105-001", "", "[[2024.01.05#^k240105-001]]", "맛있겠다"], new Set(), names);
		check("이름 없이 쓴 답장은 내 말", c2[3].kind === "start" && c2[3].speaker === "" && c2[3].text === "맛있겠다" && !!c2[3].reply, JSON.stringify(c2));
		const c3 = parseChat(["[[2024.01.05#^k240105-001]]", "달: 저장된 메시지 ^k240106-004"], new Set(), names);
		check("저장된 메시지 위에 붙여도 답장 (블록 ID 그대로)", c3[1].kind === "start" && c3[1].speaker === "달" && c3[1].id === "k240106-004" && !!c3[1].reply, JSON.stringify(c3));
		const c4 = parseChat(["보라: 하나 ^k240105-001", "", "[[2024.01.05#^k240105-001]]", "", "달: 둘"], new Set(), names);
		check("아래가 빈 줄이면 그냥 링크 줄", c4[2].kind === "links" && !c4[4].reply);
		const units = buildUnits({ basename: "2024.01.05", stat: { ctime: 0 } } as any, "---\nchimaera-count: 1\n---\n보라: 사과 ^k240105-001\n\n[[2024.01.05#^k240105-001]]\n달: 맛있겠다\n", true, new Set());
		check("검색: 답장은 답한 글만 (링크 줄 빼고)", units.length === 2 && units[1].speaker === "달" && units[1].text === "맛있겠다", JSON.stringify(units.map((u) => [u.speaker, u.text])));
		const quoteSrc = ["보라: 사과 먹을래", `${GAP}`, "빨간 거 ^k240105-001", "", "달: 좋아 ^k240105-002"];
		check("블록 ID로 원래 메시지 찾기 (여러 줄)", JSON.stringify(findMessage(quoteSrc, "k240105-001", new Set(), names)) === '{"speaker":"보라","lines":["사과 먹을래","","빨간 거"]}' && findMessage(quoteSrc, "k240105-002")?.speaker === "달" && findMessage(quoteSrc, "k999") === null);
		check("답장 달기: 메시지 위에 링크 줄, 이미 있으면 바꿈", insertReplyLine("a\nb\nc", 1, "[[x#^k1]]") === "a\n[[x#^k1]]\nb\nc" && insertReplyLine("a\n[[y#^k2]]\nb", 2, "[[x#^k1]]") === "a\n[[x#^k1]]\nb");
		{
			const note = ["전혜인: 사진 ^k241103-028", "", "전혜인: 사진 ^k241103-029", "", "슈슈: ㅋㅋ ^k241103-030"].join("\n");
			check("답장 달기: 빈 줄로 나뉜 메시지 위에 링크", insertReplyLine(note, 2, "[[#^k241103-020]]") === ["전혜인: 사진 ^k241103-028", "", "[[#^k241103-020]]", "전혜인: 사진 ^k241103-029", "", "슈슈: ㅋㅋ ^k241103-030"].join("\n"));
			check("답장 달기: 바로 위가 ID 줄이면 빈 줄을 둠", insertReplyLine("a ^k1\nb ^k2", 1, "[[#^k0]]") === "a ^k1\n\n[[#^k0]]\nb ^k2");
			check("답장 달기: ID 줄에 붙은 옛 링크를 바꿀 때도 떼어 놓음", insertReplyLine("a ^k1\n[[#^k9]]\nb ^k2", 2, "[[#^k0]]") === "a ^k1\n\n[[#^k0]]\nb ^k2");
			check("ID 끝 줄 알아보기", endsWithBlockId("전혜인: 사진 ^k241103-028") && !endsWithBlockId("[[#^k241103-020]]"));
			// 말풍선을 그린 뒤 위에 한 줄이 늘었을 때 (그릴 때 029 첫 줄 = 2)
			const grown = ["[[#^k241103-001]]", ...note.split("\n")];
			check("그린 뒤 위에 줄이 늘어도 ID로 지금 자리를 찾음", currentMessageLine(grown, 2, "k241103-029", 2) === 3);
			check("줄 수가 그대로면 그 자리", currentMessageLine(note.split("\n"), 2, "k241103-029", 2) === 2);
			check("ID가 사라졌으면 못 찾음", currentMessageLine(["a", "", "b"], 2, "k241103-029", 2) === -1);
			check("ID 없는 메시지는 그 줄이 빈 줄이면 못 찾음", currentMessageLine(["a", "", "b"], 1, null, -1) === -1 && currentMessageLine(["a", "", "b"], 2, null, -1) === 2);
			const after = insertReplyLine(grown.join("\n"), currentMessageLine(grown, 2, "k241103-029", 2), "[[#^k241103-020]]").split("\n");
			check("어긋난 경우에도 029 바로 위, 028은 그대로", after[1] === "전혜인: 사진 ^k241103-028" && after[2] === "" && after[3] === "[[#^k241103-020]]" && after[4] === "전혜인: 사진 ^k241103-029", after);
		}
		const old = "---\nchimaera-count: 2\n---\n보라: 사과\n[[2024.01.05#^k240105-001]]\n달: 맛있겠다\n";
		const conv = toBlocks(old, "2024.01.05", new Set(), names);
		check("업데이트해도 답장 링크는 메시지에 붙어 있음", conv.includes("[[2024.01.05#^k240105-001]]\n달: 맛있겠다 ^k240105-002"), JSON.stringify(conv));

		freshVault();
		const pl = await plugin();
		pl.settings.chatNames = ["보라", "달"];
		wr("톡/2024.01.05.md", "---\nchimaera-count: 2\n---\n보라: 사과 먹을래 ^k240105-001\n\n달: 좋아 ^k240105-002\n");
		wr("책갈피/음식.md", "- [[2024.01.05#^k240105-001|사과]]\n- [[2024.01.05#^k240105-002]]\n그냥 줄\n");
		check("인용 상자: 원래 메시지 화자·글자", JSON.stringify(await pl.quoteOf("[[2024.01.05#^k240105-001]]", "톡/2024.01.06.md")) === '{"speaker":"보라","text":"사과 먹을래"}');
		wr("톡/2024.01.07.md", "---\nchimaera-count: 2\n---\n보라: 밥 ^k240107-001\n\n[[#^k240107-001]]\n달: 먹자 ^k240107-002\n");
		check("인용 상자: 같은 노트 링크([[#^ID]])는 이 노트에서 찾음", JSON.stringify(await pl.quoteOf("[[#^k240107-001]]", "톡/2024.01.07.md")) === '{"speaker":"보라","text":"밥"}');
		check("인용 상자: 없는 메시지는 null", (await pl.quoteOf("[[2024.01.05#^k240105-009]]", "x.md")) === null && (await pl.quoteOf("[[없는노트#^k240105-001]]", "x.md")) === null);
		const items = await pl.bookmarkItems();
		check("답장 고르기: 책갈피 목록 (이름·분류·블록)", items.length === 2 && items[0].label === "사과" && items[0].category === "음식" && items[0].id === "k240105-001" && items[1].label === "2024.01.05", JSON.stringify(items.map((i: any) => [i.label, i.category, i.id])));
		// 답장 고르기: 같은 채팅방 메시지 전부, 자리 앞 메시지부터 가까운 순, 책갈피는 맨 위
		const rm = replyMessages("톡/2024.01.md", "2024.01", "---\nchimaera-days: []\n---\n[24.01]\n[24.01.05]\n\n보라: 사과 먹을래 ^k240105-001\n\n달: 좋아\n빨간 거 ^k240105-002\n\n보라: 옛날 말\n", new Set(), names);
		check("답장 고르기: 블록 ID 있는 메시지만, 여러 줄은 한 줄로", JSON.stringify(rm.map((m) => [m.id, m.speaker, m.date, m.text, m.line])) === '[["k240105-001","보라","2024.01.05","사과 먹을래",6],["k240105-002","달","2024.01.05","좋아 빨간 거",8]]', JSON.stringify(rm));
		const mk = (path: string, line: number, date: string) => ({ path, id: `${path}:${line}`, line, speaker: "보라", date, text: "" });
		const pool = [mk("a.md", 1, "2024.01.01"), mk("a.md", 3, "2024.01.01"), mk("a.md", 5, "2024.01.02"), mk("b.md", 1, "2024.02.01"), mk("b.md", 3, "2024.02.01")];
		const ord = (at: any) => orderReplies(pool, at).map((m) => m.id).join(",");
		check("답장 고르기: 답장을 다는 메시지는 빼고 바로 앞부터 가까운 순, 그다음 뒤", ord({ path: "b.md", line: 3 }) === "b.md:1,a.md:5,a.md:3,a.md:1", ord({ path: "b.md", line: 3 }));
		check("답장 고르기: 커서가 메시지 사이면 위 메시지부터, 아래는 뒤에", ord({ path: "a.md", line: 4 }) === "a.md:3,a.md:1,a.md:5,b.md:1,b.md:3", ord({ path: "a.md", line: 4 }));
		check("답장 고르기: 자리가 없으면 최근 것부터", ord(null) === "b.md:3,b.md:1,a.md:5,a.md:3,a.md:1", ord(null));

		wr("톡/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["보라"] }));
		wr("톡/2024.01.06.md", "---\nchimaera-count: 2\n---\n보라: 내일 봐 ^k240106-001\n\n달: 응 ^k240106-002\n");
		wr("딴방/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["별"] }));
		wr("딴방/2024.02.01.md", "---\nchimaera-count: 1\n---\n별: 다른 방 ^k240201-001\n");
		wr("책갈피/딴방.md", "- [[2024.02.01#^k240201-001|딴방 말]]\n");
		check("인용 상자: 링크의 노트에 없으면(다시 나눔 등) 같은 채팅방에서 블록 ID로 찾음", JSON.stringify(await pl.quoteOf("[[2024#^k240105-001]]", "톡/2024.01.06.md")) === '{"speaker":"보라","text":"사과 먹을래"}' && JSON.stringify(await pl.quoteOf("[[#^k240105-002]]", "톡/2024.01.06.md")) === '{"speaker":"달","text":"좋아"}');
		check("인용 상자: 다른 채팅방 같은 블록 ID는 안 가져옴", (await pl.quoteOf("[[없는노트#^k240201-001]]", "톡/2024.01.06.md")) === null);
		const ri = await pl.replyItems("톡/2024.01.06.md", 5);
		const rt = ri.map((x: any) => replyItemText(x));
		check("답장 고르기: 답장을 다는 메시지 바로 앞부터 가까운 순, 책갈피 넣은 메시지는 이름이 붙음", JSON.stringify(rt) === JSON.stringify(["보라 · 24.01.06 · 내일 봐", "2024.01.05 · 음식 · 달 · 24.01.05 · 좋아", "사과 · 음식 · 보라 · 24.01.05 · 사과 먹을래", "보라 · 24.01.07 · 밥", "달 · 24.01.07 · 먹자"]), JSON.stringify(rt));
		const fromMenu = (await pl.replyItems("톡/2024.01.07.md", 6)).map((x: any) => x.id);
		check("말풍선 메뉴 자리(메시지 첫 줄): 그 메시지 빼고 같은 노트 바로 앞 → 앞 노트 끝부터", JSON.stringify(fromMenu) === JSON.stringify(["k240107-001", "k240106-002", "k240106-001", "k240105-002", "k240105-001"]), JSON.stringify(fromMenu));
		const firstOfNote = (await pl.replyItems("톡/2024.01.06.md", 3)).map((x: any) => x.id);
		check("노트 첫 메시지에 답장: 앞 날 노트 마지막 메시지부터", firstOfNote[0] === "k240105-002" && firstOfNote[1] === "k240105-001", JSON.stringify(firstOfNote));
		const live = "---\nchimaera-count: 2\n---\n보라: 밥 ^k240107-001\n\n새로 쓴 줄\n\n\n달: 먹자 ^k240107-002\n\n";
		const atCursor = (await pl.replyItems("톡/2024.01.07.md", 10, live)).map((x: any) => x.id);
		const kw = (q: string, at: any[]) => filterInOrder(at, q, replyItemHay, replyItemText).map((x: any) => x.item.id);
		const near = await pl.replyItems("톡/2024.01.07.md", 6);
		check("키워드로 찾아도 가까운 메시지부터 (보라 → 1월 7일 밥, 6일, 5일 순)", JSON.stringify(kw("보라", near)) === JSON.stringify(["k240107-001", "k240106-001", "k240105-001"]), JSON.stringify(kw("보라", near)));
		check("키워드: 키메라 검색처럼 낱말이 다 들어야, 낱말 안 띄어쓰기는 무시, 띄엄띄엄은 안 걸림", JSON.stringify(kw("달 좋", near)) === '["k240105-002"]' && JSON.stringify(kw("사과먹을", near)) === '["k240105-001"]' && kw("내봐", near).length === 0, JSON.stringify([kw("달 좋", near), kw("사과먹을", near), kw("내봐", near)]));
		check("키워드: 책갈피 이름·날짜로도", JSON.stringify(kw("사과 음식", near)) === '["k240105-001"]' && JSON.stringify(kw("24.01.06", near)) === '["k240106-002","k240106-001"]', JSON.stringify([kw("사과 음식", near), kw("24.01.06", near)]));
		const lit = filterInOrder(near, "사과먹", replyItemHay, replyItemText)[0];
		check("키워드: 보이는 줄에서 맞은 자리 칠하기", !!lit && replyItemText(lit.item).slice(lit.match.matches[0][0], lit.match.matches[0][1]).replace(/\s/g, "") === "사과먹", JSON.stringify(lit?.match));
		check("편집 화면: 저장 전 글로 커서 바로 앞 메시지부터", atCursor[0] === "k240107-002" && atCursor[1] === "k240107-001", JSON.stringify(atCursor));
		check("답장 고르기: 다른 채팅방 것은 안 나옴", !rt.some((t: string) => t.includes("다른 방") || t.includes("딴방")));
	}

	// ── 사람마다 말풍선 색 (3.1.0)
	console.log("사람마다 말풍선 색");
	{
		const fake = () => { const v: Record<string, string> = {}; return { v, el: { style: { setProperty: (k: string, x: string) => { v[k] = x; } } } as any }; };
		const a = fake();
		paintSpeaker(a.el, { 달: "#ffeb33" }, "달");
		check("정한 사람: 내 말·상대 말 색 둘 다 그 색, 글자색은 밝기에 맞춤", a.v["--chimaera-other-bg"] === "#ffeb33" && a.v["--chimaera-mine-bg"] === "#ffeb33" && a.v["--chimaera-other-fg"] === "#1e1e1e", JSON.stringify(a.v));
		const b = fake();
		paintSpeaker(b.el, { 달: "#ffeb33" }, "보라");
		paintSpeaker(b.el, { 달: "#ffeb33" }, null);
		paintSpeaker(b.el, undefined, "달");
		check("정하지 않은 사람·이름 없는 줄은 안 건드림", Object.keys(b.v).length === 0, JSON.stringify(b.v));
		const c = fake();
		paintColors(c.el, "#202020", "");
		check("빈 색은 건너뜀, 어두운 색엔 흰 글자", c.v["--chimaera-mine-fg"] === "#ffffff" && !("--chimaera-other-bg" in c.v), JSON.stringify(c.v));
		check("미믹 카톡 변수도 같이 (테마 CSS가 쓰는 --mk-*, 테두리 선 색 포함)", c.v["--mk-mine"] === "#202020" && c.v["--mk-mine-text"] === "#ffffff" && c.v["--mk-mine-line"] === "#202020" && !("--mk-other" in c.v) && !("--mk-line" in c.v));
		freshVault();
		const pl: any = new (Chimaera as any)(new App(V));
		pl.data = { bubbleSpeakerColors: ["잘못"] };
		await pl.onload();
		check("설정에 잘못 들어간 값은 비움", JSON.stringify(pl.settings.bubbleSpeakerColors) === "{}", JSON.stringify(pl.settings.bubbleSpeakerColors));
		pl.settings.bubbleSpeakerColors = { 보라: "#112233" };
		check("말풍선·예시에 색이 넘어감", pl.bubbleOptions()?.speakerColors?.["보라"] === "#112233" || !pl.settings.bubbleEnabled);
	}

	// ── 미믹 테마 불러오기 (3.1.0)
	console.log("미믹 테마 불러오기");
	{
		check("색 값: #rgb는 늘리고, 색이 아닌 값은 버림", hexColor("#ABC") === "#aabbcc" && hexColor(" #FEE500 ") === "#fee500" && hexColor("red") === "" && hexColor(3) === "");
		check("빈 색은 미믹 기본색, 시스템 모드는 지금 화면 따라", JSON.stringify(kakaoColors({ mode: "system", mine: "#123456" }, true)) === JSON.stringify({ bg: MIMIC_KAKAO.dark.bg, mine: "#123456", other: MIMIC_KAKAO.dark.other })
			&& kakaoColors({ mode: "light" }, true).other === "#ffffff" && kakaoColors(null, false).bg === "#bacee0");
		check("미믹에서 배경 투명이면 배경색 없음", kakaoColors({ mode: "light", transparent: true, bg: "#123456" }, false).bg === "" && kakaoColors({ transparent: true }, false).mine === "#fee500");
		const theme = `// 손으로 고친 테마\n{ "type": "mimic-theme", "name": "봄", "skins": { "kakao": { "mode": "dark", "mine": "#000000" }, "memo": { "mode": "light", "bg": "#ffeeee", "mine": "#ff88aa", "memo": "#abcdef", }, } }`;
		check("테마 파일: 주석·끝 쉼표 읽고 메모장 겉모양을 먼저", JSON.stringify(readMimicTheme(theme, "mimic-themes/봄.json")) === '{"name":"봄","look":{"mode":"light","bg":"#ffeeee","mine":"#ff88aa","memo":"#abcdef"}}');
		check("메모장 겉모양이 없으면 카톡 겉모양", JSON.stringify(readMimicTheme('{"type":"mimic-theme","name":"카","skins":{"kakao":{"mode":"dark"},"eta":{}}}', "a.json")) === '{"name":"카","look":{"mode":"dark"}}'
			&& pickMimicLook({ memo: [], kakao: { a: 1 } })?.a === 1 && pickMimicLook(null) === null);
		check("둘 다 없는 테마·미믹 파일 아닌 것은 null", readMimicTheme('{"type":"mimic-theme","skins":{"eta":{}}}', "a.json") === null && readMimicTheme('{"skins":{"memo":{}}}', "a.json") === null && readMimicTheme("{", "a.json") === null);
		check("테마 폴더 바로 안 .json만", isMimicThemePath("mimic-themes/봄.json") && !isMimicThemePath("mimic-themes/내보내기/봄.json") && !isMimicThemePath("다른/봄.json"));
		freshVault();
		wr("mimic-themes/봄.json", theme);
		wr("mimic-themes/내보내기/묶음.json", theme);
		wr("mimic-themes/에타만.json", '{"type":"mimic-theme","name":"에타","skins":{"eta":{}}}');
		const pl = await plugin();
		(pl.app as any).plugins = { plugins: { "mimic-style": { settings: { skins: { kakao: { look: { mode: "dark", other: "#334455" } }, memo: { look: { mode: "light", other: "#556677" } } } } } } };
		let looks = await pl.mimicLooks();
		check("테마 목록: 키메라 기본, 미믹 기본 라이트·다크, 미믹 메모장 탭, 테마 파일", JSON.stringify(looks.map((l: any) => l.label)) === JSON.stringify(["키메라 기본 (옵시디언 테마 색)", "미믹 기본 (라이트)", "미믹 기본 (다크)", "미믹 메모장 탭에서 지금 쓰는 겉모양", "테마: 봄"]) && looks[3].look.other === "#556677", JSON.stringify(looks.map((l: any) => l.label)));
		(pl.app as any).plugins.plugins["mimic-style"].settings.skins.memo = undefined;
		looks = await pl.mimicLooks();
		check("미믹 메모장 탭 값이 없으면 카톡 탭", looks[3].label === "미믹 카톡 탭에서 지금 쓰는 겉모양" && looks[3].look.other === "#334455");
		pl.settings.bubbleSpeakerColors = { 달: "#000000" };
		await pl.useMimicLook(looks[4].id, looks[4].label, looks[4].look);
		const s = pl.settings;
		check("테마를 고르면 색·모드가 바뀌고 사람마다 색은 그대로", s.bubbleMineColor === "#ff88aa" && s.bubbleOtherColor === "" && s.bubbleBgColor === "#ffeeee" && s.bubbleLook.mode === "light" && s.bubbleLook.theme === "mimic-themes/봄.json" && s.bubbleSpeakerColors["달"] === "#000000" && pl.data.bubbleBgColor === "#ffeeee", JSON.stringify(s.bubbleLook));
		check("상자에는 고른 색만 칠함 (나머지는 CSS, 카톡 모드의 배경색은 body로)", JSON.stringify(pl.chatColors()) === JSON.stringify({ bg: "", mine: "#ff88aa", other: "" }) && pl.bubbleOptions()?.otherColor === "", JSON.stringify(pl.chatColors()));
		(pl.app as any).plugins = undefined;
		check("미믹이 없어도 기본 테마·테마 파일은 나옴", (await pl.mimicLooks()).length === 4);
	}

	// ── 테마 탭 (3.1.0)
	console.log("테마 탭");
	{
		check("저장된 값이 이상하면 기본값", JSON.stringify(cleanLook({ mode: "보라", bubble: 3, css: 1, transparent: "yes" })) === JSON.stringify(DEFAULT_LOOK) && cleanLook({ mode: "dark", bubble: "outline" }).bubble === "outline");
		check("모드가 비면 옵시디언 테마 색, 아니면 미믹 메모장 기본색 (시스템은 지금 화면 따라)", lookPalette("", true) === null && lookPalette("system", true)?.bg === "#1f1f1f" && lookPalette("system", false)?.bg === "#f4f1ea" && lookPalette("dark", false)?.other === "#333335" && lookPalette("light", true) === MIMIC_MEMO.light);
		check("말풍선 모양 셋: 채움·테두리만·접힌 네모, 미믹 메모장의 둥근 모양은 채움", cleanLook({ bubble: "folded" }).bubble === "folded" && cleanLook({ bubble: "round" }).bubble === "fill"
			&& lookFromMimic({ bubble: "folded" }, true, "").look.bubble === "folded" && lookFromMimic({ bubble: "round" }, true, "").look.bubble === "fill" && lookFromMimic({ bubble: "outline" }, true, "").look.bubble === "outline");
		check("미믹 접힌 네모 표시도 키메라 이름으로", mapSelector("&.is-folded .mimic-memo-bubble") === `body ${chatRoot("g", ".chimaera-folded")} .chimaera-bubble`);
		const none = { bg: "", mine: "", other: "" };
		check("고른 색만, 배경 없음·카톡 모드면 상자 배경색은 비움", JSON.stringify(lookColors({ ...DEFAULT_LOOK, mode: "light" }, { ...none, mine: "#123456", bg: "#abcdef" })) === JSON.stringify({ bg: "", mine: "#123456", other: "" })
			&& lookColors(DEFAULT_LOOK, { ...none, bg: "#abcdef" }).bg === "#abcdef" && lookColors({ ...DEFAULT_LOOK, transparent: true }, { ...none, bg: "#abcdef" }).bg === ""
			&& JSON.stringify(lookColors(DEFAULT_LOOK, none)) === JSON.stringify(none));
		const m = lookFromMimic({ mode: "system", font: "@mimic", bubble: "outline", transparent: true, css: "x", scale: 142, mine: "#ABC", bg: "red" }, true, "name:옛 글꼴");
		check("미믹 겉모양 옮기기: 배율은 70~130에 5 단위, 색이 아닌 값은 버림", m.scale === 130 && m.look.font === "@mimic" && m.look.bubble === "outline" && m.look.transparent && m.colors.mine === "#aabbcc" && m.colors.bg === "" && lookFromMimic({ scale: 62 }, true, "").scale === 70 && lookFromMimic({}, true, "").scale === null);
		check("글꼴을 가져오지 않으면 지금 글꼴 그대로, 이상한 글꼴 값은 옵시디언 글꼴로", lookFromMimic({ font: "@mimic" }, false, "name:옛 글꼴").look.font === "name:옛 글꼴" && lookFromMimic({ font: "javascript:" }, true, "x").look.font === "" && lookFromMimic(null, true, "").look.mode === "system");
		check("글꼴 CSS", fontCss("") === "" && fontCss("@mimic").includes("Malgun Gothic") && fontCss('name:Nanum"; }') === '"Nanum ", var(--font-text, sans-serif)' && fontCss("file:fonts/a.ttf").startsWith('"chimaera-f-') && fontCss("name:  ") === "");
		const R = CHAT_ROOT;
		check("미믹 카톡 이름을 키메라 이름으로", mapSelector(".mimic-kakao-row.is-mine .mimic-kakao-bubble") === `body ${R} .chimaera-msg.is-mine .chimaera-bubble`
			&& mapSelector(".mimic-block .mimic-kakao .mimic-kakao-bubble") === `body ${R} .chimaera-bubble`
			&& mapSelector("&.is-dark:not(.is-light) .mimic-kakao") === `body ${chatRoot("g", ".chimaera-is-dark:not(.chimaera-is-light)")}`
			&& mapSelector("&.is-outline .mimic-kakao-row.is-other .mimic-kakao-bubble") === `body ${chatRoot("g", ".chimaera-outline")} .chimaera-msg.is-other .chimaera-bubble`
			&& mapSelector(".theme-dark & .mimic-kakao-name") === `body.theme-dark ${R} .chimaera-msg-name`
			&& mapSelector(".chimaera-chat > .chimaera-msg") === `body ${R} > .chimaera-msg`, mapSelector(".mimic-block .mimic-kakao .mimic-kakao-bubble"));
		check("미믹 날짜 칩(날짜 칸 안의 span)은 키메라 날짜 칸 자체로, 첫 말 줄은 이어진 말이 아닌 줄로",
			mapSelector(".mimic-kakao-date span") === `body ${R} :is(.chimaera-chat-day, .chimaera-chat-month)` && mapSelector(".mimic-kakao-row.is-first .mimic-kakao-bubble") === `body ${R} .chimaera-msg:not(.is-follow) .chimaera-bubble`);
		check("미믹 메모장 이름도 키메라 이름으로, 둥근 모양 표시도", mapSelector(".mimic-block-memo .mimic-memo-row.is-mine .mimic-memo-bubble") === `body ${R} .chimaera-msg.is-mine .chimaera-bubble`
			&& mapSelector("&.is-round .mimic-memo .mimic-memo-name") === `body ${chatRoot("g", ".chimaera-round")} .chimaera-msg-name`
			&& mapSelector(".mimic-memo-date span") === `body ${R} :is(.chimaera-chat-day, .chimaera-chat-month)`
			&& mapSelector(".mimic-memo-row.is-first .mimic-memo-bubble") === `body ${R} .chimaera-msg:not(.is-follow) .chimaera-bubble`, mapSelector("&.is-round .mimic-memo .mimic-memo-name"));
		check("메모 상자는 키메라에 없어서 그대로 (아무 데도 안 먹음)", mapSelector(".mimic-memo-note") === `body ${R} .mimic-memo-note` && (mimicCssToChimaera(".mimic-memo { --mm-mine: #f00; }") ?? "").includes(`body ${R} { --mm-mine: #f00; }`));
		check("사람마다 꾸미기·키메라에 없는 것", mapSelector('[data-name="외계인"] .mimic-kakao-bubble') === `body ${R} [data-name="외계인"] .chimaera-bubble` && mapSelector(".mimic-kakao-avatar") === `body ${R} .mimic-kakao-avatar`);
		const tr = mimicCssToChimaera(`.mimic-kakao { --mk-mine: #f00; background-image: none; }\n.mimic-kakao-date span, .mimic-kakao-notice span { padding: 0; }\n@media (max-width: 400px) { .mimic-kakao-bubble { font-size: 12px; } }\n--mk-name: red;`) ?? "";
		check("규칙마다: 여러 선택자, @media 안쪽, 맨 바깥 선언", tr.includes(`body ${R} { --mk-mine: #f00; background-image: none; }`) && tr.includes(`body ${R} :is(.chimaera-chat-day, .chimaera-chat-month),\nbody ${R} .mimic-kakao-notice span {`) && tr.includes(`@media (max-width: 400px) {\nbody ${R} .chimaera-bubble {`) && tr.includes(`body ${R} { --mk-name: red; }`), tr);
		// 미믹 테마는 규칙 앞에 설명 주석을 다는데, 주석 속 쉼표에서 선택자가 잘려 말풍선 규칙이 통째로 안 먹었음
		const cm = mimicCssToChimaera(`/* ── 둥근: 찢긴 종이, 바랜 두루마리 ── */\n&.is-round .mimic-memo-bubble { border-radius: 0; }\n@media (min-width: 1px) { /* 테두리, 선 */ &.is-outline .mimic-memo-bubble::after { inset: 0; } }\n.mimic-memo-name, /* 이름, 날짜 */ .mimic-memo-date span { color: red; }\n[data-name="/* 이름, 그대로 */"] .mimic-memo-bubble { color: blue; }`) ?? "";
		check("규칙 앞·선택자 사이 주석은 빼고 옮김 (주석 속 쉼표에서 안 잘림)",
			cm.includes(`${mapSelector("&.is-round .mimic-memo-bubble")} { border-radius: 0; }`)
			&& cm.includes(`${mapSelector("&.is-outline .mimic-memo-bubble::after")} { inset: 0; }`)
			&& cm.includes(`${mapSelector(".mimic-memo-name")},\n${mapSelector(".mimic-memo-date span")} { color: red; }`)
			&& cm.includes(`${mapSelector('[data-name="/* 이름, 그대로 */"] .mimic-memo-bubble')} { color: blue; }`), cm);
		{
			// 미믹 테마처럼 생긴 CSS 전체: 옮긴 선택자마다 짤 바탕은 한 번만, 주석 찌꺼기 없이
			const theme = `&.mimic-block.is-dark .mimic-memo {\n  --mm-mine: #6d4b80; /* 내 말, 보라 */\n}\n/* 말풍선: 색 한 가지 */\n.mimic-memo-bubble { background-image: none; }\n\n/* ── 둥근(기본): 찢긴 종이 말풍선, 위아래가 찢긴 두루마리 ── */\n&.is-round .mimic-memo-bubble { border: 0 solid transparent; }\n&.is-round .mimic-memo-row.is-mine .mimic-memo-bubble { border-image-source: none; }\n/* ── 테두리: 찢긴 종이 테두리, 선으로 그린 두루마리 ── */\n&.is-outline .mimic-memo-bubble::after { content: ""; position: absolute; inset: 0; }\n/* ── 각진 네모: 안 찢어진 종이, 클립 ── */\n&.is-folded .mimic-memo-bubble { clip-path: none; }`;
			const out = mimicCssToChimaera(theme) ?? "";
			const sels = [...out.matchAll(/^([^{}]+)\{/gm)].flatMap((m) => m[1].split(",\n"));
			const bad = sels.filter((x) => (x.match(/markdown-preview-view:has/g) ?? []).length !== 1 || x.includes("/*") || x.includes("*/"));
			check("테마 CSS 전체: 선택자마다 짤 바탕 하나, 주석 없음", sels.length === 6 && !bad.length, bad.join("\n") || out);
		}
		check("말풍선은 미믹처럼 position: relative (테마의 ::after가 말풍선에 맞춰짐)", /\n\.chimaera-bubble \{[^}]*position: relative;/.test(fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8")));
		check("추가 CSS가 비면 빈 값", scopeChatCss("  ") === "" && scopeChatCss("/* 메모 */") === "");
		check("괄호가 안 맞거나 @import가 있으면 안 씀", scopeChatCss("} body { color: red") === null && scopeChatCss(".a {") === null && scopeChatCss('@import url("x.css");') === null && scopeChatCss('.a::before { content: "}" }') !== null);
		freshVault();
		wr("fonts/나눔.ttf", "x");
		wr("fonts/읽기.txt", "x");
		const pl = await plugin();
		check("기본: 키메라 처음 겉모양, 테마 글꼴 가져오기 켬", JSON.stringify(pl.settings.bubbleLook) === JSON.stringify(DEFAULT_LOOK) && pl.settings.bubbleThemeFont === true && pl.lookCss().css === "");
		check("fonts 폴더의 글꼴 파일만", JSON.stringify(pl.fontFiles().map((f: any) => f.path)) === '["fonts/나눔.ttf"]');
		pl.settings.bubbleLook = { ...DEFAULT_LOOK, font: "file:fonts/나눔.ttf", css: ".mimic-kakao-bubble { padding: 2px }" };
		const st = pl.lookCss();
		check("글꼴 파일·글꼴·추가 CSS가 한 덩어리로", st.css.includes("@font-face") && st.css.includes("app://local/fonts/") && st.css.includes(`${lookHost("g")} { font-family: \"chimaera-f-`) && st.css.includes(".chimaera-bubble { padding: 2px }") && st.css.includes(CHAT_ROOT) && !st.badCss, st.css);
		pl.settings.bubbleLook.font = "file:fonts/없음.ttf";
		pl.settings.bubbleLook.css = ".a {";
		check("없는 글꼴 파일은 @font-face 없이, 괄호가 안 맞는 CSS는 빼고 알림", !pl.lookCss().css.includes("@font-face") && pl.lookCss().badCss);
		pl.settings.bubbleThemeFont = false;
		pl.settings.bubbleLook.font = "name:내 글꼴";
		await pl.useMimicLook("default:dark", "미믹 기본 (다크)", { mode: "dark" });
		check("글꼴 가져오기를 끄면 테마를 골라도 글꼴 그대로", pl.settings.bubbleLook.font === "name:내 글꼴" && pl.settings.bubbleLook.mode === "dark" && pl.settings.bubbleLook.css === "");
		pl.settings.bubbleMineColor = "#111111";
		pl.settings.bubbleFontScale = 120;
		pl.settings.bubbleThemeFont = true;
		await pl.useMimicLook("chimaera", "키메라 기본", null);
		check("키메라 기본: 색·모드·글꼴·크기를 처음대로", JSON.stringify(pl.settings.bubbleLook) === JSON.stringify({ ...DEFAULT_LOOK, theme: "chimaera" }) && pl.settings.bubbleMineColor === "" && pl.settings.bubbleFontScale === 100 && JSON.stringify(pl.chatColors()) === JSON.stringify({ bg: "", mine: "", other: "" }));
	}

	// ── 내 테마
	console.log("내 테마");
	{
		const item = (name: string, mine = "#111111") => ({ name, look: { ...DEFAULT_LOOK }, colors: { bg: "", mine, other: "" }, scale: 100 });
		const cl = cleanSavedLooks([{ name: " 봄 ", look: { mode: "dark", theme: "x" }, colors: { mine: "#ABC", bg: "red" }, scale: 142 }, { name: "봄" }, { name: "" }, 3, null, { name: "여름" }]);
		check("저장된 내 테마 정리: 이름 다듬기, 빈 이름·겹친 이름은 버림, 색·크기 바로잡기", cl.length === 2 && cl[0].name === "봄" && cl[0].look.mode === "dark" && cl[0].look.theme === "" && cl[0].colors.mine === "#aabbcc" && cl[0].colors.bg === "" && cl[0].scale === 130 && cl[1].scale === 100 && cleanSavedLooks("x").length === 0, JSON.stringify(cl));
		const two = putSavedLook([item("가")], item("나"));
		const over = putSavedLook(two, item("가", "#222222"));
		check("같은 이름은 그 자리에서 덮어쓰고 새 이름은 끝에", JSON.stringify(two.map((x) => x.name)) === '["가","나"]' && JSON.stringify(over.map((x) => x.name)) === '["가","나"]' && over[0].colors.mine === "#222222");
		check("이름 바꾸기: 빈 이름·이미 있는 이름·없는 테마는 안 됨", renameSavedLook(two, "가", "나") === null && renameSavedLook(two, "가", "  ") === null && renameSavedLook(two, "없음", "다") === null && renameSavedLook(two, "가", " 다 ")?.[0].name === "다" && renameSavedLook(two, "가", "가") === two);
		check("지우기", JSON.stringify(dropSavedLook(two, "가").map((x) => x.name)) === '["나"]');

		freshVault();
		const pl = await plugin();
		const s = pl.settings;
		check("처음엔 내 테마 없음", Array.isArray(s.savedLooks) && s.savedLooks.length === 0);
		s.bubbleLook = { ...DEFAULT_LOOK, mode: "dark", font: "name:나눔", css: ".a { color: red }" };
		s.bubbleMineColor = "#123456";
		s.bubbleBgColor = "#abcdef";
		s.bubbleFontScale = 115;
		s.bubbleSpeakerColors = { 달: "#000000" };
		await pl.saveLook(" 밤 ");
		check("지금 모양 저장: 모드·글꼴·색·크기·CSS, 사람마다 색은 빼고, 테마 칸은 그 테마로", s.savedLooks.length === 1 && s.savedLooks[0].name === "밤" && s.savedLooks[0].look.font === "name:나눔" && s.savedLooks[0].colors.mine === "#123456" && s.savedLooks[0].scale === 115 && !("bubbleSpeakerColors" in s.savedLooks[0]) && s.bubbleLook.theme === "saved:밤" && pl.data.savedLooks.length === 1, JSON.stringify(s.savedLooks));
		await pl.useMimicLook("default:light", "미믹 기본 (라이트)", { mode: "light" });
		check("저장된 테마를 입은 채로 다른 테마를 고르면 직전 사용자 설정은 안 생김", s.savedLooks.length === 1 && s.bubbleLook.mode === "light");
		s.bubbleThemeFont = false;
		await pl.useMimicLook("saved:밤", "내 테마: 밤", null);
		check("내 테마를 고르면 저장한 값 그대로 (글꼴 가져오기를 꺼도 글꼴까지), 사람마다 색은 그대로", s.bubbleLook.mode === "dark" && s.bubbleLook.font === "name:나눔" && s.bubbleLook.css === ".a { color: red }" && s.bubbleMineColor === "#123456" && s.bubbleOtherColor === "" && s.bubbleBgColor === "#abcdef" && s.bubbleFontScale === 115 && s.bubbleLook.theme === "saved:밤" && s.bubbleSpeakerColors["달"] === "#000000");
		// 칸을 직접 고치면 사용자 설정
		s.bubbleLook.theme = "";
		s.bubbleOtherColor = "#654321";
		await pl.useMimicLook("chimaera", "키메라 기본", null);
		const last = s.savedLooks.find((x: any) => x.name === LAST_CUSTOM);
		check("저장하지 않은 사용자 설정은 다른 테마를 고를 때 '직전 사용자 설정'으로 남음", !!last && last.colors.other === "#654321" && last.look.mode === "dark" && s.bubbleOtherColor === "" && s.bubbleLook.theme === "chimaera");
		await pl.useMimicLook("saved:" + LAST_CUSTOM, "내 테마: " + LAST_CUSTOM, null);
		check("직전 사용자 설정으로 되돌리기", s.bubbleOtherColor === "#654321" && s.bubbleLook.mode === "dark" && s.savedLooks.length === 2);
		s.bubbleLook.theme = "";
		s.bubbleMineColor = "#999999";
		await pl.useMimicLook("saved:" + LAST_CUSTOM, "내 테마: " + LAST_CUSTOM, null);
		check("직전 사용자 설정을 고를 때도 덮어쓰기 전 값으로 돌아감 (둘이 맞바뀜)", s.bubbleMineColor === "#123456" && s.savedLooks.find((x: any) => x.name === LAST_CUSTOM)?.colors.mine === "#999999");
		s.bubbleLook = { ...DEFAULT_LOOK };
		s.bubbleMineColor = s.bubbleOtherColor = s.bubbleBgColor = "";
		s.bubbleFontScale = 100;
		const before = JSON.stringify(s.savedLooks);
		await pl.useMimicLook("default:dark", "미믹 기본 (다크)", { mode: "dark" });
		check("처음 겉모양 그대로면 남기지 않음", JSON.stringify(s.savedLooks) === before);
		await pl.useMimicLook("saved:없음", "x", null);
		check("없는 내 테마는 아무것도 안 바꿈", s.bubbleLook.mode === "dark" && s.bubbleLook.theme === "default:dark");
		await pl.useMimicLook("saved:밤", "내 테마: 밤", null);
		check("이름 바꾸기: 겹치는 이름은 안 됨", (await pl.renameLook("밤", LAST_CUSTOM)) === false && s.bubbleLook.theme === "saved:밤");
		check("이름 바꾸기: 입고 있던 테마면 테마 칸도 따라감", (await pl.renameLook("밤", "새벽")) === true && s.bubbleLook.theme === "saved:새벽" && s.savedLooks.some((x: any) => x.name === "새벽"));
		await pl.deleteLook("새벽");
		check("지우기: 지금 모양은 그대로, 테마 칸은 사용자 설정", !s.savedLooks.some((x: any) => x.name === "새벽") && s.bubbleLook.theme === "" && s.bubbleMineColor === "#123456");
		const pl2: any = new (Chimaera as any)(new App(V));
		pl2.data = { savedLooks: [{ name: "a", look: "x" }, { name: "a" }] };
		await pl2.onload();
		check("불러올 때 이상한 값 정리", pl2.settings.savedLooks.length === 1 && pl2.settings.savedLooks[0].look.mode === "");
	}

	// ── 최근 검색어 (3.1.0)
	console.log("최근 검색어");
	{
		const seven = ["7", "6", "5", "4", "3", "2", "1"];
		check("새 검색어는 맨 앞, 8번째가 들어오면 가장 오래된 것을 뺌", JSON.stringify(pushHistory(seven, "8", 7)) === JSON.stringify(["8", "7", "6", "5", "4", "3", "2"]));
		check("같은 말은 앞으로 옮기기만, 띄어쓰기 여러 칸은 한 칸으로", JSON.stringify(pushHistory(["사과", "감자"], "  감자 ", 7)) === JSON.stringify(["감자", "사과"]) && pushHistory([], "사과   감자", 7)[0] === "사과 감자");
		check("빈 말은 안 넣음", JSON.stringify(pushHistory(["사과"], "  ", 7)) === '["사과"]');
		freshVault();
		const pl = await plugin();
		const app = pl.app as any;
		check("기본: 켜짐, 7개", pl.settings.searchHistory === true && pl.settings.searchHistoryMax === 7);
		for (let i = 1; i <= 9; i++) pl.addSearchHistory(`말${i}`);
		check("앱 저장소에 7개까지 (볼트 설정에는 안 남음)", JSON.stringify(pl.searchHistory()) === JSON.stringify(["말9", "말8", "말7", "말6", "말5", "말4", "말3"]) && Array.isArray(app.loadLocalStorage("chimaera-search-history")) && !JSON.stringify(pl.data ?? {}).includes("말9"));
		pl.removeSearchHistory("말8");
		check("하나 지우기", !pl.searchHistory().includes("말8") && pl.searchHistory().length === 6);
		pl.settings.searchHistoryMax = 3;
		check("개수를 줄이면 그만큼만 보임", pl.searchHistory().length === 3 && pl.searchHistory()[0] === "말9");
		pl.settings.searchHistory = false;
		pl.addSearchHistory("꺼짐");
		check("끄면 안 보이고 안 남김", pl.searchHistory().length === 0 && !JSON.stringify(app.loadLocalStorage("chimaera-search-history")).includes("꺼짐"));
		pl.settings.searchHistory = true;
		pl.clearSearchHistory();
		check("모두 지우기", pl.searchHistory().length === 0 && app.loadLocalStorage("chimaera-search-history") === null);
	}

	// ── 기간 검색·날짜로 검색 (3.1.0)
	console.log("기간 검색·날짜로 검색");
	{
		freshVault();
		const pl = await plugin();
		pl.settings.chatNames = ["보라", "달", "유삐"];
		const conf = pl.defaultRoomConf();
		wr("방A/키메라 채팅방.md", roomText({ ...conf, names: ["보라방"] }));
		wr("방B/키메라 채팅방.md", roomText({ ...conf, names: [] }));
		wr("방A/2024/2024.01.md", buildPeriodFile(groupByDay([
			{ year: 2024, month: 1, day: 5, sender: "보라", content: "사과" },
			{ year: 2024, month: 1, day: 5, sender: "달", content: "좋아" },
			{ year: 2024, month: 1, day: 9, sender: "보라", content: "구일" },
		]), { showNames: true, nameMap: new Map(), speakers: new Set() }, "month")!);
		wr("방B/2024/2024.01/2024.01.05.md", buildDayFile(groupByDay([{ year: 2024, month: 1, day: 5, sender: "유삐", content: "비 오네" }])[0], { showNames: true, nameMap: new Map(), speakers: new Set() })!);
		const all = () => true;
		const range = await pl.chatIndex.search({ text: "", speaker: "", others: false, from: "2024.01.05", to: "2024.01.05", inScope: all });
		check("찾을 말 없이 기간만: 그 기간 메시지 전부", range.length === 3 && range.every((h: any) => h.date === "2024.01.05"), JSON.stringify(range.map((h: any) => [h.date, h.text])));
		check("찾을 말도 기간도 없으면 아무것도 안 찾음", (await pl.chatIndex.search({ text: "", speaker: "", others: false, from: "", to: "", inScope: all })).length === 0);
		const d5 = await pl.chatIndex.dayStarts("2024.01.05", all);
		check("날짜로 검색: 채팅방마다 그날 첫 메시지", d5.date === "2024.01.05" && d5.hits.length === 2 && d5.hits[0].text === "사과" && d5.hits[1].text === "비 오네", JSON.stringify(d5.hits.map((h: any) => [h.path, h.text])));
		check("데려갈 줄은 그 메시지 첫 줄", rd(d5.hits[0].path).split("\n")[d5.hits[0].line].includes("보라: 사과"), String(d5.hits[0].line));
		const d7 = await pl.chatIndex.dayStarts("2024.01.07", all);
		check("대화 없는 날은 가장 가까운 다음 날", d7.date === "2024.01.09" && d7.hits.length === 1 && d7.hits[0].text === "구일");
		const d20 = await pl.chatIndex.dayStarts("2024.01.20", all);
		check("뒤로 대화가 없으면 가장 가까운 앞 날", d20.date === "2024.01.09");
		const none = await pl.chatIndex.dayStarts("2024.01.05", () => false);
		check("찾을 곳에 카톡 노트가 없으면 빈 결과", none.date === "" && none.hits.length === 0);
		const labels = await pl.roomLabels(d5.hits.map((h: any) => h.path));
		check("채팅방 이름 (없으면 채팅방 폴더 이름)", labels.get(d5.hits[0].path) === "보라방" && labels.get(d5.hits[1].path) === "방B", JSON.stringify([...labels]));
		// 이름 없이 쓴 답장은 내 말: 검색 결과 화자도 내 이름
		pl.settings.bubbleMyName = "보라";
		const bPath = "방B/2024/2024.01/2024.01.05.md";
		const bId = /\^(k240105-\d+)/.exec(rd(bPath))![1];
		wr(bPath, rd(bPath).replace(/\n*$/, "") + `\n\n[[2024.01.05#^${bId}]]\n나도 우산 없어\n`);
		const mine = await pl.chatIndex.search({ text: "우산", speaker: "보라", others: false, from: "", to: "", inScope: all });
		check("이름 없이 쓴 답장: 내 이름으로 찾아짐", mine.length === 1 && mine[0].speaker === "보라", JSON.stringify(mine.map((h: any) => [h.speaker, h.text])));
		const anyone = await pl.chatIndex.search({ text: "우산", speaker: "", others: false, from: "", to: "", inScope: all });
		check("이름 없이 쓴 답장: 화자 전체에서도 내 이름", anyone.length === 1 && anyone[0].speaker === "보라", JSON.stringify(anyone.map((h: any) => [h.speaker, h.text])));
		pl.settings.bubbleMyName = "";
		const noName = await pl.chatIndex.search({ text: "우산", speaker: "", others: false, from: "", to: "", inScope: all });
		check("내 이름을 안 정했으면 화자 없음", noName.length === 1 && noName[0].speaker === null, JSON.stringify(noName.map((h: any) => [h.speaker, h.text])));
	}

	// ── 메시지 단위 블록 (2.2.0)
	// ── 블록 링크로 데려가기: 긴 노트에서 늦게 그려져 자리가 밀려도 그 말풍선에 멈춤
	console.log("블록 링크로 데려가기");
	{
		check("블록 링크만 알아봄", blockIdOf("#^k240105-001") === "k240105-001" && blockIdOf("#제목") === null && blockIdOf(undefined) === null && blockIdOf("#^k1#^k2") === null);
		const calls: string[] = [];
		const proto: any = { setEphemeralState(this: any, st: any) { calls.push("원래:" + (st?.subpath ?? st?.line)); } };
		const undo = watchBlockLinks(proto, (v: any, id) => calls.push(`${v.name}:${id}`));
		const view = Object.create(proto);
		view.name = "보기";
		view.setEphemeralState({ subpath: "#^k240105-001" });
		view.setEphemeralState({ line: 7 });
		view.setEphemeralState({ subpath: "#제목" });
		check("옵시디언 동작을 먼저 하고 블록 링크일 때만 알림", calls.join(",") === "원래:#^k240105-001,보기:k240105-001,원래:7,원래:#제목", calls.join(","));
		undo();
		calls.length = 0;
		view.setEphemeralState({ subpath: "#^k240105-001" });
		check("끄면 원래대로", calls.join(",") === "원래:#^k240105-001", calls.join(","));
		check("감쌀 함수가 없으면 그대로", typeof watchBlockLinks({} as any, () => {}) === "function");

		// 가짜 화면: 말풍선 자리(top)를 바꿔 가며 흉내. 맞추면 가운데(300)로 가고, 위쪽이 늦게 그려지면 밀림
		const fakeRoot = () => {
			const ls = new Map<string, () => void>();
			return { ls, getBoundingClientRect: () => ({ top: 0 }), addEventListener: (t: string, f: () => void) => ls.set(t, f), removeEventListener: (t: string) => ls.delete(t) };
		};
		const queue: (() => void)[] = [];
		const wait = (fn: () => void) => queue.push(fn);
		const drain = (n = 50) => { while (queue.length && n-- > 0) queue.shift()!(); };
		{
			const root = fakeRoot();
			let top = 5000;
			let scrolls = 0;
			let step = 0;
			const el = { getBoundingClientRect: () => ({ top }), scrollIntoView: () => { scrolls++; top = 300; } };
			let done = 0;
			let nudged = 0;
			settleScroll(root, () => {
				step++;
				if (step < 3) return null; // 처음엔 아직 안 그려짐
				if (step === 5) top = 900; // 맞춘 뒤 위쪽이 그려져서 밀림
				return el;
			}, { wait, done: () => done++, nudge: () => nudged++ });
			drain();
			check("늦게 그려져 밀리면 다시 맞추고 멈춘 뒤 한 번 칠함", done === 1 && top === 300 && scrolls >= 2 && queue.length === 0 && root.ls.size === 0, JSON.stringify({ done, top, scrolls, step }));
		}
		{
			const root = fakeRoot();
			let top = 5000;
			const el = { getBoundingClientRect: () => ({ top }), scrollIntoView: () => { top = 300; } };
			let done = 0;
			let n = 0;
			settleScroll(root, () => { if (++n === 2) root.ls.get("wheel")!(); return el; }, { wait, done: () => done++ });
			drain();
			check("사용자가 스크롤하면 멈추고 칠하지 않음", done === 0 && queue.length === 0 && root.ls.size === 0);
		}
		{
			const root = fakeRoot();
			let nudged = 0;
			let done = 0;
			settleScroll(root, () => null, { wait, done: () => done++, nudge: () => nudged++, tries: 12 });
			drain();
			check("끝내 못 찾으면 그 줄로 몇 번 옮겨 보고 그만둠", done === 0 && nudged >= 2 && queue.length === 0);
		}
		const pl = await plugin();
		check("플러그인이 끌 때 되돌릴 함수를 남김", pl.cleanups.length >= 1);
	}

	console.log("메시지 단위 블록");
	{
		const opt = { showNames: true, nameMap: new Map<string, string>(), speakers: new Set<string>() };
		const msg = (sender: string, content: string): KakaoMessage => ({ year: 2024, month: 3, day: 9, sender, content });
		const [day] = groupByDay([msg("보라", "안녕"), msg("달", "첫 문단\n\n둘째 문단\n   \n셋째"), msg("유삐", "^ 꺾쇠")]);
		const body = splitFrontmatter(buildDayFile(day, opt)!).body;
		check("메시지 사이 빈 줄, 끝에 블록 ID, 안쪽 빈 줄은 ZWNJ",
			body === `보라: 안녕 ^k240309-001\n\n달: 첫 문단\n${GAP}\n둘째 문단\n${GAP}\n셋째 ^k240309-002\n\n유삐: \\^ 꺾쇠 ^k240309-003\n`, JSON.stringify(body));
		const filtered = splitFrontmatter(buildDayFile(day, { ...opt, speakers: new Set(["달", "유삐"]) })!).body;
		check("저장할 사람으로 걸러도 ID 순번은 원본 순서", filtered.startsWith("달: 첫 문단") && filtered.includes("^k240309-002") && filtered.includes("^k240309-003") && !filtered.includes("-001"), filtered);
		const nameless = splitFrontmatter(buildDayFile(groupByDay([msg("보라", "    들여 씀")])[0], { ...opt, showNames: false })!).body;
		check("이름 없이: 들여 쓴 첫 줄은 NBSP로 (코드 블록 안 되게)", nameless === `${NBSP.repeat(4)}들여 씀 ^k240309-001\n`, JSON.stringify(nameless));

		check("빈 줄 자리 글자는 JS 공백(\\s, trim)이 아님 (옵시디언이 문단을 안 끊음)", GAP.trim() === GAP && !/\s/.test(GAP) && NBSP.trim() === "");
		const trial = `---\nchimaera-count: 2\n---\n달: 첫 문단\n${NBSP}\n둘째 ^k240309-001\n\n보라: 응 ^k240309-002\n`;
		const fixed = toBlocks(trial, "2024.03.09", new Set(), new Set(["달", "보라"]));
		check("시험판 NBSP 빈 줄 자리는 업데이트하면 ZWNJ로", fixed === trial.replace(NBSP, GAP), JSON.stringify(fixed));
		check("시험판 NBSP 노트도 말풍선은 한 메시지로 읽음", parseChat(splitFrontmatter(trial).body.split("\n"), new Set(), new Set(["달", "보라"]))[1].kind === "cont");
		const lines = body.replace(/\n$/, "").split("\n");
		const c = parseChat(lines);
		check("줄 읽기: ID는 떼고 읽음", c[0].kind === "start" && c[0].text === "안녕" && c[0].id === "k240309-001", JSON.stringify(c[0]));
		check("줄 읽기: ZWNJ 줄은 말풍선 안 빈 줄", c[3].kind === "cont" && c[3].speaker === "달" && c[3].text === "" && c[6].kind === "cont" && c[6].text === "셋째", JSON.stringify(c.slice(2, 7)));
		check("줄 읽기: 메시지 사이 빈 줄 다음은 새 메시지", c[7].kind === "blank" && c[8].kind === "start" && c[8].speaker === "유삐" && c[8].text === "^ 꺾쇠", JSON.stringify(c.slice(7)));
		const units = buildUnits({ basename: "2024.03.09", stat: { ctime: 0 } } as any, buildDayFile(day, opt)!, true, new Set());
		check("검색: 말풍선 하나가 결과 하나, ID 없이", units.length === 3 && units[1].speaker === "달" && units[1].text.includes("둘째 문단") && units.every((u) => !u.text.includes("^k")), JSON.stringify(units.map((u) => u.text)));
		check("블록 ID 줄 번호", messageBlockLine(c, 2) >= 2 && messageBlockLine(c, 0) >= 0 && messageBlockLine(parseChat(["보라: 옛", "달: 모양"]), 0) === -1);
		check("메시지의 블록 ID", messageBlockId(c, 2) === "k240309-002" && messageBlockId(c, 0) === "k240309-001" && messageBlockId(parseChat(["보라: 옛", "달: 모양"]), 0) === null);

		// 남의 대사를 인용한 메시지: "엄마: (말)" 줄이 새 화자로 읽히면 안 됨
		const quote = groupByDay([msg("보라", "엄마랑 대화 개웃김\n엄마: 밥 먹었니\n엄마: 왜 답 안 해"), msg("엄마", "진짜 엄마")])[0];
		const qLines = splitFrontmatter(buildDayFile(quote, opt)!).body.replace(/\n$/, "").split("\n");
		for (const [label, nm] of [["이름 목록 비었을 때", new Set<string>()], ["엄마가 이름 목록에 있어도", new Set(["보라", "엄마"])]] as const) {
			const q = parseChat(qLines, new Set(), nm);
			check(`인용한 대사는 그 메시지 안 줄 (${label})`, q[0].kind === "start" && q[1].kind === "cont" && q[1].speaker === "보라" && q[1].text === "엄마: 밥 먹었니" && q[2].kind === "cont" && q[4].kind === "start" && q[4].speaker === "엄마", JSON.stringify(q));
		}
		check("인용한 대사는 이름 후보로 안 셈", countNames(qLines).get("엄마") === 1, JSON.stringify([...countNames(qLines)]));
		const qUnits = buildUnits({ basename: "2024.03.09", stat: { ctime: 0 } } as any, buildDayFile(quote, opt)!, true, new Set());
		check("검색: 인용한 메시지도 결과 하나", qUnits.length === 2 && qUnits[0].speaker === "보라" && qUnits[0].text.includes("왜 답 안 해"), JSON.stringify(qUnits.map((u) => [u.speaker, u.text])));
		check("옛 모양(ID 없는 덩어리)은 예전처럼 이름 줄마다 새 메시지", parseChat(["보라: 하나", "달: 둘"])[1].kind === "start");
		check("블록으로 이미 나뉜 노트는 업데이트해도 그대로", toBlocks(buildDayFile(quote, opt)!, "2024.03.09", new Set(), new Set(["보라", "엄마"])) === buildDayFile(quote, opt));

		// 옛 노트 바꾸기
		const names = new Set(["보라", "달"]);
		const old = "---\nchimaera-count: 4\n---\n보라: 하나\n달: 긴 말\n\n전체보기 둘째 문단\n참고: 내용 줄\n보라: 끝\n\n[[보라]]\n";
		const conv = toBlocks(old, "2024.03.09", new Set(), names);
		check("옛 노트: 이름 줄마다 블록, 메시지 안 빈 줄은 ZWNJ, 링크 줄 그대로",
			conv === `---\nchimaera-count: 4\n---\n보라: 하나 ^k240309-001\n\n달: 긴 말\n${GAP}\n전체보기 둘째 문단\n참고: 내용 줄 ^k240309-002\n\n보라: 끝 ^k240309-003\n\n[[보라]]\n`, JSON.stringify(conv));
		check("옛 노트: 두 번 바꿔도 그대로", toBlocks(conv, "2024.03.09", new Set(), names) === conv);
		const nl = '---\nchimaera-days: ["2024.03.09=2"]\n---\n[24.03.09]\nㅇㅇ\n어쩌고\n';
		check("이름 없이 저장된 날은 나눌 수 없어서 그대로", toBlocks(nl, null) === nl, toBlocks(nl, null));
		check("카톡 노트가 아니면 안 건드림", toBlocks("보라: 하나\n달: 둘\n", null) === "보라: 하나\n달: 둘\n");
	}

	// 업데이트 버튼: 볼트 전체
	freshVault();
	pl = await plugin();
	wr("옛/일별.md", "보라: 하나\n\n<!--chimaera-count:1-->\n");
	wr("옛/월별.md", "[24.01.01] <!--chimaera-count:1-->\n보라: 하나\n");
	wr("옛/옛.md", "# 옛\n\n## 📄 노트\n\n- [[일별]]\n\n<!--chimaera-index-->\n");
	wr("옛/그냥.md", "주석 없는 글 <!-- 내 메모 -->\n");
	notices();
	await pl.runUpdate();
	check("업데이트: 옛 표시 있는 글만 옮김", notices().pop()?.includes("3개") ?? false);
	check("업데이트: 일별", rd("옛/일별.md") === "---\nchimaera-count: 1\n---\n보라: 하나 ^k-001\n", rd("옛/일별.md"));
	check("업데이트: 월별", rd("옛/월별.md") === '---\nchimaera-days: ["2024.01.01=1"]\n---\n[24.01.01]\n\n보라: 하나 ^k240101-001\n', rd("옛/월별.md"));
	check("업데이트: 인덱스", rd("옛/옛.md") === "---\nchimaera-index: true\n---\n# 옛\n\n## 📄 노트\n\n- [[일별]]\n", rd("옛/옛.md"));
	check("업데이트: 남의 주석은 그대로", rd("옛/그냥.md") === "주석 없는 글 <!-- 내 메모 -->\n");
	await pl.runUpdate();
	check("업데이트: 다시 눌러도 할 일 없음", notices().pop()?.includes("없음") ?? false);
	await pl.removeIndex(["옛"]);
	check("옮긴 인덱스도 키메라 것으로 알아봄", !exists("옛/옛.md"));
	wr("옛2/옛2.md", "# 옛2\n\n<!--chimaera-index-->\n"); wr("옛2/a.md", "a\n");
	await pl.runIndex(["옛2"]);
	check("안 옮긴 옛 인덱스도 갱신됨", readProps(rd("옛2/옛2.md"))["chimaera-index"] === true && !rd("옛2/옛2.md").includes("<!--"), rd("옛2/옛2.md"));

	// ── 카톡 지우기·링크 없는 글 (1.3.0)
	console.log("카톡 지우기·링크 없는 글");
	freshVault();
	pl = await plugin();
	wr("카톡/일별.md", "---\nchimaera-count: 2\n---\n보라: 하나\n");
	wr("카톡/월별링크.md", '---\nchimaera-days: ["2024.01.01=1"]\n---\n[24.01.01]\n[[보라]]: 링크 걸린 날\n');
	wr("카톡/옛.md", "보라: 하나\n\n<!--chimaera-count:1-->\n");
	wr("카톡/손글.md", "---\ntags: [메모]\n---\n그냥 쓴 글\n");
	wr("카톡/하위/안쪽.md", "---\nchimaera-count: 1\n---\nx\n");
	const kf = (await pl.kakaoFilesIn(["카톡"], [], [])).map((f: any) => f.path).sort();
	check("카톡 파일만 골라냄 (링크 있어도, 옛 표시도)", JSON.stringify(kf) === JSON.stringify(["카톡/옛.md", "카톡/월별링크.md", "카톡/일별.md"].sort()), JSON.stringify(kf));
	check("하위까지 켜면 안쪽도", (await pl.kakaoFilesIn(["카톡"], ["카톡"], [])).length === 4);
	check("뺀 폴더는 안 봄", (await pl.kakaoFilesIn(["카톡"], ["카톡"], ["카톡/하위"])).length === 3);
	await pl.deleteKakao(await pl.kakaoFilesIn(["카톡"], [], []));
	check("지우면 휴지통, 손으로 쓴 글·고르지 않은 폴더는 남음",
		!exists("카톡/일별.md") && !exists("카톡/월별링크.md") && !exists("카톡/옛.md") && exists("카톡/손글.md") && exists("카톡/하위/안쪽.md"));
	check("지운 개수 알림", notices().pop()?.includes("3개") ?? false);
	check("키메라가 만들지 않은 파일이 남은 폴더는 그대로", exists("카톡"));
	// 채팅방을 통째로 지우면 년·월 폴더와 채팅방 폴더(채팅방 노트 포함)도 치움
	wr("방/둘/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["보라"] }));
	wr("방/둘/2024/2024.01/2024.01.05.md", "---\nchimaera-count: 1\n---\n보라: 하나\n");
	wr("방/둘/2024/2024.02/2024.02.01.md", "---\nchimaera-count: 1\n---\n보라: 둘\n");
	wr("방/셋/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["달"] }));
	wr("방/셋/2024/2024.03.md", '---\nchimaera-days: ["2024.03.01=1"]\n---\n[24.03.01]\n달: 셋\n');
	wr("방/셋/2024/메모.md", "내가 쓴 메모\n");
	wr("방/넷/키메라 채팅방.md", roomText({ ...pl.defaultRoomConf(), names: ["별"] }));
	wr("방/넷/2024.04.01.md", "---\nchimaera-count: 1\n---\n별: 넷\n");
	wr("방/넷/사진.png", "x");
	notices();
	await pl.deleteKakao(await pl.kakaoFilesIn(["방"], ["방"], []));
	check("카톡을 다 지우면 년·월 폴더와 채팅방 폴더도 휴지통", !exists("방/둘"));
	check("키메라가 만들지 않은 파일이 있는 폴더는 남김 (그 위 채팅방 폴더도)", exists("방/셋/2024/메모.md") && exists("방/셋/키메라 채팅방.md") && !exists("방/셋/2024/2024.03.md"));
	check("채팅방 폴더에 다른 파일이 있으면 채팅방 폴더와 채팅방 노트는 그대로", exists("방/넷/사진.png") && exists("방/넷/키메라 채팅방.md"));
	check("고른 폴더 자체는 남김", exists("방"));
	check("알림에 지운 빈 폴더 수", notices().pop()?.includes("빈 폴더 4개") ?? false);
	wr("링크검사/있음.md", "[[보라]] 왔다\n");
	wr("링크검사/별명.md", "[[보라|보라짱]] 왔다\n");
	wr("링크검사/없음.md", "아무 링크 없음\n");
	wr("링크검사/하위/없음2.md", "여기도 없음\n");
	const un = pl.unlinkedIn(["링크검사"], [], []).map((f: any) => f.path);
	check("나가는 링크 없는 글만", JSON.stringify(un) === JSON.stringify(["링크검사/없음.md"]), JSON.stringify(un));
	check("하위까지 켜면 안쪽도", pl.unlinkedIn(["링크검사"], ["링크검사"], []).length === 2);

	// ── 말풍선·검색 (1.4.0)
	console.log("말풍선·검색 줄 읽기");
	{
		const body = ["보라: 언니", "달: 움?", "둘째 줄", "참고: 이건 내용", "보라: 응", "", "[[보라]] [[달]]"];
		const known = new Set(["보라", "달"]);
		const c = parseChat(body, known);
		check("이름 줄 / 이어지는 줄", c[0].kind === "start" && c[0].speaker === "보라" && c[1].speaker === "달" && c[2].kind === "cont" && c[2].speaker === "달", JSON.stringify(c.slice(0, 3)));
		check("이름 목록에 없고 한 번뿐인 '참고:'는 이어지는 줄", c[3].kind === "cont" && c[3].speaker === "달" && c[3].text === "참고: 이건 내용", JSON.stringify(c[3]));
		check("이름 목록에 있으면 이름", parseChat(body, new Set([...known, "참고"]))[3].kind === "start");
		check("이름 목록을 아직 못 모았으면 모두 이름", parseChat(body)[3].kind === "start" && parseChat(["달: 한 번", "보라: 나도 한 번"])[1].speaker === "보라");
		check("맨 아래 링크 줄", c[6].kind === "links");
		const nl = parseChat(["[25.11.01]", "ㅇㅇ", "그 이후: 어쩌고", "저쩌고", "", "[25.11.02]", "보라: 이름 있는 날", "둘째 줄"]);
		check("첫 줄에 이름이 없는 날은 통째로 평범한 글", nl.slice(1, 4).every((c) => c.kind === "plain" && c.speaker === null), JSON.stringify(nl.slice(1, 4)));
		check("다음 날 라벨부터 다시 봄", nl[6].kind === "start" && nl[7].kind === "cont" && nl[7].speaker === "보라");
		const nn = parseChat(["보라: 이거", "샵검색: \\#궁금", "샵검색: \\#또", "달: 응"], new Set(["샵검색"]), new Set(["보라", "달"]));
		check("이름 목록이 있으면 목록에 없는 말은 여러 번 나와도 이어지는 줄", nn[1].kind === "cont" && nn[2].kind === "cont" && nn[2].speaker === "보라" && nn[2].text === "샵검색: #또" && nn[3].speaker === "달", JSON.stringify(nn));
		check("이름 목록에 없는 말로 시작하는 날은 이름 없는 날", parseChat(["장점: 어쩌고", "보라: 응"], new Set(), new Set(["보라"]))[1].kind === "plain");
		const p = parseChat(["[24.01.05]", "보라: a", "[[인물/달|달]]: b", "", "[24.01.06]", "보라: c"]);
		check("월별 라벨 날짜", p[1].date === "2024.01.05" && p[5].date === "2024.01.06" && p[0].kind === "day");
		check("제자리 링크로 바뀐 이름", p[2].speaker === "달" && p[2].nameLen === 3, JSON.stringify(p[2]));
		check("이스케이프 풀기", unescapeMd("a\\*b\\# \\[x\\]") === "a*b# [x]" && visible("\\- 목록") === "- 목록", unescapeMd("a\\*b\\# \\[x\\]"));
		check("저장할 때 이스케이프한 그대로 되돌림", unescapeMd(escapeMarkdown("1) a*b [[x]] \\ #태그")) === "1) a*b [[x]] \\ #태그");
		check("제목 날짜 세 모양", titleDate("24.01.05") === "2024.01.05" && titleDate("2024.01.05") === "2024.01.05" && titleDate("2024.1.5") === "2024.01.05");
		check("날짜 아닌 제목", titleDate("2024.13.01") === null && titleDate("메모 24.01.05") === null && titleDate("2024.01") === null);
	}
	freshVault();
	pl = await plugin();
	wr("카톡/2024/2024.01/2024.01.05.md", "---\nchimaera-count: 4\n---\n보라: 딸기 먹자\n달: 싫어\n딸기 말고\n보라: 왜\n");
	wr("카톡/2024.02.md", '---\nchimaera-days: ["2024.02.01=2"]\n---\n[24.02.01]\n달: 딸기 \\#좋아\n보라: ㅇㅋ\n');
	wr("카톡/2024/2024.01/2024.01.06.md", "---\nchimaera-count: 1\n---\n보라: 딸기\n");
	wr("카톡/2024/2024.01/2024.01.07.md", "---\nchimaera-count: 2\n---\n보라: 첫 문단 사과\n\n둘째 문단\n\n셋째 문단 감자\n달: 사과감자\n");
	wr("카톡/2023.12.01.md", "---\nchimaera-count: 2\n---\n딸기 줄 하나\n딸기 줄 둘\n");
	wr("메모/24.03.01.md", "딸기 샀다\n");
	wr("메모/그냥.md", "딸기는 맛있다\n사과 감자 샐러드\n");
	{
		const ix = pl.chatIndex;
		const run = (text: string, extra: any = {}) => ix.search({ text, speaker: "", others: false, from: "", to: "", inScope: () => true, ...extra });
		const all = await run("딸기");
		check("기본은 카톡 노트만 (이름 없는 줄 포함)", all.every((h: any) => !h.path.startsWith("메모/")) && all.length === 6, JSON.stringify(all.map((h: any) => [h.speaker, h.text])));
		check("최근 것부터", all[0].date === "2024.02.01", all.map((h: any) => h.date).join(","));
		const dal = all.find((h: any) => h.speaker === "달" && h.date === "2024.01.05");
		check("카톡은 말풍선 단위 (여러 줄 메시지가 결과 하나)", dal?.text === "싫어\n딸기 말고" && dal?.start === 4, JSON.stringify(dal));
		check("데려갈 줄은 찾은 말이 있는 줄", dal?.line === 5, String(dal?.line));
		check("이스케이프 풀린 글자로 보임", all[0].text === "딸기 #좋아", all[0].text);
		check("이름 없이 저장된 줄은 줄 단위, 화자 없음", all.filter((h: any) => h.path === "카톡/2023.12.01.md").every((h: any) => h.speaker === null && h.lines.length === 1));
		check("화자 고르면 그 사람만", (await run("딸기", { speaker: "보라" })).length === 2);
		const others = await run("딸기", { others: true });
		check("'키메라가 쓰지 않은 글도'면 다른 글도 줄 단위로", others.length === 8 && others.some((h: any) => h.path === "메모/그냥.md" && h.text === "딸기는 맛있다"), JSON.stringify(others.map((h: any) => h.path)));
		check("날짜 제목은 그 날짜", others.find((h: any) => h.path === "메모/24.03.01.md")?.date === "2024.03.01");
		const ln = all.find((h: any) => h.text === "딸기 먹자");
		check("줄 번호는 속성 칸 포함", ln?.line === 3, String(ln?.line));
		check("기간", (await run("딸기", { from: "2024.01.06", to: "2024.01.31" })).length === 1);
		check("폴더", (await run("딸기", { others: true, inScope: (f: any) => f.path.startsWith("메모/") })).length === 2);
		const both = await run("사과 감자");
		const long = both.find((h: any) => h.speaker === "보라");
		check("띄어 쓴 낱말은 모두 들어간 것만 (빈 줄로 나뉜 긴 메시지도 하나로)", both.length === 2 && long?.start === 3 && long?.lines.length === 3, JSON.stringify(both.map((h: any) => [h.speaker, h.text])));
		check("긴 메시지는 처음 찾은 줄로", long?.line === 3, String(long?.line));
		check("낱말 하나만 있으면 안 걸림", (await run("사과 고구마")).length === 0);
		const glued = await run("사과감자", { others: true });
		check("붙여 써도 띄어 쓴 글이 걸림 (띄어쓰기 무시)", glued.some((h: any) => h.text === "사과 감자 샐러드") && glued.some((h: any) => h.text === "사과감자") && !glued.some((h: any) => h.speaker === "보라"), JSON.stringify(glued.map((h: any) => h.text)));
		const re = tokenRegex(tokens("사과감자 샐러드"))!;
		check("칠하기 정규식도 띄어쓰기 무시", (("사과 감자 샐러드").match(re) ?? []).join("|") === "사과 감자|샐러드", String(("사과 감자 샐러드").match(re)));
		check("화자 목록 (많이 나온 순)", JSON.stringify(ix.speakers) === JSON.stringify(["보라", "달"]), JSON.stringify(ix.speakers));
	}

	// ── 책갈피 폴더 (2.3.0)
	console.log("책갈피 폴더");
	{
		check("이름 기본값은 첫 줄 앞부분", defaultBookmarkName("‌\n오늘 저녁에 떡볶이 먹으러 갈 사람 손 들어\n둘째 줄") === "오늘 저녁에 떡볶이 먹으러 갈 사람…",defaultBookmarkName("오늘 저녁에 떡볶이 먹으러 갈 사람 손 들어"));
		check("짧으면 그대로", defaultBookmarkName("ㅋㅋ") === "ㅋㅋ");
		check("이름에서 링크 깨는 글자 뺌", cleanBookmarkName(" [a|b]\nc ") === "ab c");
		check("시간 값: 날짜 + 순번", bookmarkKey("- [[x#^k240105-003|a]]")! < bookmarkKey("- [[y#^k240105-010|a]]")! && bookmarkKey("- [[y#^k240105-999]]")! < bookmarkKey("- [[x#^k240106-001]]")!);
		check("날짜 없는 ID는 시간 값 없음", bookmarkKey("- [[x#^k-003]]") === null);
		const a = "- [[2024.01.05#^k240105-003|아침]]", b = "- [[2024.01.07#^k240107-001|저녁]]", c = "- [[2024.01.06#^k240106-002|점심]]";
		let t = addBookmarkLine("", b).text;
		t = addBookmarkLine(t, a).text;
		t = addBookmarkLine(t, c).text;
		check("시간순 자리에 들어감", t === [a, c, b].join("\n") + "\n", t);
		check("같은 메시지는 다시 안 넣음 (이름 달라도)", addBookmarkLine(t, "- [[2024.01.06#^k240106-002|딴 이름]]").added === false);
		const hand = ["# 웃긴 말", "", b, a, "메모 줄"].join("\n") + "\n";
		const put = addBookmarkLine(hand, c).text;
		check("손으로 바꾼 순서는 그대로, 자기보다 늦은 첫 책갈피 위에", put === ["# 웃긴 말", "", c, b, a, "메모 줄"].join("\n") + "\n", put);
		check("시간 값 없으면 마지막 책갈피 아래", addBookmarkLine(hand, "- [[x#^k-001|옛]]").text.split("\n")[4] === "- [[x#^k-001|옛]]");
		check("정렬: 책갈피 줄만 시간순, 다른 줄은 제자리", sortBookmarks(["# 웃긴 말", "", b, "메모 줄", a, c].join("\n")) === ["# 웃긴 말", "", a, "메모 줄", c, b].join("\n"));

		freshVault();
		const pl = await plugin();
		wr("카톡/2024.01.05.md", "---\nchimaera-count: 3\n---\n보라: 아침 뭐 먹지 ^k240105-001\n\n달: 떡볶이 ^k240105-002\n\n보라: 좋아 ^k240105-003\n");
		notices();
		check("분류 이름 비면 안 넣음", (await pl.addBookmark("k240105-002", "카톡/2024.01.05.md", "", " ")) === "bad" && !exists("책갈피"));
		check("분류 이름에 못 쓰는 글자", (await pl.addBookmark("k240105-002", "카톡/2024.01.05.md", "", "a/b")) === "bad" && notices().pop()?.includes("쓸 수 없는 문자") === true);
		const r1 = await pl.addBookmark("k240105-003", "카톡/2024.01.05.md", "", "먹을 것", "좋아");
		check("폴더·분류 노트를 만들고 첫 줄을 이름으로", r1 === "added" && rd("책갈피/먹을 것.md") === "- [[2024.01.05#^k240105-003|좋아]]\n", exists("책갈피/먹을 것.md") ? rd("책갈피/먹을 것.md") : "없음");
		await pl.addBookmark("k240105-002", "카톡/2024.01.05.md", "떡볶이 제안", "먹을 것", "떡볶이");
		check("직접 적은 이름, 시간순으로 위에", rd("책갈피/먹을 것.md") === "- [[2024.01.05#^k240105-002|떡볶이 제안]]\n- [[2024.01.05#^k240105-003|좋아]]\n", rd("책갈피/먹을 것.md"));
		check("같은 메시지 다시 넣으면 그대로", (await pl.addBookmark("k240105-002", "카톡/2024.01.05.md", "", "먹을 것")) === "dup" && notices().pop()?.includes("이미") === true);
		check("마지막 분류 기억", pl.settings.bookmarkLastCategory === "먹을 것");
		await pl.addBookmark("k240105-001", "카톡/2024.01.05.md", "", "질문", "아침 뭐 먹지");
		check("분류마다 노트 따로, 이름순 목록", JSON.stringify(pl.bookmarkCategories()) === JSON.stringify(["먹을 것", "질문"]), JSON.stringify(pl.bookmarkCategories()));
		pl.settings.bookmarkFolder = "보관/책갈피";
		await pl.addBookmark("k240105-001", "카톡/2024.01.05.md", "", "질문", "아침 뭐 먹지");
		check("설정에서 고른 폴더에 (안쪽 폴더까지 만듦)", exists("보관/책갈피/질문.md"));
		wr("보관/책갈피/섞임.md", "- [[2024.01.05#^k240105-003|c]]\n- [[2024.01.05#^k240105-001|a]]\n");
		await pl.sortBookmarkNote(pl.app.vault.getAbstractFileByPath("보관/책갈피/섞임.md"));
		check("정렬 명령은 그 노트를 시간순으로", rd("보관/책갈피/섞임.md") === "- [[2024.01.05#^k240105-001|a]]\n- [[2024.01.05#^k240105-003|c]]\n", rd("보관/책갈피/섞임.md"));
		check("분류 노트 판정은 책갈피 폴더 바로 안만", pl.isBookmarkNote(pl.app.vault.getAbstractFileByPath("보관/책갈피/섞임.md")) && !pl.isBookmarkNote(pl.app.vault.getAbstractFileByPath("카톡/2024.01.05.md")));
		wr("보관/책갈피/섞임.md", "- [[2024.01.05#^k240105-003|c]]\n- [[2024.01.05#^k240105-001|a]]\n");
		wr("보관/책갈피/또.md", "# 메모\n- [[2024.01.05#^k240105-002|b]]\n- [[2024.01.05#^k240105-001|a]]\n");
		notices();
		await pl.sortAllBookmarks();
		check("모두 정렬: 분류 노트 전부", rd("보관/책갈피/섞임.md").startsWith("- [[2024.01.05#^k240105-001") && rd("보관/책갈피/또.md") === "# 메모\n- [[2024.01.05#^k240105-001|a]]\n- [[2024.01.05#^k240105-002|b]]\n" && notices().pop()?.includes("분류 2개") === true, rd("보관/책갈피/또.md"));
		await pl.sortAllBookmarks();
		check("다시 누르면 옮길 것 없음", notices().pop()?.includes("이미 시간순") === true);

		// 말풍선 글자 크기 (2.4.0)
		check("글자 크기 기본 100%", pl.settings.bubbleFontScale === 100 && pl.bubbleOptions()?.fontScale === 100);
		pl.settings.bubbleFontScale = 85;
		check("고른 글자 크기가 말풍선에 넘어감", pl.bubbleOptions()?.fontScale === 85);
	}

	// ── 사용법 노트·예시 말풍선 (3.0.0)
	console.log("사용법 노트·예시 말풍선");
	{
		const ex = parseExample(["[24.01.05]", "보라: 아침 뭐 먹지", "달: 떡볶이", "맵지 않은 걸로", "", "그냥 줄", "나: 좋아", "[24.01]"].join("\n"));
		check("예시: 날짜·말풍선·이어지는 줄·빈 줄 끊김·달", JSON.stringify(ex) === JSON.stringify([
			{ kind: "day", text: "[24.01.05]" },
			{ kind: "msg", speaker: "보라", lines: ["아침 뭐 먹지"] },
			{ kind: "msg", speaker: "달", lines: ["떡볶이", "맵지 않은 걸로"] },
			{ kind: "plain", text: "그냥 줄" },
			{ kind: "msg", speaker: "나", lines: ["좋아"] },
			{ kind: "month", text: "[24.01]" },
		]), JSON.stringify(ex));
		check("예시: 시간 같은 쌍점은 이름으로 안 봄", parseExample("12:30 출발").every((x) => x.kind === "plain"));
		const g = guideText();
		check("사용법 노트에 기능 소제목과 예시 블록", ["## 백링크", "## 인덱스", "## 채팅 가져오기", "## 말풍선 보기", "## 책갈피", "## 검색", "## 삭제와 업데이트"].every((h) => g.includes(h)) && g.includes("```" + EXAMPLE_LANG + "\n"));
		check("사용법: 밴드 채팅 파일", g.includes("BAND_Chat_방이름.txt") && g.includes("밴드 채팅을 알아서"));
		check("사용법: 설정 탭 이름 채팅", g.includes("백링크, 인덱스, 채팅, 말풍선") && !g.includes("카톡 탭") && !g.includes("'카톡' 탭"));
		freshVault();
		const pl = await plugin();
		const p1 = await pl.makeGuide();
		check("볼트 맨 위에 사용법 노트", p1 === "키메라 사용법.md" && rd(p1) === g);
		wr("키메라 사용법.md", "손으로 고친 글\n");
		check("같은 이름이 있으면 번호, 있던 노트는 안 덮어씀", (await pl.makeGuide()) === "키메라 사용법 2.md" && rd("키메라 사용법.md") === "손으로 고친 글\n");
	}

	{
		const css = `/* @font-face { font-family: "주석"; src: url(x); } */
@font-face { font-family: "Pretendard"; src: url(data:font/woff2;base64,AAAA) format("woff2"); }
@font-face { font-family: 'Pretendard'; font-weight: 700; src: url(b.woff2); }
@font-face { font-family: 나눔손글씨; src: local("Nanum Pen"); }
.markdown-preview-view { font-family: "본문용"; }`;
		const got = snippetFonts(css, "글꼴.css");
		check("스니펫: @font-face 글꼴 이름만, 같은 이름은 한 번", JSON.stringify(got) === JSON.stringify([{ family: "Pretendard", file: "글꼴.css" }, { family: "나눔손글씨", file: "글꼴.css" }]), JSON.stringify(got));
		check("스니펫: @font-face 없는 CSS는 빈 목록", snippetFonts(".a { color: red }", "x.css").length === 0);
		freshVault();
		wr(".obsidian/snippets/글꼴.css", css);
		wr(".obsidian/snippets/색.css", ".a { color: red }");
		wr(".obsidian/snippets/메모.txt", "@font-face { font-family: X; src: url(a); }");
		const pl = await plugin();
		(pl.app as any).vault.configDir = ".obsidian";
		const list = await pl.loadSnippetFonts();
		check("스니펫 폴더의 CSS만 읽어 글꼴 목록", list.map((f) => f.family).join(",") === "Pretendard,나눔손글씨" && pl.snippetFontList === list, JSON.stringify(list));
		(pl.app as any).customCss = { enabledSnippets: new Set(["글꼴"]) };
		check("스니펫 켜짐 확인", pl.snippetOn("글꼴.css") === true && pl.snippetOn("색.css") === false);
		(pl.app as any).customCss = undefined;
		check("옵시디언이 안 알려 주면 모름", pl.snippetOn("글꼴.css") === null);
		freshVault();
		const pl2 = await plugin();
		check("스니펫 폴더가 없으면 빈 목록", (await pl2.loadSnippetFonts()).length === 0);
		// 지운 노트·폴더는 노트 목록·경로 설정에서도 빠짐 (3.3.0)
		freshVault();
		wr("인물/보라.md", "x\n");
		wr("인물/달.md", "y\n");
		wr("밖/별.md", "z\n");
		fs.mkdirSync(path.join(V, "카톡방"), { recursive: true });
		const pl3 = await plugin();
		pl3.settings.linkTitleExcludes = ["인물/보라.md", "인물/달.md", "밖/별.md", "없는/노트.md"];
		pl3.settings.kakaoOutputFolder = "카톡방";
		check("있는 것만 두면 바뀌는 것은 없는 노트 하나", pl3.keepPathPicks((p: string) => exists(p)) === true && pl3.settings.linkTitleExcludes.length === 3 && pl3.settings.kakaoOutputFolder === "카톡방");
		const { outside } = await import("../src/folders");
		pl3.keepPathPicks(outside("인물"));
		check("폴더를 지우면 그 안 노트가 빠짐", JSON.stringify(pl3.settings.linkTitleExcludes) === JSON.stringify(["밖/별.md"]));
		pl3.keepPathPicks(outside("카톡방"));
		check("카톡 폴더를 만들 곳이 지워지면 볼트 맨 바깥", pl3.settings.kakaoOutputFolder === "");
		check("바뀐 게 없으면 거짓", pl3.keepPathPicks((p: string) => exists(p)) === false);
	}

	// ── 채팅방마다 테마 (3.5.0)
	console.log("채팅방마다 테마");
	{
		check("겉모양 표시는 말풍선 상자에: 테마 탭은 g, 채팅방 테마는 테마마다 같은 표시", CHAT_ROOT === chatRoot(GLOBAL_LOOK) && lookKey("saved:파랑") === lookKey("saved:파랑") && lookKey("saved:파랑") !== lookKey("saved:빨강") && /^r[0-9a-z]+$/.test(lookKey("default:dark")));
		check("채팅방 테마 CSS는 그 표시의 상자에만", mapSelector(".mimic-kakao-bubble", "rabc") === `body ${chatRoot("rabc")} .chimaera-bubble` && (mimicCssToChimaera(".mimic-kakao { --mk-mine: red; }", "rabc") ?? "").includes(lookHost("rabc")) && !(mimicCssToChimaera(".mimic-kakao { --mk-mine: red; }", "rabc") ?? "").includes(lookHost("g")));
		check("상자 표시: 모양·모드·배경 없음·배경색", JSON.stringify(lookClasses({ ...DEFAULT_LOOK, mode: "dark", bubble: "outline", transparent: true }, false)) === JSON.stringify(["chimaera-outline", "chimaera-kakao", "chimaera-is-dark", "chimaera-is-transparent"]) && lookClasses(DEFAULT_LOOK, true).includes("chimaera-has-bg") && lookClasses(DEFAULT_LOOK, false).join() === "chimaera-round");
		const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
		check("styles.css는 body 대신 상자 표시를 봄", !/body\.chimaera-(kakao|has-bg|outline|folded|is-)/.test(css) && css.includes(".chimaera-chat.chimaera-kakao") && css.includes(".chimaera-chat:where(.chimaera-outline)"));
		const def = { names: [], unit: "day", dateFolders: true, showNames: true, nameMap: "", speakers: "", follow: [...FOLLOW_KEYS] } as any;
		check("채팅방 노트에 테마를 적고 읽음, 비면 테마 탭 따르기", readRoom(roomText({ ...def, theme: "saved:파랑" }), def)?.theme === "saved:파랑" && readRoom(roomText({ ...def, theme: "" }), def)?.theme === undefined && readRoom(roomText(def), def)?.theme === undefined);
		freshVault();
		wr("방A/키메라 채팅방.md", roomText({ ...def, theme: "saved:파랑" }));
		wr("방A/2024/2024.01.01.md", "x\n");
		wr("방B/키메라 채팅방.md", roomText(def));
		wr("방B/2024.01.01.md", "x\n");
		wr("방C/키메라 채팅방.md", roomText({ ...def, theme: "default:dark" }));
		wr("밖.md", "x\n");
		const pl = await plugin();
		pl.settings.bubbleEnabled = true;
		pl.settings.bubbleMineColor = "#ff0000";
		pl.settings.savedLooks = [{ name: "파랑", look: { ...DEFAULT_LOOK, bubble: "folded", font: "name:파랑체", css: ".mimic-kakao-bubble { padding: 3px }" }, colors: { bg: "#001122", mine: "#0000ff", other: "" }, scale: 90 }];
		const a = pl.bubbleOptions("방A/2024/2024.01.01.md");
		check("채팅방 테마를 고른 방의 노트는 그 테마로 (안쪽 폴더까지)", a.lookKey === lookKey("saved:파랑") && a.mineColor === "#0000ff" && a.fontScale === 90 && a.lookCls.includes("chimaera-folded") && a.lookCls.includes("chimaera-has-bg"), JSON.stringify(a));
		const b = pl.bubbleOptions("방B/2024.01.01.md");
		const o = pl.bubbleOptions("밖.md");
		check("테마를 안 고른 방·채팅방 밖 노트는 테마 탭 그대로", b.lookKey === "g" && b.mineColor === "#ff0000" && o.lookKey === "g" && o.lookCls.join() === "chimaera-round");
		const c = pl.bubbleOptions("방C/2024.01.01.md");
		check("미믹 기본 다크도 채팅방 테마로", c.lookKey === lookKey("default:dark") && c.lookCls.includes("chimaera-is-dark") && c.lookCls.includes("chimaera-kakao"));
		const sheet = pl.lookSheet();
		check("겉모양마다 스타일: 채팅방 테마의 배경색·글꼴·추가 CSS는 그 방 상자에만", sheet.includes(`${chatRoot(lookKey("saved:파랑"))} { --chimaera-chat-bg: #001122;`) && sheet.includes(`${lookHost(lookKey("saved:파랑"))} { font-family: "파랑체"`) && sheet.includes(`body ${chatRoot(lookKey("saved:파랑"))} .chimaera-bubble { padding: 3px }`) && !sheet.includes(`${chatRoot("g")} { --chimaera-chat-bg`), sheet);
		check("테마 탭 바꿔도 채팅방 테마는 그대로", (await pl.useMimicLook("default:light", "미믹 기본 (라이트)", { mode: "light" }), pl.bubbleOptions("방A/2024/2024.01.01.md").lookKey === lookKey("saved:파랑") && pl.bubbleOptions("밖.md").lookCls.includes("chimaera-is-light")));
		await pl.renameLook("파랑", "하늘");
		check("내 테마 이름을 바꾸면 그 테마를 고른 채팅방도 새 이름으로", readRoom(rd("방A/키메라 채팅방.md")!, def)?.theme === "saved:하늘" && pl.bubbleOptions("방A/2024/2024.01.01.md").lookKey === lookKey("saved:하늘"));
		await pl.deleteLook("하늘");
		check("고른 내 테마를 지우면 테마 탭을 따름", pl.bubbleOptions("방A/2024/2024.01.01.md").lookKey === "g");
		wr("mimic-themes/노을.json", JSON.stringify({ type: "mimic-theme", name: "노을", skins: { memo: { mode: "dark", bubble: "outline" } } }));
		wr("방B/키메라 채팅방.md", roomText({ ...def, theme: "mimic-themes/노을.json" }));
		const first = pl.bubbleOptions("방B/2024.01.01.md").lookKey;
		await new Promise((r) => setTimeout(r, 300));
		const after = pl.bubbleOptions("방B/2024.01.01.md");
		check("미믹 테마 파일은 읽고 나서 그 테마로", first === "g" && after.lookKey === lookKey("mimic-themes/노을.json") && after.lookCls.includes("chimaera-outline"), `${first} ${JSON.stringify(after)}`);
		pl.settings.bubbleEnabled = false;
		const { guideText } = await import("../src/guide");
		check("사용법: 채팅방마다 테마", guideText().includes("**채팅방마다 테마**") && guideText().includes("'테마 탭 따르기'"));
		check("말풍선 보기를 끄면 스타일 없음", pl.bubbleOptions("방A/2024/2024.01.01.md") === null);
	}

	// ── 다른 내 이름 (3.5.1)
	console.log("다른 내 이름");
	{
		check("내 이름 여러 개: 하나라도 맞으면 내 말", isMe({ myName: "보라", myNames: new Set(["보라", "보라돌이"]) }, "보라돌이") && isMe({ myName: "보라", myNames: new Set(["보라", "보라돌이"]) }, "보라") && !isMe({ myName: "보라", myNames: new Set(["보라", "보라돌이"]) }, "달") && !isMe({ myName: "보라" }, "보라돌이") && isMe({ myName: "보라" }, "보라") && !isMe({ myName: "" }, ""));
		freshVault();
		const pl = await plugin();
		check("기본은 다른 내 이름 없음", Array.isArray(pl.settings.bubbleMyOtherNames) && pl.settings.bubbleMyOtherNames.length === 0 && pl.myNames().size === 0);
		pl.settings.bubbleEnabled = true;
		pl.settings.bubbleMyName = "보라";
		pl.settings.bubbleMyOtherNames = ["보라돌이", " ", "보라"];
		const names = [...pl.myNames()];
		check("말풍선에 내 이름 전부가 넘어감 (빈 이름·겹친 이름은 하나로)", JSON.stringify(names) === JSON.stringify(["보라", "보라돌이"]) && pl.bubbleOptions("x.md").myNames.has("보라돌이") && pl.bubbleOptions("x.md").myName === "보라");
		pl.data = { bubbleMyOtherNames: "보라돌이" };
		await pl.onload();
		check("이상한 값은 빈 목록으로", Array.isArray(pl.settings.bubbleMyOtherNames) && pl.settings.bubbleMyOtherNames.length === 0);
		pl.data = { bubbleMyName: "보라", bubbleMyOtherNames: ["보라돌이", 3, ""] };
		await pl.onload();
		const { guideText } = await import("../src/guide");
		check("사용법: 다른 내 이름", guideText().includes("**다른 내 이름**"));
		check("글자인 이름만 남김", JSON.stringify(pl.settings.bubbleMyOtherNames) === '["보라돌이"]');
	}

	console.log("\n검색 색인: 바뀐 노트만 다시 읽기");
	freshVault();
	{
		const pl = await plugin();
		const day = (n: number, who: string) => `---\nchimaera-count: 2\n---\n${who}: 사과 ${n}\n보라: 감자 ${n}\n`;
		wr("카톡/2024.01.05.md", day(5, "달"));
		wr("카톡/2024.01.06.md", day(6, "달"));
		wr("메모/글.md", "사과 메모\n");
		const { ChatIndex } = await import("../src/search");
		const app: any = pl.app;
		const reads: string[] = [];
		const read = app.vault.cachedRead.bind(app.vault);
		app.vault.cachedRead = (f: any) => { reads.push(f.path); return read(f); };
		const took = () => reads.splice(0).sort().join(",");
		let kept: any = null;
		const store = { load: () => kept, save: (d: any) => { kept = JSON.parse(JSON.stringify(d)); } };
		const make = () => new ChatIndex(app, () => new Set<string>(), () => "", store);
		const all = (text: string, others = false) => ({ text, speaker: "", others, from: "", to: "", inScope: () => true });
		const ix = make();
		await ix.load();
		took();
		check("화자 목록을 만들고 이름 수를 남김", JSON.stringify(ix.speakers) === '["달","보라"]' && kept?.files?.length >= 3 && !JSON.stringify(kept).includes("감자"), JSON.stringify(kept));
		const again = make();
		await again.load();
		check("다시 켜면 노트를 하나도 안 읽고 같은 목록", took() === "" && JSON.stringify(again.candidates) === JSON.stringify(ix.candidates) && again.isKakao("카톡/2024.01.05.md") === true && again.isKakao("메모/글.md") === false);
		const hits = await again.search(all("사과"));
		check("검색할 때 카톡 노트 본문만 읽음", hits.length === 2 && hits.every((h: any) => h.speaker === "달") && took() === "카톡/2024.01.05.md,카톡/2024.01.06.md");
		check("다시 검색하면 안 읽음", (await again.search(all("감자"))).length === 2 && took() === "");
		check("다른 글까지 찾으면 그 글도 읽음", (await again.search(all("사과", true))).some((h: any) => h.path === "메모/글.md") && took().includes("메모/글.md"));
		wr("카톡/2024.01.06.md", day(6, "새이름") + "새이름: 포도\n");
		again.forget("카톡/2024.01.06.md");
		const grape = await again.search(all("포도"));
		check("고친 노트만 다시 읽고 화자도 바뀜", grape.length === 1 && grape[0].speaker === "새이름" && again.speakers.includes("새이름") && !again.speakers.includes("달") && [...new Set(took().split(","))].join() === "카톡/2024.01.06.md", JSON.stringify(again.speakers));
		wr("카톡/2024.01.05.md", day(5, "꺼진사이") + "꺼진사이: 하나 더\n");
		fs.rmSync(path.join(V, "메모/글.md"));
		const third = make();
		await third.load();
		check("꺼진 사이 바뀐 노트만 다시 읽고 지운 노트는 뺌", took() === "카톡/2024.01.05.md" && third.speakers.includes("꺼진사이") && !JSON.stringify(kept).includes("메모/글.md"));
		for (const bad of ["글자", { v: 0, files: [] }, { v: 1, files: [["카톡/2024.01.05.md", "x"], 3, null] }]) {
			kept = bad;
			const b = make();
			await b.load();
			check("남긴 값이 이상하면 다시 읽음", took().includes("카톡/2024.01.05.md") && JSON.stringify(b.speakers) === JSON.stringify(third.speakers));
		}
		store.save = () => { throw new Error("꽉 참"); };
		kept = null;
		const err = console.error;
		console.error = () => {};
		const full = make();
		await full.load();
		console.error = err;
		check("남기지 못해도 목록은 만듦", full.speakers.length > 0);
		await pl.chatIndex.load();
		check("플러그인은 기기 저장소에 남기고 설정에는 안 남김", !!app.loadLocalStorage("chimaera-index") && !JSON.stringify(pl.data ?? {}).includes("꺼진사이"));
	}

	console.log(failed ? `\n실패 ${failed}개` : "\n전부 통과");
	process.exit(failed ? 1 : 0);
})();
