import JSZip from "jszip";
import { getSession } from "@/lib/session";
import { store } from "@/lib/store";
import { scaffold } from "@/lib/scaffold";
import { studio } from "@/lib/studio";

export const dynamic = "force-dynamic";
/** Export the current version as a complete repository: the site, docs, brand tokens, deploy config, token and contract records. No lock in. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await getSession();
  const { id } = await params;
  const project = await store.getProject(id, owner).catch(() => null);
  const v = project?.versions.find((x) => x.n === project.current);
  if (!project || !v) return Response.json({ error: "Nothing to export yet" }, { status: 404 });
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
  const zip = new JSZip(), root = zip.folder(slug)!; // one top folder, so unzipping never spills files
  for (const [p, c] of Object.entries(scaffold(project))) root.file(p, c);
  // Contracts written in the Studio: the exact source, the ABI and how each was checked. They are the creator's to audit and keep.
  for (const c of await studio.list(project.id).catch(() => [])) {
    root.file(`contracts/studio/${c.name}.sol`, c.source); root.file(`contracts/studio/${c.name}.abi.json`, JSON.stringify(c.abi, null, 2) + "\n");
    root.file(`contracts/studio/${c.name}.md`, `# ${c.name}\n\nWritten by AI in the Promis Contract Studio. NOT audited. Passing the checks below does not mean it is safe.\n\n${c.summary}\n\n${c.deployed ? `Deployed at \`${c.deployed.address}\` on Robinhood Chain (transaction ${c.deployed.txHash}).` : "Not deployed."}\n\n## Who can do what\n\n${c.powers.map((x) => `- ${x}`).join("\n")}\n\n## What can go wrong\n\n${c.risks.map((x) => `- ${x}`).join("\n")}\n\n## Checks\n\nCompiler: solc ${c.compiler}, optimizer on with 200 runs, EVM version paris, metadata hash none. Source sha256 \`${c.sourceSha256}\`.\n\nScenarios run on a private chain (${c.report.scenarios.filter((s) => s.ok).length} of ${c.report.scenarios.length} passed):\n\n${c.report.scenarios.map((s) => `- ${s.ok ? "ok" : "FAILED"}: ${s.name}${s.ok ? "" : ` (${s.detail})`}`).join("\n")}\n`);
    root.file(`contracts/studio/${c.name}.scenarios.json`, JSON.stringify(c.scenarios, null, 2) + "\n");
  }
  const buf = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  return new Response(buf as unknown as BodyInit, { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${slug}-v${v.n}.zip"` } });
}
