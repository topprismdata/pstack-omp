#!/usr/bin/env bun
/**
 * Install the pstack methodology into oh-my-pi (omp)'s native capability roots.
 *
 * Sources
 *   upstream/pstack/skills/**            vendored from cursor/plugins (MIT, Lauren Tan)
 *   upstream/cursor-team-kit/skills/**    three skills pstack references
 *   package-src/**                       authored for omp: extension, rules, skills
 *
 * Output (default: ~/.omp/agent)
 *   skills/<name>/SKILL.md                native skills provider (priority 100)
 *   rules/<name>.md                       native rules provider -> TTSR bucket
 *   extensions/evidence-gate.ts           native extensions provider
 *
 * Rewrites applied to vendored markdown:
 *   ../<skill>/SKILL.md        -> skill://<skill>
 *   ../<skill>/<path>          -> skill://<skill>/<path>
 *   references/, playbooks/    -> skill://<this skill>/<dir>/
 *   ../../docs/guide/<f>       -> skill://pstack-omp-adapter/guide/<f>
 *   ../../README.md            -> skill://pstack-omp-adapter/README.md
 *   ../../docs/harness/...     -> skill://pstack-omp-adapter/claude-code-adapter.md
 *   ~/.cursor/skills/          -> ~/.omp/agent/skills/
 *   .cursor/skills/            -> .omp/skills/
 *   ~/.cursor/rules/<x>.mdc    -> ~/.omp/agent/rules/<x>.md
 *   ~/.cursor/projects/...     -> ~/.omp/agent/sessions/
 *
 * `disable-model-invocation: true` is kept: upstream marks most pstack skills
 * slash-invoked only, and omp's equivalent keeps them out of the model catalog
 * while leaving them readable through skill://<name> and /skill:<name>.
 */
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir);
const UPSTREAM = join(ROOT, "upstream");
const SRC = join(ROOT, "package-src");
const OUT = process.argv[2] ?? join(process.env.USERPROFILE ?? join(ROOT, ".."), ".omp", "agent");

const ADAPTER = "skill://pstack-omp-adapter";
const ADAPTER_LINE =
	`In oh-my-pi, read [the omp adapter](${ADAPTER}) once per session before you follow this skill. It maps the Cursor names in pstack skills to omp.\n\n`;

/** Skills whose body mentions Cursor-only tooling and therefore need the adapter pointer. */
const NEEDS_ADAPTER = /Cursor|\bTask\b subagent|AskQuestion|Bugbot|Automations|\.cursor\/|~\/\.cursor\/|generalPurpose|environment: "cloud"/;

/** Verbatim rewrites of Cursor-specific sentences. */
const SENTENCE_REWRITES: Array<[RegExp, string]> = [
	[
		/Bundled skills live at `\.\.\/<name>\/SKILL\.md` from this file, so put this file's absolute path in every `poteto-agent` prompt\./,
		"Bundled skills are addressed as `skill://<name>`. Give every `poteto-agent` the string `skill://poteto-mode`.",
	],
	[
		/search `~\/\.cursor\/plugins\/` for a file whose path ends in `skills\/poteto-mode\/SKILL\.md`/,
		"read `skill://poteto-mode`",
	],
	[
		/If no such file exists, stop and tell your parent\./,
		"If it cannot be read, stop and tell your parent.",
	],
	[
		/Your skill catalog hides this skill, so a missing catalog entry does not mean pstack is absent\./,
		"A missing catalog entry does not mean pstack is absent; read the `skill://` URI directly.",
	],
];

async function walk(dir: string): Promise<string[]> {
	const out: string[] = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...(await walk(full)));
		else out.push(full);
	}
	return out;
}

function rewriteLinks(body: string, skillName: string): string {
	// links that point out of the guide directory into the skill tree
	body = body.replace(/\]\(\.\.\/\.\.\/skills\/([a-z0-9-]+)\/SKILL\.md\)/g, "](skill://$1)");
	body = body.replace(/\]\(\.\.\/\.\.\/skills\/([a-z0-9-]+)\/(.+?)\)/g, "](skill://$1/$2)");
	body = body.replace(/\]\(\.\.\/harness\/claude-code\.md\)/g, `](${ADAPTER}/claude-code-adapter.md)`);
	body = body.replace(/\]\(\.\.\/([a-z0-9-]+)\/SKILL\.md\)/g, "](skill://$1)");
	body = body.replace(/\]\(\.\.\/([a-z0-9-]+)\/(.+?)\)/g, "](skill://$1/$2)");
	body = body.replace(/\]\(\.\.\/\.\.\/docs\/guide\/([^)]+)\)/g, `](${ADAPTER}/guide/$1)`);
	body = body.replace(/\]\(\.\.\/\.\.\/docs\/harness\/claude-code\.md\)/g, `](${ADAPTER}/claude-code-adapter.md)`);
	body = body.replace(/\]\(\.\.\/\.\.\/README\.md\)/g, `](${ADAPTER}/README.md)`);
	body = body.replace(/\]\((references|playbooks|scripts)\//g, `](skill://${skillName}/$1/`);
	// bare backticked relative paths inside prose: `playbooks/x.md`
	body = body.replace(/`((?:references|playbooks|scripts)\/[^`]+)`/g, "`skill://" + skillName + "/$1`");
	body = body.replace(/~\/\.cursor\/skills\//g, "~/.omp/agent/skills/");
	body = body.replace(/\.cursor\/skills\//g, ".omp/skills/");
	body = body.replace(/~\/\.cursor\/rules\/pstack-models\.mdc/g, "~/.omp/agent/rules/pstack-models.md");
	body = body.replace(/~\/\.cursor\/projects\/[^/\s]+\/agent-transcripts\//g, "~/.omp/agent/sessions/");
	for (const [pattern, replacement] of SENTENCE_REWRITES) body = body.replace(pattern, replacement);
	return body;
}

function frontmatterName(src: string): string {
	const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src);
	if (!m) return "";
	const n = /^name:\s*(.+)$/m.exec(m[1]);
	return n ? n[1].trim() : "";
}

async function copySkill(srcDir: string, destRoot: string, skillName: string): Promise<void> {
	const dest = join(destRoot, skillName);
	await rm(dest, { recursive: true, force: true });
	await cp(srcDir, dest, { recursive: true });
	for (const file of await walk(dest)) {
		if (!file.endsWith(".md")) continue;
		let body = await readFile(file, "utf8");
		const isSkillFile = file.endsWith(join(skillName, "SKILL.md"));
		body = rewriteLinks(body, skillName);
		if (isSkillFile && NEEDS_ADAPTER.test(body) && !body.includes(ADAPTER)) {
			const head = /^(---\r?\n[\s\S]*?\r?\n---\r?\n)/.exec(body);
			if (head) body = head[1] + "\n" + ADAPTER_LINE + body.slice(head[1].length);
		}
		await writeFile(file, body, "utf8");
	}
}

async function copyTree(srcDir: string, destDir: string): Promise<void> {
	if (!existsSync(srcDir)) return;
	await mkdir(dirname(destDir), { recursive: true });
	await cp(srcDir, destDir, { recursive: true });
}

/** Guide files live inside the adapter skill; make their sibling links absolute. */
async function rewriteGuide(dir: string, guideName: string): Promise<void> {
	for (const file of await walk(dir)) {
		if (!file.endsWith(".md")) continue;
		let body = await readFile(file, "utf8");
		body = rewriteLinks(body, "pstack-omp-adapter");
		// keep the anchor inside the link target, and do not add a second paren
		body = body.replace(/\]\((\.\/)?([A-Za-z0-9_-]+\.md)(#[^)]*)?\)/g, `](${ADAPTER}/${guideName}/$2$3)`);
		// Cursor-only artifacts: the omp equivalents are the task agents, and the
		// benny automation pack has no omp counterpart at all.
		body = body.replace(/\]\(\.\.\/\.\.\/agents\/comment-sicko\.md\)/g, "the `comment-sicko` task agent");
		body = body.replace(/\]\(\.\.\/\.\.\/agents\/poteto-agent\.md\)/g, "the `poteto-agent` task agent");
		body = body.replace(/\]\(\.\.\/\.\.\/automations\/benny\/README\.md\)/g, "the upstream benny automation pack");
		body = body.replace(/\]\(\.\.\/\.\.\/automations\/benny\/FOR_AGENTS\.md\)/g, "the upstream benny automation pack");
		if (file.endsWith("01-setup.md")) body = rewriteSetupSections(body);
		await writeFile(file, body, "utf8");
	}
}

/**
 * The upstream setup page tells the reader to install the plugin from Cursor's
 * marketplace, and names Cursor model slugs. In omp the plugin is this package:
 * it is already installed, and the roles live in `config.yml`.
 */
function rewriteSetupSections(body: string): string {
	return rewriteModelSection(rewriteInstallSection(body));
}

/**
 * The upstream setup page tells the reader to install the plugin from Cursor's
 * marketplace. In omp the plugin is this package: it is already installed, and
 * the install step is "read the adapter".
 */
function rewriteInstallSection(body: string): string {
	const start = body.indexOf("## Install the plugin");
	if (start < 0) return body;
	const end = body.indexOf("## ", start + 3);
	if (end < 0) return body;
	const replacement = `## Install the plugin

In oh-my-pi, pstack is this package: the skills, the two rules, and the evidence-gate
extension are already installed under \`~/.omp/agent/\`. There is no marketplace step and
no command to run.

Read [the omp adapter](${ADAPTER}/SKILL.md) once. It maps every Cursor name in this
guide to an omp tool, skill address, or agent, so the rest of the guide reads normally.

`;
	// the intro above the heading still promises "one command"; fix it too, so the
	// page does not argue with the section under it
	const intro = body
		.slice(0, start)
		.replace(
			/In this page you install the plugin, pick which models pstack uses, and run your first task\. Setup is one command plus a short conversation\./,
			"In this page you confirm the install, pick which models pstack uses, and run your first task. Setup is a short conversation.",
		);
	return intro + replacement + body.slice(end);
}

/**
 * The upstream guide names Cursor model slugs (Opus 5.5, Fable 5.2) and an
 * always-applied rule file. omp has neither: roles live in `modelRoles` in
 * `config.yml`, and the rule file is only the human-readable record.
 */
function rewriteModelSection(body: string): string {
	const start = body.indexOf("## Pick your models");
	if (start < 0) return body;
	const end = body.indexOf("## ", start + 3);
	if (end < 0) return body;
	const replacement = `## Pick your models

Run:

\`\`\`text
/skill:setup-pstack
\`\`\`

[\`/setup-pstack\`](skill://setup-pstack) detects the models you have access to, asks for a
reasoning budget, shows you each role (code delegates, judgment, the review panels), and
asks what you want. Answer the questions. It writes the \`modelRoles\` map in
\`~/.omp/agent/config.yml\`, which is what omp actually reads, and records the same
mapping in \`~/.omp/agent/rules/pstack-models.md\` for you to read.

omp has no per-model defaults, so every role starts unset and takes the model your
session is already using until you name one. The \`large\` budget means \`xhigh\`
reasoning, \`medium\` lowers each role one step to \`high\`, and \`small\` lowers it two to
\`medium\`. No role runs above \`xhigh\`.

You only override what you care about. A role you do not name keeps whatever the
config already had. To restore that, delete the role's line from
\`~/.omp/agent/rules/pstack-models.md\` and re-run \`/skill:setup-pstack\`, which puts
the config back in step with the record.

`;
	return body.slice(0, start) + replacement + body.slice(end);
}

/** The upstream README links into the plugin tree; make those absolute. */
async function rewriteReadme(file: string): Promise<void> {
	let body = await readFile(file, "utf8");
	body = body.replace(/\]\(\.\/docs\/harness\/claude-code\.md\)/g, `](${ADAPTER}/claude-code-adapter.md)`);
	body = body.replace(/\]\(\.\/docs\/guide\/([^)]+)\)/g, `](${ADAPTER}/guide/$1)`);
	body = body.replace(/\]\(\.\/skills\/([a-z0-9-]+)\/SKILL\.md\)/g, "](skill://$1)");
	body = body.replace(/\]\(\.\/skills\/([a-z0-9-]+)\/(.+?)\)/g, "](skill://$1/$2)");
	body = body.replace(/\]\(\.\/agents\/([a-z0-9-]+\.md)\)/g, "](skill://pstack-omp-adapter/agents/$1)");
	body = body.replace(/\]\(\.\/automations\/benny\/\)/g, "the upstream benny automation pack");
	body = body.replace(/\]\(\.\/automations\/benny\/FOR_AGENTS\.md\)/g, "the upstream benny automation pack");
	await writeFile(file, body, "utf8");
}

async function main(): Promise<void> {
	const skillsOut = join(OUT, "skills");
	const rulesOut = join(OUT, "rules");
	const extOut = join(OUT, "extensions");
	await mkdir(skillsOut, { recursive: true });
	await mkdir(rulesOut, { recursive: true });
	await mkdir(extOut, { recursive: true });

	// 1. vendored pstack skills
	const skillsSrc = join(UPSTREAM, "pstack", "skills");
	for (const name of await readdir(skillsSrc)) {
		const dir = join(skillsSrc, name);
		const skillFile = join(dir, "SKILL.md");
		if (!existsSync(skillFile)) continue;
		const declared = frontmatterName(await readFile(skillFile, "utf8")) || name;
		await copySkill(dir, skillsOut, declared);
	}

	// 2. team-kit skills pstack references
	const kitSrc = join(UPSTREAM, "cursor-team-kit", "skills");
	for (const name of ["deslop", "control-ui", "control-cli"]) {
		const dir = join(kitSrc, name);
		if (!existsSync(dir)) continue;
		const declared = frontmatterName(await readFile(join(dir, "SKILL.md"), "utf8")) || name;
		await copySkill(dir, skillsOut, declared);
	}

	// 3. reference material the vendored skills link to
	const adapterDir = join(skillsOut, "pstack-omp-adapter");
	await copyTree(join(UPSTREAM, "pstack", "docs", "guide"), join(adapterDir, "guide"));
	await rewriteGuide(join(adapterDir, "guide"), "guide");
	await copyTree(join(UPSTREAM, "pstack", "README.md"), join(adapterDir, "README.md"));
	await rewriteReadme(join(adapterDir, "README.md"));
	// the README links to the agent definitions; keep them readable next to it
	await copyTree(join(SRC, "agents"), join(adapterDir, "agents"));
	await copyTree(
		join(UPSTREAM, "harness", "pstack", "claude-code", "docs", "harness", "claude-code.md"),
		join(adapterDir, "claude-code-adapter.md"),
	);
	// authored overrides last: they win over the vendored copies
	await copyTree(join(SRC, "skills"), skillsOut);

	// 4. authored omp assets (these override anything vendored)
	await copyTree(join(SRC, "rules"), rulesOut);
	await copyTree(join(SRC, "extensions"), extOut);
	await copyTree(join(SRC, "agents"), join(OUT, "agents"));
	await copyTree(join(UPSTREAM, "pstack", "LICENSE"), join(OUT, "pstack-LICENSE"));

	// 5. drop artifacts this package shipped under older names, so a renamed
	// skill does not linger beside its replacement and get discovered twice
	await removeStale(skillsOut, ["pstack-evidence-loop"]);
	await removeStale(rulesOut, ["no-speculative-claims.md"]);
	await removeStale(extOut, ["pstack-evidence-gate.ts"]);

	const skills = (await readdir(skillsOut)).length;
	const rules = (await readdir(rulesOut)).length;
	console.log(`installed into ${OUT}: ${skills} skills, ${rules} rules`);

	const broken = await findBrokenSkillLinks(skillsOut);
	if (broken.length > 0) {
		console.error(`\n${broken.length} broken skill:// link(s):`);
		for (const b of broken) console.error(`  ${b}`);
		process.exit(1);
	}
	console.log("all skill:// links resolve");
}

/**
 * Remove artifacts this package shipped under an earlier name. A rename that
 * leaves the old copy in place installs two skills with the same content.
 */
async function removeStale(dir: string, names: string[]): Promise<void> {
	for (const name of names) {
		const target = join(dir, name);
		if (!existsSync(target)) continue;
		await rm(target, { recursive: true, force: true });
		console.log(`removed stale ${target}`);
	}
}

/**
 * Every internal link in the shipped markdown must resolve.
 *
 * `skill://` targets are resolved by omp by exact skill name, so `skill://a/../b`
 * and `skill://nonexistent` both open nothing while looking correct in the
 * source. A relative link (`references/x.md`) is only resolvable when the
 * reader knows the skill directory; omp's `skill://` form is the one that
 * always works, so a relative link is reported as broken.
 */
async function findBrokenSkillLinks(skillsOut: string): Promise<string[]> {
	const broken: string[] = [];
	for (const file of await walk(skillsOut)) {
		if (!file.endsWith(".md")) continue;
		const body = await readFile(file, "utf8");
		for (const m of body.matchAll(/\]\(([^)\s]+)\)/g)) {
			const target = m[1];
			if (target.startsWith("http://") || target.startsWith("https://")) continue;
			if (target.startsWith("#")) continue;
			if (target.startsWith("skill://")) {
				const rest = target.slice("skill://".length);
				const hash = rest.indexOf("#");
				const path = hash < 0 ? rest : rest.slice(0, hash);
				const slash = path.indexOf("/");
				const name = slash < 0 ? path : path.slice(0, slash);
				const inner = slash < 0 ? "" : path.slice(slash + 1);
				const skillDir = join(skillsOut, name);
				if (!existsSync(skillDir)) {
					broken.push(`${file}: ${target} (no such skill "${name}")`);
					continue;
				}
				if (inner === "") {
					if (!existsSync(join(skillDir, "SKILL.md"))) {
						broken.push(`${file}: ${target} (skill "${name}" has no SKILL.md)`);
					}
					continue;
				}
				if (inner.split("/").includes("..")) {
					broken.push(`${file}: ${target} (path traversal in target)`);
					continue;
				}
				if (!existsSync(join(skillDir, inner))) {
					broken.push(`${file}: ${target} (missing file "${inner}")`);
				}
				continue;
			}
			if (!target.startsWith("./") && !target.startsWith("../")) continue;
			// A relative target resolves against the file's own directory; omp
			// announces the skill directory to the model, so this form is fine.
			// Report it only when the file it names does not exist.
			const hash = target.indexOf("#");
			const rel = (hash < 0 ? target : target.slice(0, hash)).replace(/^\.\//, "");
			const resolved = join(dirname(file), rel);
			if (!existsSync(resolved)) {
				broken.push(`${file}: ${target} (missing file "${rel}")`);
			}
		}
	}
	return broken;
}

await main();
