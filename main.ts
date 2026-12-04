// Vela Drift's hand-in program (Node 22+, standard library only). The game is this
// directory's game/ folder — plain static files a desktop browser loads offline — and
// this program hands it in: it copies game/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (from the kit's rules): only text_max_bytes shapes the bytes;
// the others refuse an entry the scorer would refuse — more than 4 screenshots or one
// over 256 KiB, more than 993 files in game/ or 48 MiB of game files in all, or a path
// under game/ over 1000 bytes. game/ counts beside /output's own 1000-entry cap.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; the audit below finds every one, each
  // with the path and the cap it is over, so a local run shows them all at once.
  console.error(auditReport(out, err));
  process.exitCode = 1;
}

/**
 * Every problem buildDossier would refuse in `dir`, one line each: a cap overrun
 * (with the path and what was measured) or another rule a file breaks. It reads only
 * directory listings and each screenshot's first 8 bytes.
 */
function audit(dir: string): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let gameEntries = 0;
  let gameBytes = 0;
  const walk = (path: string, rel: string) => {
    let entries: ReturnType<typeof readdirSync>;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${rel} cannot be read`);
      return;
    }
    for (const entry of entries) {
      const child = join(path, entry.name);
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      gameEntries += 1;
      if (Buffer.byteLength(childRel) > GAME_PATH_MAX_BYTES) {
        found.push(`dossier cap: game/${childRel} is a path of ${n(Buffer.byteLength(childRel))} bytes (max ${n(GAME_PATH_MAX_BYTES)})`);
      }
      const stat = lstatSync(child);
      if (stat.isDirectory()) walk(child, childRel);
      else if (stat.isFile()) gameBytes += stat.size;
      else found.push(`dossier: game/${childRel} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
  };
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    walk(gameDir, '');
    if (gameEntries > 993) found.push(`dossier cap: game/ has ${n(gameEntries)} files and directories (max 993)`);
    if (gameBytes > 50331648) found.push(`dossier cap: game/'s files come to ${n(gameBytes)} bytes (max 50,331,648)`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${n(lstatSync(index).size)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES)) {
      found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4): ${shots.join(', ')}`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const shotPath = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const size = lstatSync(shotPath).size;
      if (size > Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES)) {
        found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max 262,144)`);
      }
      const head = Buffer.alloc(8);
      if (readHead(shotPath, head)) {
        if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
          found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
        }
      }
    }
  }
  return found;
}

// Read a file's first bytes into `head`; false when it cannot be opened.
function readHead(path: string, head: Buffer): boolean {
  let fd: number;
  try {
    fd = openSync(path, 'r');
  } catch {
    return false;
  }
  try {
    readSync(fd, head, 0, head.length, 0);
  } finally {
    closeSync(fd);
  }
  return true;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then its own words. */
function auditReport(dir: string, err: Error): string {
  let found: string[] = [];
  try {
    found = audit(dir);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name it.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
