// 폴더 고르기 규칙 (순수 계산)
//
// selected: 앞 체크. 그 폴더 자신
// deep:     하위까지. 그 폴더 안쪽 폴더 전부 (지금 있는 것 + 나중에 생길 것). 자기 자신은 아님
// off:      뺀 폴더. 위쪽의 하위까지에 딸려 들어온 폴더를 하나만 끈 것. 그 안쪽도 같이 빠짐
//
// 겹칠 때는 가까운 쪽이 이김: 자기 자신 → 바로 위 → 그 위 … 순서로 올라가며 처음 걸린 것을 따름

/** 이 폴더가 고른 범위에 들어가는지 */
export function folderIn(path: string, selected: string[], deep: string[], off: string[]): boolean {
	if (selected.includes(path)) return true;
	if (off.includes(path)) return false;
	return inheritedFrom(path, deep, off) !== undefined;
}

/** 위쪽 폴더의 하위까지에 딸려 들어와 있으면 그 위쪽 폴더. 중간에 뺀 폴더가 끼어 있으면 undefined */
export function inheritedFrom(path: string, deep: string[], off: string[]): string | undefined {
	let p = path;
	while (p.includes("/")) {
		p = p.slice(0, p.lastIndexOf("/"));
		if (deep.includes(p)) return p;
		if (off.includes(p)) return undefined;
	}
	return undefined;
}

const under = (p: string, folder: string) => p.startsWith(folder + "/");

export interface Picked {
	selected: string[];
	deep: string[];
	off: string[];
}

/** 폴더 체크 켜기: 자기 자신 + (안쪽 폴더가 있으면) 하위까지. 안쪽에 따로 꺼 둔 것은 다시 켜짐 */
export function checkFolder(path: string, hasKids: boolean, cur: Picked): Picked {
	let { selected, deep } = cur;
	const off = cur.off.filter((x) => x !== path && !under(x, path));
	// 위쪽 하위까지에 다시 딸려 들어가면 따로 적을 필요 없음
	if (inheritedFrom(path, deep, off) === undefined) {
		if (!selected.includes(path)) selected = [...selected, path];
		if (hasKids && !deep.includes(path)) deep = [...deep, path];
	}
	return { selected, deep, off };
}

/** 폴더 체크 끄기: 자기 자신과 안쪽 전부. 위쪽 하위까지에 딸려 있던 폴더면 '뺀 폴더'로 적어 둠 */
export function uncheckFolder(path: string, cur: Picked): Picked {
	const out = (x: string) => x !== path && !under(x, path);
	const selected = cur.selected.filter(out);
	const deep = cur.deep.filter(out);
	let off = cur.off.filter(out);
	if (inheritedFrom(path, deep, off) !== undefined) off = [...off, path];
	return { selected, deep, off };
}

/** 하위까지 켜기·끄기 (자기 자신 체크는 그대로) */
export function setDeep(path: string, on: boolean, cur: Picked): Picked {
	if (!on) return { ...cur, deep: cur.deep.filter((x) => x !== path) };
	return {
		selected: cur.selected,
		deep: cur.deep.includes(path) ? cur.deep : [...cur.deep, path],
		off: cur.off.filter((x) => !under(x, path)),
	};
}

/** 고른 목록에서 keep이 거짓인 경로를 뺌 (지워진 폴더가 "n개 고름"에 남지 않게) */
export function keepFolders(cur: Picked, keep: (path: string) => boolean): Picked {
	return { selected: cur.selected.filter(keep), deep: cur.deep.filter(keep), off: cur.off.filter(keep) };
}

/** 이 폴더와 그 안쪽 경로가 아니면 참 */
export const outside = (folder: string) => (p: string) => p !== folder && !under(p, folder);
