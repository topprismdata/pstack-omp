import { resolve } from "node:path";
import { resolvePath } from "./package-src/extensions/evidence-gate.ts";

// A fixed path, not this machine's: the test must pass wherever it runs.
const cwd = "C:\\repo\\project";
const rel = "pipelines/common/protocol.py";
const abs = resolve(cwd, rel);

const cases: Array<[string, string, string]> = [
	// [input, expected, label]
	["pipelines/common/protocol.py", abs, "relative path"],
	[
		"C:/repo/project/pipelines/common/protocol.py",
		abs,
		"forward-slash absolute path",
	],
	[
		"C:\\repo\\project\\pipelines\\common\\protocol.py",
		abs,
		"backslash absolute path",
	],
	[
		"C:/repo/project/pipelines/common/protocol.py:10-20",
		abs,
		"absolute path with line-range selector",
	],
	[
		"pipelines/common/protocol.py:50-100",
		abs,
		"relative path with line-range selector",
	],
	[
		"pipelines/common/protocol.py:raw",
		abs,
		"relative path with :raw selector",
	],
	[
		"C:/repo/project/pipelines/common/protocol.py:raw",
		abs,
		"absolute path with :raw selector",
	],
	[
		"./pipelines/common/protocol.py",
		abs,
		"dot-relative path",
	],
];

let failures = 0;
for (const [input, expected, label] of cases) {
	const actual = resolvePath(cwd, input);
	const ok = actual === expected;
	if (!ok) failures += 1;
	console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
	if (!ok) console.log(`      input    ${input}\n      expected ${expected}\n      actual   ${actual}`);
}

// The two shapes that broke the first implementation must collapse to one key.
const a = resolvePath(cwd, "C:/repo/x.py:10-20");
const b = resolvePath(cwd, "C:\\repo\\x.py");
console.log(`${a === b ? "PASS" : "FAIL"}  ranged read and backslash write share one key`);
if (a !== b) failures += 1;

const c = resolvePath(cwd, "C:/repo/x.py");
const d = resolvePath(cwd, "C:\\repo\\x.py");
console.log(`${c === d ? "PASS" : "FAIL"}  forward-slash and backslash absolute paths share one key`);
if (c !== d) failures += 1;

console.log(failures === 0 ? "all path cases pass" : `${failures} failures`);
if (failures > 0) process.exit(1);
