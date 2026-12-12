/** A project's name from what the creator wrote: the first line with words, without markdown marks, on one line, at most 60 characters.
 *  A brief that opens "# EMERALD ADVENTURE" is called "Emerald Adventure"; the name never carries a line break into a file it is written in. */
export function titleOf(text: string, fallback = "A world"): string {
  const line = text.split(/\r?\n/).map((l) => l.replace(/^[\s#>*\-_=|`~]+/, "").replace(/[*_`~]+/g, "").replace(/\s+/g, " ").trim()).find((l) => /[\p{L}\p{N}]/u.test(l)) ?? "";
  let t = line.replace(/^(?:create|make|build|skapa|bygg)\s+(?:me\s+)?(?:a|an)\s+/i, "").slice(0, 60).trim();
  if (t.length > 3 && t === t.toUpperCase() && /[A-Z]/.test(t)) t = t.toLowerCase().replace(/(^|[\s:(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()); /* SHOUTING becomes Title Case */
  return t.replace(/[<>&"]/g, "") || fallback;
}
