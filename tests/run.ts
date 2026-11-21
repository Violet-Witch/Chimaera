// 가짜 볼트 테스트: tests/fixtures/vault 를 임시 폴더에 복사해서 세 기능을 실제로 돌려 봄
// 실행: npm test
// 옵시디언 화면(설정 창, 트리, 알림 모양)은 확인 못 함. 글자 처리·파일 저장만 봄.
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { App, log } from "obsidian";
import Chimaera from "../src/main";
import { checkFolder, folderIn, setDeep, uncheckFolder } from "../src/folders";
import { applyInline, removeAll, renameInRecords } from "../src/links";
import { KakaoMessage, buildDayFile, buildPeriodFile, escapeMarkdown, groupByDay, mergeDayFile, mergePeriodFile } from "../src/kakao";
import { applyBottom } from "../src/links";
import { migrate, readProps, setProps, splitFrontmatter } from "../src/marks";
import { parseChat, titleDate, unescapeMd, visible } from "../src/chat";
import { tokenRegex, tokens } from "../src/search";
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
		"아이폰 한국어": "x 님과 카카오톡 대화\n저장한 날짜 : 2026. 10. 13. 오후 4:47\n\n2024년 4월 14일 일요일\n2024. 4. 14. 오후 4:30: 홍길동님이 슈쥬언니님을 초대했습니다.\n2024. 4. 14. 오후 4:30, 홍길동 : 짠\n",
	};
	s.kakaoUnit = "day";
	for (const [name, txt] of Object.entries(formats)) {
		s.kakaoFolderName = name;
		await pl.importKakaoFile(new File([txt], "x.txt"));
		const p = `${name}/2024/2024.04/2024.04.14.md`;
		check(`${name} 양식`, exists(p) && bd(p) === "보라: 짠\n" && readProps(rd(p))["chimaera-count"] === 1, exists(p) ? rd(p) : "파일 없음");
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
		check("일별: 옮기면 새로 만든 것과 같음", migrate(oldDay) === buildDayFile(days[0], opt), migrate(oldDay));
		check("일별: 본문에 주석 없음, 개수는 속성", !migrate(oldDay).includes("<!--") && readProps(migrate(oldDay))["chimaera-count"] === 2);
		check("두 번 옮겨도 그대로", migrate(migrate(oldDay)) === migrate(oldDay));
		const r1 = mergeDayFile(oldDay, days[0], opt);
		check("일별: 옛 파일에 같은 날을 다시 넣으면 건너뛰되 표시는 옮김", !r1.extended && r1.text === migrate(oldDay));
		const r2 = mergeDayFile(oldDay, more[0], opt);
		check("일별: 옛 파일에 이어 붙이기", r2.extended && r2.text === buildDayFile(more[0], opt), r2.text ?? "null");

		for (const unit of ["month", "year"] as const) {
			const oldP = oldKakao.buildPeriodFile(days, opt, unit)!;
			check(`${unit}: 옮기면 새로 만든 것과 같음`, migrate(oldP) === buildPeriodFile(days, opt, unit), migrate(oldP));
			const viaOld = mergePeriodFile(oldP, more, opt, unit);
			const viaNew = mergePeriodFile(buildPeriodFile(days, opt, unit), more, opt, unit);
			check(`${unit}: 옛 파일에 이어 붙이기`, viaOld.extended === 2 && viaOld.text === viaNew.text && !viaOld.text!.includes("<!--"), viaOld.text ?? "null");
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
		check("카톡+백링크: 이어 붙여도 링크 줄이 맨 아래", b3.endsWith("보라: 둘반\n\n[[보라]]\n") && readProps(r3.text!)["chimaera-count"] === 3, r3.text ?? "null");
		check("카톡+백링크: 그 뒤 지우기도 됨", splitFrontmatter(removeAll(r3.text!).text!).body === "보라: 하나\n유삐: 둘\n보라: 둘반\n");

		// 옵시디언이 속성 칸을 다시 써서 모양이 바뀐 경우
		const rewritten = "---\nchimaera-days:\n  - 2024.01.01=2\n  - \"2024.01.03=1\"\ntags:\n  - 썰\n---\n[24.01.01]\n보라: 하나\n유삐: 둘\n\n[24.01.03]\n보라: 셋\n";
		const r4 = mergePeriodFile(rewritten, more, opt, "month");
		check("속성 모양이 바뀌어도 읽음", r4.skipped === 1 && r4.extended === 1 && r4.added === 1, JSON.stringify(r4));
		check("다른 속성은 안 건드림", r4.text!.includes("tags:\n  - 썰\n") && (r4.text!.match(/chimaera-days/g) ?? []).length === 1, r4.text ?? "");
		check("키메라 속성만 있던 칸은 빼면 칸째 사라짐", setProps("---\nchimaera-count: 2\n---\n글\n", { "chimaera-count": undefined }) === "글\n");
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
	check("업데이트: 일별", rd("옛/일별.md") === "---\nchimaera-count: 1\n---\n보라: 하나\n", rd("옛/일별.md"));
	check("업데이트: 월별", rd("옛/월별.md") === '---\nchimaera-days: ["2024.01.01=1"]\n---\n[24.01.01]\n보라: 하나\n', rd("옛/월별.md"));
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

	console.log(failed ? `\n실패 ${failed}개` : "\n전부 통과");
	process.exit(failed ? 1 : 0);
})();
