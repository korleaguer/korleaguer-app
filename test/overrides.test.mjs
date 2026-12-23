// package.json의 overrides가 아직 필요한지(korleaguer-app#118).
// overrides는 보안 수정이 들어간 버전을, 그 라이브러리를 가져오는 쪽이 요구하는 버전 대신 쓰게 한다.
// 가져오는 쪽이 나중에 더 새 버전을 요구해도 overrides가 조용히 옛 범위로 끌어내리고, npm과 expo-doctor는 알리지 않는다.
// 그래서 가져오는 쪽의 요구 범위가 overrides를 넣을 때와 달라지면 여기서 알린다.
// 실패하면: 새 요구 범위가 수정된 버전을 이미 담는지 본다. 담으면 그 overrides 항목과 아래 줄을 지우고, 아니면 아래 요구 범위를 새 값으로 고친다.
// 실행: node --test "test/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function json(file) {
  return JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
}

const overrides = json("../package.json").overrides ?? {};
const installed = json("../package-lock.json").packages;

// 가져오는 쪽, 덮는 라이브러리, overrides를 넣을 때 가져오는 쪽이 요구하던 범위, 수정된 버전
const CASES = [
  { parent: "simple-plist", name: "plist", required: "^3.0.5", fixed: "5.0.1 이상" },
  { parent: "@expo/fingerprint", name: "minimatch", required: "^10.2.6", fixed: "11.0.14 이상" },
];

describe("package.json overrides", () => {
  it("overrides 항목마다 아래 검사가 있다", () => {
    assert.deepEqual(Object.keys(overrides).sort(), CASES.map((c) => c.parent).sort());
  });

  for (const { parent, name, required, fixed } of CASES) {
    it(`${parent}가 요구하는 ${name} 범위가 그대로다`, () => {
      assert.ok(overrides[parent]?.[name], `overrides에 ${parent} > ${name}이 없습니다`);
      const copies = Object.entries(installed).filter(([path]) => path.endsWith(`node_modules/${parent}`));
      assert.notEqual(copies.length, 0, `${parent}가 더는 설치되지 않습니다. overrides에서 지웁니다`);
      for (const [path, pkg] of copies) {
        assert.equal(
          pkg.dependencies?.[name],
          required,
          `${path}(${pkg.version})가 요구하는 ${name} 범위가 바뀌었습니다. 수정된 버전(${fixed})을 담으면 overrides를 지웁니다`,
        );
      }
    });
  }
});
