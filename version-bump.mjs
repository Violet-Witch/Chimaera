// `npm version patch|minor|major|x.y.z`를 쓰면 npm이 package.json 버전을 올린 뒤
// 이 스크립트를 불러요. 같은 버전을 manifest.json에도 넣어요.
import { readFileSync, writeFileSync } from "node:fs";

const version = process.env.npm_package_version;
if (!version) {
  console.error("npm version으로 실행해 주세요.");
  process.exit(1);
}

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
manifest.version = version;
writeFileSync("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(`manifest.json -> ${version}`);
