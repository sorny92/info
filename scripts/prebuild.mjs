#!/usr/bin/env node
/**
 * Prebuild step for the Astro site.
 *
 * Transforms the raw markdown sources in `markdown/` into the generated
 * content collection in `src/content/docs/`:
 *   - splits the `$$------------$$` title separator into a YAML `title`
 *   - wraps bare mermaid gantt diagrams in ```mermaid fences (rendered
 *     client-side by the script in DocLayout.astro)
 *   - rewrites local `assets/...` image references to public URLs and copies
 *     the image files into `public/assets/`
 *   - stamps every document with its last git commit date (`lastModified`)
 *
 * Run via `npm run prebuild` (also invoked by `npm run dev` / `npm run build`).
 */
import { execFileSync } from 'node:child_process';
import {
	cpSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARKDOWN_DIR = path.join(ROOT, 'markdown');
const OUTPUT_DIR = path.join(ROOT, 'src', 'content', 'docs');
const PUBLIC_DIR = path.join(ROOT, 'public');
/** Must match `base` in astro.config.mjs. */
const BASE = '/info';
const TITLE_SEPARATOR = '$$------------$$';
const FALLBACK_TITLE = 'Un documento de sorny92';

/** Lists every file under `markdown/`, as paths relative to it. */
function walk(dir) {
	const result = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			result.push(...walk(full));
		} else {
			result.push(path.relative(MARKDOWN_DIR, full));
		}
	}
	return result;
}

function slugify(text) {
	return text
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** `Politics - Política/remigracion.md` → `politics-politica/remigracion` */
function docSlug(relPath) {
	const parsed = path.parse(relPath);
	const folders = parsed.dir.split(path.sep).filter(Boolean).map(slugify);
	return [...folders, slugify(parsed.name)].join('/');
}

function gitLastModified(repoRelPath) {
	try {
		return execFileSync('git', ['log', '-1', '--format=%aI', '--', repoRelPath], {
			cwd: ROOT,
			encoding: 'utf8',
		}).trim();
	} catch {
		return '';
	}
}

/** Wraps a bare `gantt` diagram (optionally preceded by `--- config: ---`) in a mermaid fence. */
function wrapMermaid(body) {
	const lines = body.split('\n');
	const start = lines.findIndex((line) => /^\s*gantt\s*$/.test(line));
	if (start === -1) return body;
	let fenceStart = start;
	// Include the `---\nconfig:\n---` frontmatter directly above the diagram.
	if (
		lines[start - 3]?.trim() === '---' &&
		lines[start - 2]?.trim() === 'config:' &&
		lines[start - 1]?.trim() === '---'
	) {
		fenceStart = start - 3;
	}
	return [...lines.slice(0, fenceStart), '```mermaid', ...lines.slice(fenceStart), '```'].join('\n');
}

/** Copies every `assets/` directory under markdown/ into public/assets/, preserving its location. */
function copyImageAssets() {
	const publicAssets = path.join(PUBLIC_DIR, 'assets');
	rmSync(publicAssets, { recursive: true, force: true });
	for (const rel of walk(MARKDOWN_DIR)) {
		const parts = rel.split(path.sep);
		const idx = parts.lastIndexOf('assets');
		if (idx === -1) continue;
		// markdown/<...>/assets/<file>  →  public/assets/<...>/<file>
		const target = path.join(publicAssets, ...parts.slice(0, idx), ...parts.slice(idx + 1));
		mkdirSync(path.dirname(target), { recursive: true });
		cpSync(path.join(MARKDOWN_DIR, rel), target);
	}
}

/** Rewrites `](assets/...)` references to their public URL under `BASE`. */
function rewriteAssetRefs(body, dirRel) {
	const prefix = `${BASE}/assets/${dirRel ? dirRel + '/' : ''}`;
	return body.replace(/\]\(assets\//g, `](${prefix}`);
}

function main() {
	rmSync(OUTPUT_DIR, { recursive: true, force: true });
	copyImageAssets();

	const mdFiles = walk(MARKDOWN_DIR).filter((rel) => rel.endsWith('.md'));
	for (const rel of mdFiles) {
		const raw = readFileSync(path.join(MARKDOWN_DIR, rel), 'utf8');
		const dirRel = path.dirname(rel) === '.' ? '' : path.dirname(rel);

		// Title = the first non-empty line before the separator (an ATX heading
		// like `# Title`, or a plain-text title line). Body = everything after
		// that title line, minus the separator itself. Using just the first line
		// (rather than "everything before the separator") keeps documents that
		// mistakenly place the separator further down from swallowing whole
		// sections into the index menu title.
		const lines = raw.split('\n');
		const sepIndex = lines.findIndex((line) => line.trim() === TITLE_SEPARATOR);
		let title;
		let body;
		if (sepIndex === -1) {
			title = FALLBACK_TITLE;
			body = raw;
		} else {
			let titleIndex = 0;
			while (titleIndex < sepIndex && lines[titleIndex].trim() === '') titleIndex++;
			const hasTitle = titleIndex < sepIndex;
			title = hasTitle ? lines[titleIndex].replace(/^#+\s*/, '').trim() : '';
			const bodyLines = lines.filter((_, i) => i > titleIndex && i !== sepIndex);
			while (bodyLines.length > 0 && bodyLines[0].trim() === '') bodyLines.shift();
			body = bodyLines.join('\n');
		}
		if (!title) title = FALLBACK_TITLE;

		body = wrapMermaid(body);
		body = rewriteAssetRefs(body, dirRel);

		const frontmatter = [
			'---',
			`title: ${JSON.stringify(title)}`,
			`slug: ${JSON.stringify(docSlug(rel))}`,
			`folder: ${JSON.stringify(dirRel)}`,
			`lastModified: ${JSON.stringify(gitLastModified(`markdown/${rel}`))}`,
			'---',
			'',
			body,
		].join('\n');

		const target = path.join(OUTPUT_DIR, rel);
		mkdirSync(path.dirname(target), { recursive: true });
		writeFileSync(target, frontmatter);
	}
	console.log(`prebuild: wrote ${mdFiles.length} documents to ${path.relative(ROOT, OUTPUT_DIR)}`);
}

main();