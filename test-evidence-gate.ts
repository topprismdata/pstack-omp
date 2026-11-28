import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import gate, { isVerificationCommand, resolvePath, targetPaths } from "./package-src/extensions/evidence-gate.ts";

type ToolCallEvent = {
	toolName: string;
	toolCallId: string;
	input: Record<string, unknown>;
};
type ToolResultEvent = { toolName: string; toolCallId: string; isError: boolean };
type HookResult = { block?: boolean; reason?: string; continue?: boolean; additionalContext?: string };
type Handler = (event: unknown, ctx: unknown) => unknown;

const handlers = new Map<string, Handler[]>();
const loggerLines: string[] = [];

// Minimal stand-in for ExtensionAPI: only the surface the extension uses.
const pi = {
	on(name: string, fn: Handler) {
		const list = handlers.get(name) ?? [];
		list.push(fn);
		handlers.set(name, list);
	},
	logger: {
		info: (message: string) => {
			loggerLines.push(message);
		},
	},
};

gate(pi as unknown as Parameters<typeof gate>[0]);

const ctx = { cwd: process.cwd() };
const fire = async (name: string, event: unknown): Promise<HookResult | undefined> => {
	for (const handler of handlers.get(name) ?? []) {
		const result = (await handler(event, ctx)) as HookResult | undefined;
		if (result !== undefined) return result;
	}
	return undefined;
};

const dir = mkdtempSync(join(tmpdir(), "pstack-gate-"));
const file = join(dir, "mod.py");
writeFileSync(file, "VALUE = 1\n");

let failures = 0;
const check = (ok: boolean, label: string, extra = "") => {
	if (!ok) failures += 1;
	console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? `\n      ${extra}` : ""}`);
};

const call = (toolName: string, toolCallId: string, input: Record<string, unknown>): ToolCallEvent => ({
	toolName,
	toolCallId,
	input,
});

// 1. write over an unread existing file is refused
{
	const res = await fire(
		"tool_call",
		call("write", "c1", { path: file, content: "VALUE = 2\n" }),
	);
	check(res?.block === true, "write over unread file is blocked", res?.reason);
	check(
		loggerLines.some((line) => line.includes("blocked write")),
		"block is logged",
	);
}

// 2. write over a file the session read is allowed
{
	await fire("tool_call", call("read", "c2", { path: file }));
	const res = await fire(
		"tool_call",
		call("write", "c3", { path: file, content: "VALUE = 2\n" }),
	);
	check(res === undefined, "write after read is allowed");
}

// 3. a ranged read still authorizes the whole-file write
{
	await fire("session_start", {});
	await fire("tool_call", call("read", "c4", { path: `${file}:1-5` }));
	const res = await fire(
		"tool_call",
		call("write", "c5", { path: file, content: "VALUE = 3\n" }),
	);
	check(res === undefined, "ranged read authorizes whole-file write");
}

// 4. a code change without verification asks for evidence at session_stop
{
	await fire("session_start", {});
	await fire("tool_call", call("read", "c6", { path: file }));
	await fire(
		"tool_call",
		call("edit", "c7", { input: `[${file}#A1B2]\nPUT 1.=1:\n+VALUE = 4` }),
	);
	const res = await fire("session_stop", {});
	check(res?.continue === true, "unverified change continues the turn", res?.additionalContext?.slice(0, 80));
}

// 5. a successful verification command clears the demand
{
	await fire("session_start", {});
	await fire("tool_call", call("read", "c8", { path: file }));
	await fire(
		"tool_call",
		call("edit", "c9", { input: `[${file}#A1B2]\nPUT 1.=1:\n+VALUE = 5` }),
	);
	await fire("tool_call", call("bash", "c10", { command: "pytest -q" }));
	const result: ToolResultEvent = { toolName: "bash", toolCallId: "c10", isError: false };
	await fire("tool_result", result);
	const res = await fire("session_stop", {});
	check(res === undefined, "verified change ends the turn");
}

// 6. a failed verification command does not clear the demand
{
	await fire("session_start", {});
	await fire("tool_call", call("read", "c11", { path: file }));
	await fire(
		"tool_call",
		call("edit", "c12", { input: `[${file}#A1B2]\nPUT 1.=1:\n+VALUE = 6` }),
	);
	await fire("tool_call", call("bash", "c13", { command: "pytest -q" }));
	const result: ToolResultEvent = { toolName: "bash", toolCallId: "c13", isError: true };
	await fire("tool_result", result);
	const res = await fire("session_stop", {});
	check(res?.continue === true, "failed verification still demands evidence");
}

// 7. the gate stops nagging after the retry cap
{
	await fire("session_start", {});
	await fire("tool_call", call("read", "c14", { path: file }));
	await fire(
		"tool_call",
		call("edit", "c15", { input: `[${file}#A1B2]\nPUT 1.=1:\n+VALUE = 7` }),
	);
	const first = await fire("session_stop", {});
	const second = await fire("session_stop", {});
	const third = await fire("session_stop", {});
	check(first?.continue === true && second?.continue === true, "gate asks twice");
	check(third === undefined, "gate stops after the retry cap");
}

// 8. a docs-only change does not demand a test run
{
	await fire("session_start", {});
	const doc = join(dir, "notes.md");
	writeFileSync(doc, "# notes\n");
	await fire("tool_call", call("read", "c16", { path: doc }));
	await fire(
		"tool_call",
		call("edit", "c17", { input: `[${doc}#A1B2]\nPUT 1.=1:\n+# notes v2` }),
	);
	const res = await fire("session_stop", {});
	check(res === undefined, "markdown-only change does not demand a test run");
}

// 9. path normalization
{
	const ranged = resolvePath(process.cwd(), "C:/repo/x.py:10-20");
	const backslash = resolvePath(process.cwd(), "C:\\repo\\x.py");
	check(ranged === backslash, "ranged absolute read and backslash write share one key");
}

// 10. the repo's own acceptance gates count as verification
for (const command of [
	"python pipelines/shelf_sdg/28_doc_consistency_check.py",
	"python3 pipelines/shelf_sdg/91_delivery_audit.py",
	"python pipelines/shelf_sdg/90_simready_package_pipeline.py -- --sku demo_classic",
	"python pipelines/common/selftest_runtime_env.py",
	"python -m pytest tests/",
]) {
	await fire("session_start", {});
	await fire("tool_call", call("read", `v-${command}`, { path: file }));
	await fire(
		"tool_call",
		call("edit", `e-${command}`, { input: `[${file}#A1B2]\nPUT 1.=1:\n+VALUE = 9` }),
	);
	await fire("tool_call", call("bash", `b-${command}`, { command }));
	const result: ToolResultEvent = { toolName: "bash", toolCallId: `b-${command}`, isError: false };
	await fire("tool_result", result);
	const res = await fire("session_stop", {});
	check(res === undefined, `acceptance command counts as verification: ${command}`);
}

// 11. a command that only mentions a gate name is not verification
{
	await fire("session_start", {});
	await fire("tool_call", call("read", "v2", { path: file }));
	await fire(
		"tool_call",
		call("edit", "e2", { input: `[${file}#A1B2]\nPUT 1.=1:\n+VALUE = 10` }),
	);
	await fire("tool_call", call("bash", "b2", { command: "grep -r 28_doc_consistency_check pipelines/" }));
	const result: ToolResultEvent = { toolName: "bash", toolCallId: "b2", isError: false };
	await fire("tool_result", result);
	const res = await fire("session_stop", {});
	check(res?.continue === true, "a grep that mentions a gate is not verification");
}

// 12. a mention of a runner name is not a run
for (const command of [
	"grep -rn pytest tests/",
	"echo pytest",
	"ls 28_doc_consistency_check.py",
	"cat pipelines/shelf_sdg/28_doc_consistency_check.py",
	"python pipelines/shelf_sdg/39_after_seed45_pipeline.py",
]) {
	check(!isVerificationCommand(command), `a mention is not a run: ${command}`);
}

// 13. commands that really run something are verification
for (const command of [
	"pytest -q",
	"python -m pytest tests/",
	"python3.11 -m unittest discover",
	"ruff check .",
	"npm test",
	"npm run typecheck",
	"bun run test-evidence-gate.ts",
	"bun test",
	"cargo test",
	"go test ./...",
	"npx tsc --noEmit",
	"uv run pytest",
	"python pipelines/shelf_sdg/28_doc_consistency_check.py",
	"python3 pipelines/shelf_sdg/91_delivery_audit.py",
	"python pipelines/common/selftest_runtime_env.py",
	"python pipelines/shelf_sdg/90_simready_package_pipeline.py -- --sku demo_classic",
	"python -m pytest && echo done",
	"cd repo && pytest -q",
	"PYTHONPATH=. python scripts/ci_check.py",
	"C:/Python/python.exe pipelines/common/doc_consistency_check.py",
	"nohup C:/Python/python.exe pipelines/shelf_sdg/28_doc_consistency_check.py > log.txt 2>&1 &",
	"python pipelines/shelf_sdg/90_simready_package_pipeline.py -- --sku demo_classic",
]) {
	check(isVerificationCommand(command), `runs verification: ${command}`);
}

// 14. an edit payload's path is found even with unusual characters
{
	const paths = targetPaths("edit", { input: "[src/^tmp.py#5637]\nPUT 1.=1:\n+x" });
	check(paths.length === 1 && paths[0] === "src/^tmp.py", "hashline path survives a caret", paths.join(","));

	const multi = targetPaths("edit", {
		input: "[a/one.py#1111]\nPUT 1.=1:\n+x\n[b/two.py#2222]\nPUT 1.=1:\n+y",
	});
	check(multi.length === 2 && multi[0] === "a/one.py" && multi[1] === "b/two.py", "every hashline section is found");

	const short = targetPaths("edit", { input: "[x.py#563]\nPUT 1.=1:\n+x" });
	check(short.length === 0, "a 3-hex tag is not a hashline anchor");
}

rmSync(dir, { recursive: true, force: true });
console.log(failures === 0 ? "all gate cases pass" : `${failures} failures`);
if (failures > 0) process.exit(1);
