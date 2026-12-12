/**
 * Versions of a world that went into the running world live (the world assistant's changes, posted as promis-world-ops): the Lab keeps the
 * running world for them instead of opening it again. A version is marked before its files arrive, and unmarked if the world could not take it.
 */
const LIVE = new Set<string>();
export const markLive = (project: string, n: number) => { LIVE.add(`${project}:${n}`); };
export const unmarkLive = (project: string, n: number) => { LIVE.delete(`${project}:${n}`); };
export const isLive = (project: string, n: number | undefined) => n !== undefined && LIVE.has(`${project}:${n}`);
/**
 * The frames that run the world itself: the Lab's live preview. A play-test or a runtime review runs its own hidden copy of the world beside
 * it, and a change, a camera move or a question meant for the running world must never reach (or be answered by) one of those.
 */
export const worldFrames = (doc: Document = document): HTMLIFrameElement[] => { const all = Array.from(doc.querySelectorAll("iframe")), live = all.filter((f) => (f.getAttribute("title") ?? "").startsWith("Live preview of")); return live.length ? live : all.filter((f) => !/^(Play-test|Runtime review)$/.test(f.getAttribute("title") ?? "")); };
/** Whether a window message came from the running world itself: any other window (another tab, a page that frames the Lab, a play-test copy) is never listened to, so nothing it posts can ask for a change, a reply or a spend. */
export const fromWorld = (e: { source: unknown }, doc: Document = document): boolean => !!e.source && worldFrames(doc).some((f) => f.contentWindow === e.source);
export const postWorld = (msg: Record<string, unknown>, doc: Document = document) => { for (const f of worldFrames(doc)) try { f.contentWindow?.postMessage(msg, "*"); } catch { /* a frame that went away */ } };
/**
 * Whether the running world keeps running for a new set of files: a change that went in live (or only moved what is placed, or only what
 * lives in the world) keeps it; anything else opens the new files. Weighed against the files of the version before, not the files the frame
 * opened, so a chain of live changes never turns into a reload.
 */
export const keepRunning = (prev: Record<string, string> | null, next: Record<string, string>, inPlace: (a: Record<string, string>, b: Record<string, string>) => boolean, live: boolean) => !!prev && prev !== next && (live || inPlace(prev, next));
/** What a job waiting for a yes costs: the price of the plan the creator says yes to (its models included), else the first quote. */
export const askPrice = (j: { quote: { credits: number }; price?: number | null }) => j.price ?? j.quote.credits;
