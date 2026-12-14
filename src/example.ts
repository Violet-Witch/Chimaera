// 예시 말풍선 코드블록 (3.0.0): ```chimaera-chat
//
// 사용법 노트처럼 설명 사이에 카톡 모양 예시를 보여 줄 때. 진짜 카톡 노트가 아니라서
// 검색·카톡 지우기·업데이트·책갈피는 이 블록을 모름. 말풍선 CSS는 그대로 쓰고 is-example로 작게.
//
//   [24.01.05]        날짜 칩 ([24.01]은 달 칩)
//   보라: 아침 뭐 먹지  이름: 내용 = 새 말풍선
//   둘째 줄           이름 없는 줄 = 바로 위 말풍선에 이어짐
//   나: 좋아           '나' 또는 설정의 '내 이름'이면 오른쪽
import { isMe, paintColors, paintLook, paintSpeaker, textOn } from "./bubbles";

export const EXAMPLE_LANG = "chimaera-chat";

export type ExampleItem =
	| { kind: "day"; text: string }
	| { kind: "month"; text: string }
	| { kind: "msg"; speaker: string; lines: string[] }
	| { kind: "plain"; text: string };

const DAY = /^\[(\d{2}\.\d{2}\.\d{2})\]$/;
const MONTH = /^\[(\d{2}\.\d{2})\]$/;
const SPEAKER = /^([^:\s][^:]{0,29}): (.*)$/;

/** 블록 글을 칩·말풍선으로 나눔 (빈 줄은 말풍선을 끊음) */
export function parseExample(src: string): ExampleItem[] {
	const out: ExampleItem[] = [];
	let cur: Extract<ExampleItem, { kind: "msg" }> | null = null;
	for (const raw of src.split("\n")) {
		const line = raw.trim();
		if (!line) {
			cur = null;
			continue;
		}
		if (DAY.test(line) || MONTH.test(line)) {
			out.push(DAY.test(line) ? { kind: "day", text: line } : { kind: "month", text: line });
			cur = null;
			continue;
		}
		const m = SPEAKER.exec(line);
		if (m) {
			cur = { kind: "msg", speaker: m[1].trim(), lines: [m[2]] };
			out.push(cur);
		} else if (cur) {
			cur.lines.push(line);
		} else {
			out.push({ kind: "plain", text: line });
		}
	}
	return out;
}

export interface ExampleOptions {
	myName: string;
	myNames?: ReadonlySet<string>;
	mineColor: string;
	otherColor: string;
	speakerColors?: Record<string, string>;
	bgColor?: string; // 말풍선 화면 배경색 (3.1.0)
	lookKey?: string; // 테마 탭 겉모양 (3.5.0)
	lookCls?: string[];
}

/** 코드블록 처리기: 말풍선 화면(.chimaera-chat)을 작게 그림 */
export function exampleProcessor(getOpt: () => ExampleOptions) {
	return (src: string, el: HTMLElement) => {
		const opt = getOpt();
		const box = el.createDiv({ cls: "chimaera-chat is-example" });
		paintLook(box, opt.lookKey, opt.lookCls);
		paintColors(box, opt.mineColor, opt.otherColor);
		if (opt.bgColor) {
			box.addClass("chimaera-has-bg");
			box.style.setProperty("--chimaera-chat-bg", opt.bgColor);
			box.style.setProperty("--chimaera-chat-fg", textOn(opt.bgColor) || "inherit");
		}
		let prev = "";
		for (const it of parseExample(src)) {
			if (it.kind === "day" || it.kind === "month") {
				box.createDiv({ cls: `chimaera-chat-${it.kind}`, text: it.text });
				prev = "";
				continue;
			}
			if (it.kind === "plain") {
				box.createDiv({ cls: "chimaera-chat-plain", text: it.text });
				prev = "";
				continue;
			}
			const mine = it.speaker === "나" || isMe(opt, it.speaker);
			const row = box.createDiv({ cls: `chimaera-msg ${mine ? "is-mine" : "is-other"}` });
			paintSpeaker(row, opt.speakerColors, it.speaker === "나" && opt.myName ? opt.myName : it.speaker);
			if (!mine && it.speaker !== prev) row.createDiv({ cls: "chimaera-msg-name", text: it.speaker });
			else row.addClass("is-follow");
			const bubble = row.createDiv({ cls: "chimaera-bubble" });
			it.lines.forEach((l, i) => {
				if (i) bubble.createEl("br");
				bubble.createSpan({ cls: "chimaera-line", text: l });
			});
			prev = it.speaker;
		}
	};
}
