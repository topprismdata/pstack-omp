import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * pstack evidence gate — oh-my-pi port of Lauren Tan's evidence loop.
 *
 * Two hard rules, mapped onto events omp actually honors:
 *
 *  1. Read before modify. A `write` that overwrites an existing file the
 *     agent never read in this session is refused. (`edit` already demands a
 *     read snapshot tag in omp's hashline mode, so it needs no extra gate.)
 *
 *  2. Evidence before delivery. If source code changed and no verification
 *     command succeeded after the last change, the turn is continued with an
 *     explicit demand for command output. This uses `session_stop`, not
 *     `agent_end`: omp treats `agent_end` as notification-only, so a block
 *     returned there would silently do nothing.
 */

/**
 * A command counts as verification when it *runs* a test, linter, type checker,
 * or one of this repo's acceptance gates.
 *
 * Detection is by command word, not by substring. A bare mention is not a run:
 * `grep -rn pytest tests/` and `echo 28_doc_consistency_check.py` verify
 * nothing, and neither does a gate name appearing after `&&` in a search command.
 * So each shell segment is parsed and only its first word (the thing actually
 * executed) is inspected.
 *
 * Gate scripts follow the repo's naming convention: `*_check.py`, `*_gate.py`,
 * `*_audit.py`, `selftest*.py`. A script that only happens to end in
 * `_pipeline.py` is not one: `39_after_seed45_pipeline.py` runs a data
 * pipeline, so crediting it would cancel the delivery gate for the session.
 * The one real gate with that suffix is listed by name.
 */
const RUNNER_COMMANDS = new Set([
	"pytest",
	"unittest",
	"ruff",
	"mypy",
	"pyright",
	"jest",
	"vitest",
	"eslint",
	"tsc",
]);

/** Runner wrappers: the command word, and the sub-commands that count as a test run. */
const WRAPPED_RUNNERS: Record<string, { subs: string[]; runSubs?: string[] }> = {
	cargo: { subs: ["test", "check"] },
	go: { subs: ["test"] },
	npm: { subs: ["test"], runSubs: ["test", "lint", "typecheck"] },
	pnpm: { subs: ["test"], runSubs: ["test", "lint", "typecheck"] },
	yarn: { subs: ["test"], runSubs: ["test", "lint", "typecheck"] },
	bun: { subs: ["test"], runSubs: ["test", "lint", "typecheck"] },
	npx: { subs: ["tsc", "eslint", "jest", "vitest"] },
	uv: { subs: ["run"], runSubs: ["pytest", "unittest", "ruff", "mypy"] },
	poetry: { subs: ["run"], runSubs: ["pytest", "unittest", "ruff", "mypy"] },
	pdm: { subs: ["run"], runSubs: ["pytest", "unittest", "ruff", "mypy"] },
};

const GATE_SCRIPT =
	/(?:^|_)(?:check|gate|audit)\.py$|^selftest[\w-]*\.py$|^(?:\d+_)?simready_package_pipeline\.py$/i;

/**
 * Words that wrap the real command. `nohup python .../28_doc_consistency_check.py`
 * still runs the gate, so the wrapper is skipped before the command word is read.
 */
const WRAPPER_COMMANDS = new Set(["nohup", "time", "env", "sudo", "command", "exec", "nice", "ionice"]);

/** True when the token names one of the repo's acceptance gate scripts. */
function isGateScript(token: string): boolean {
	const cut = Math.max(token.lastIndexOf("/"), token.lastIndexOf("\\"));
	const name = (cut < 0 ? token : token.slice(cut + 1)).toLowerCase();
	return name.endsWith(".py") && GATE_SCRIPT.test(name);
}

/** Split a shell line into the segments that actually execute something. */
function shellSegments(command: string): string[] {
	return command
		.split(/\r?\n|&&|\|\||;|\|/)
		.map(s => s.trim())
		.filter(s => s.length > 0);
}

/** Strip leading `VAR=value` assignments, which are not the executed word. */
function stripAssignments(segment: string): string {
	let rest = segment;
	for (;;) {
		const m = /^([A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S*))\s+/.exec(rest);
		if (!m) return rest;
		rest = rest.slice(m[0].length);
	}
}

/** Strip wrapper commands (`nohup`, `env`, `time`, ...) that precede the real command. */
function stripWrappers(segment: string): string {
	let rest = segment;
	for (;;) {
		const trimmed = stripAssignments(rest);
		const word = trimmed.split(/\s+/)[0] ?? "";
		const cut = Math.max(word.lastIndexOf("/"), word.lastIndexOf("\\"));
		const base = (cut < 0 ? word : word.slice(cut + 1)).toLowerCase().replace(/\.exe$/, "");
		if (!WRAPPER_COMMANDS.has(base)) return trimmed;
		rest = trimmed.slice(word.length).trim();
	}
}

/** True when this shell segment runs a test, a checker, or a repo acceptance gate. */
export function isVerificationCommand(command: string): boolean {
	for (const raw of shellSegments(command)) {
		const segment = stripWrappers(raw);
		if (!segment) continue;
		const tokens = segment.split(/\s+/);
		const word = tokens[0];
		const cut = Math.max(word.lastIndexOf("/"), word.lastIndexOf("\\"));
		const base = (cut < 0 ? word : word.slice(cut + 1)).toLowerCase().replace(/\.exe$/, "");
		const next = tokens[1]?.toLowerCase() ?? "";
		const third = tokens[2]?.toLowerCase() ?? "";

		if (RUNNER_COMMANDS.has(base)) return true;

		const wrapper = WRAPPED_RUNNERS[base];
		if (wrapper) {
			if (wrapper.subs.includes(next)) return true;
			// `run` scripts match by prefix: `test-evidence-gate.ts` is a test script.
			if (next === "run" && wrapper.runSubs?.some(sub => third === sub || third.startsWith(sub))) {
				return true;
			}
		}

		if (isGateScript(word)) return true;

		// `python`, `python3`, `python3.11` are all the interpreter.
		if (/^python[\d.]*$/.test(base) || base === "py") {
			if (next === "-m" && RUNNER_COMMANDS.has((tokens[2] ?? "").toLowerCase())) return true;
			if (tokens.slice(1).some(isGateScript)) return true;
		}
	}
	return false;
}

const CODE_EXTENSIONS = [
	".py",
	".ts",
	".tsx",
	".js",
	".jsx",
	".mjs",
	".cjs",
	".rs",
	".go",
	".java",
	".kt",
	".c",
	".cc",
	".cpp",
	".h",
	".hpp",
	".cs",
	".rb",
	".php",
	".swift",
	".sh",
	".bash",
	".zsh",
	".sql",
	".lua",
	".m",
	".mm",
	".scala",
	".ex",
	".exs",
];

const MAX_STOP_CONTINUATIONS = 2;

export function resolvePath(cwd: string, raw: string): string {
	let value = raw.trim();
	if (!value || value.includes("://")) return value;
	// strip a read-style selector (`file.py:50-100`, `file.py:raw`). The drive colon
	// is followed by a separator, never by a digit/`raw`/`conflicts`, so it is safe.
	const sel = value.search(/:(?:\d|raw\b|conflicts\b|-?\d)/);
	if (sel > 0) value = value.slice(0, sel);
	// resolve() normalizes separators and `.`/`..` on win32, so `C:/a/b.py` and
	// `C:\a\b.py` collapse to one key.
	return resolve(cwd, value);
}

function isCodePath(path: string): boolean {
	const dot = path.lastIndexOf(".");
	if (dot < 0) return false;
	return CODE_EXTENSIONS.includes(path.slice(dot).toLowerCase());
}

/** Collect the file paths a tool call targets, across omp's tool shapes. */
export function targetPaths(toolName: string, input: Record<string, unknown>): string[] {
	const out: string[] = [];
	if (typeof input.path === "string") out.push(input.path);
	if (Array.isArray(input.paths)) {
		for (const p of input.paths) if (typeof p === "string") out.push(p);
	}
	if (toolName === "edit" && typeof input.input === "string") {
		// hashline payload: [src/file.ts#A1B2] sections. The path may contain any
		// character except `]` and `#`, so the class excludes exactly those two.
		for (const m of input.input.matchAll(/\[([^\]#]+?)#[0-9A-Fa-f]{4}\]/g)) {
			if (m[1]) out.push(m[1]);
		}
	}
	return out;
}

export default function pstackEvidenceGate(pi: ExtensionAPI): void {
	const readPaths = new Set<string>();
	const pendingVerify = new Map<string, string>();
	let codeChanged = false;
	let changedFiles: string[] = [];
	let verified = false;
	let continuations = 0;

	pi.on("session_start", async (_event, ctx) => {
		readPaths.clear();
		pendingVerify.clear();
		codeChanged = false;
		changedFiles = [];
		verified = false;
		continuations = 0;
		pi.logger.info("pstack evidence gate loaded");
	});

	pi.on("tool_call", async (event, ctx) => {
		const toolName = event.toolName;
		const input = (event.input ?? {}) as Record<string, unknown>;
		const cwd = ctx.cwd || process.cwd();

		if (toolName === "read") {
			if (typeof input.path === "string") readPaths.add(resolvePath(cwd, input.path));
			return;
		}

		if (toolName === "bash") {
			if (typeof input.command === "string" && isVerificationCommand(input.command)) {
				pendingVerify.set(event.toolCallId, input.command);
			}
			return;
		}

		if (toolName === "write" || toolName === "edit" || toolName === "ast_edit") {
			const paths = targetPaths(toolName, input).map((p) => resolvePath(cwd, p));

			if (toolName === "write") {
				for (const p of paths) {
					if (!p || readPaths.has(p) || !existsSync(p)) continue;
					pi.logger.info(`pstack evidence gate blocked write to ${p}`);
					return {
						block: true,
						reason:
							`[pstack 证据门禁] 拒绝在未读取的情况下覆盖 ${p}。\n` +
							`先用 read 看现有内容和它的调用方，再决定怎么改。`,
					};
				}
			}

			const codePaths = paths.filter(isCodePath);
			if (codePaths.length > 0) {
				codeChanged = true;
				verified = false;
				changedFiles = [...new Set([...changedFiles, ...codePaths])].slice(-20);
			}
		}
	});

	pi.on("tool_result", async event => {
		if (event.isError) {
			pendingVerify.delete(event.toolCallId);
			return;
		}
		if (pendingVerify.has(event.toolCallId)) {
			pendingVerify.delete(event.toolCallId);
			verified = true;
		}
	});

	pi.on("session_stop", async () => {
		pi.logger.info(
			`pstack delivery gate: codeChanged=${codeChanged} verified=${verified} continuations=${continuations}`,
		);
		if (!codeChanged || verified) return;
		if (continuations >= MAX_STOP_CONTINUATIONS) return;
		continuations += 1;

		const files = changedFiles.length ? changedFiles.join(", ") : "(unknown)";
		return {
			continue: true,
			additionalContext:
				`[pstack 交付门禁] 本轮改了 ${files}，但最后一次修改之后没有跑过任何成功的验证命令。\n` +
				`先跑真实验证：测试/静态检查命令（pytest、ruff、mypy、tsc、npm test、bun run test-* 等），` +
				`或本仓的验收脚本（*_check.py、*_gate.py、*_audit.py、selftest*.py）。\n` +
				`注意：命令必须真的执行它，光在命令行里提到脚本名不算。` +
				`把命令和输出摘要贴出来再交付。确实跑不了就说明原因，并给出你已经跑过的替代检查。\n` +
				`交付时给出三段式证据：① 根因与复现命令 ② 修改前后的运行态对比 ③ 未覆盖边界与风险。`,
		};
	});
}
