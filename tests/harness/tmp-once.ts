/* Front Q2: one unpacked browser for every test run. @sparticuz/chromium unpacks itself into os.tmpdir() unless a copy is already there; the
   session's sandbox gave each run a fresh temporary folder, so every run unpacked another browser (8 GB of copies filled the disk on
   29 Nov). Where the machine has a $HOME/tmp (a shared test machine), the tests share one folder in it, so the copy is unpacked once and found
   after. It is kept outside the project on purpose: files can not be deleted inside the connected folder, and the stores the tests use
   delete their own temporary files (a TMPDIR inside the project made the Telegram tests fail with EPERM). */
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
const home = process.env.HOME ?? "", root = path.resolve(__dirname, "..", ".."), base = home ? path.join(home, "tmp") : "";
const inProject = (p: string) => !!p && path.resolve(p).startsWith(root + path.sep);
if (!process.env.VERCEL && base && existsSync(base) && !inProject(base)) { const shared = path.join(base, "promis-shared"); try { mkdirSync(shared, { recursive: true }); process.env.TMPDIR = shared; process.env.TMP = shared; process.env.TEMP = shared; } catch { /* the default stands */ } }
