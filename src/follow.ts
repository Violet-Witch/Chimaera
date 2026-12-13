// 책갈피·답장 링크(#^블록)와 검색 결과로 카톡 노트의 그 메시지까지 데려가기 (읽기 모드).
// 긴 노트(년별)는 옵시디언이 보이는 곳 근처만 그리고 나머지 높이는 어림으로 잡아서,
// 한 번 스크롤한 뒤에 위쪽이 그려지거나 말풍선·인용 상자가 늦게 채워지면 자리가 밀림.
// 그래서 그 말풍선이 화면 가운데에서 멈출 때까지 몇 번 다시 맞춤.

/** "#^k240105-001" → "k240105-001". 블록 링크가 아니면 null */
export function blockIdOf(subpath: unknown): string | null {
	if (typeof subpath !== "string") return null;
	const m = /^#\^([A-Za-z0-9-]+)$/.exec(subpath.trim());
	return m ? m[1] : null;
}

type EState = { subpath?: unknown } | null | undefined;
type ViewProto = { setEphemeralState?: (this: unknown, s: EState) => unknown };

/**
 * 노트 보기의 setEphemeralState를 감싸서 블록 링크로 열릴 때 알려 줌.
 * 옵시디언 동작은 그대로 하고 나서 onBlock을 부름. 되돌리는 함수를 돌려줌
 */
export function watchBlockLinks(proto: ViewProto, onBlock: (view: unknown, id: string) => void): () => void {
	const orig = proto.setEphemeralState;
	if (typeof orig !== "function") return () => {};
	const wrapped = function (this: unknown, s: EState) {
		const out = orig.call(this, s);
		const id = blockIdOf(s?.subpath);
		if (id) {
			try {
				onBlock(this, id);
			} catch (e) {
				console.error("Chimaera:", e);
			}
		}
		return out;
	};
	proto.setEphemeralState = wrapped;
	return () => {
		if (proto.setEphemeralState === wrapped) proto.setEphemeralState = orig;
	};
}

export interface SettleRoot {
	getBoundingClientRect(): { top: number };
	addEventListener(type: string, fn: () => void, opt?: unknown): void;
	removeEventListener(type: string, fn: () => void): void;
}
export interface SettleEl {
	getBoundingClientRect(): { top: number };
	scrollIntoView(opt?: unknown): void;
}

const STOP_EVENTS = ["wheel", "touchstart", "keydown", "mousedown"];

/**
 * find()가 돌려주는 요소를 화면 가운데로. 자리가 밀리면 다시 맞추고, 자리가 두 번 연달아 그대로면 done.
 * 요소가 아직 안 그려졌으면 nudge()(그 줄로 옮기기)를 부르고 기다림. 사용자가 스크롤하면 멈춤
 */
export function settleScroll(
	root: SettleRoot,
	find: () => SettleEl | null,
	opt: { done?: (el: SettleEl) => void; nudge?: () => void; tries?: number; wait?: (fn: () => void, ms: number) => void } = {},
): void {
	const wait = opt.wait ?? ((fn, ms) => window.setTimeout(fn, ms));
	let left = opt.tries ?? 25;
	let still = 0;
	let last: number | null = null;
	let stopped = false;
	const stop = () => (stopped = true);
	for (const e of STOP_EVENTS) root.addEventListener(e, stop, { passive: true });
	const finish = (el: SettleEl | null) => {
		for (const e of STOP_EVENTS) root.removeEventListener(e, stop);
		if (el && !stopped) opt.done?.(el);
	};
	const step = () => {
		if (stopped) return finish(null);
		const el = find();
		if (!el) {
			if (left % 4 === 0) opt.nudge?.();
		} else {
			// 맞춘 뒤 자리를 재서, 앞 단계와 같은 자리가 두 번 이어지면 멈춘 걸로 봄
			el.scrollIntoView({ block: "center" });
			const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top;
			still = last !== null && Math.abs(top - last) <= 2 ? still + 1 : 0;
			last = top;
			if (still >= 2) return finish(el);
		}
		if (--left <= 0) return finish(el);
		wait(step, 100);
	};
	step();
}
