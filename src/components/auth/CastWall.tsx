/** A wall of characters Promis generated for its own games, drifting in three columns. Purely decorative, and still for reduced motion. */
const S = ["dabble", "fennel", "grizz", "brunda", "bosun", "marlo", "nim", "pip", "thorn", "tock", "vexa", "ledger"].map((n) => `/games/spellshot/portraits/${n}.webp`);
const B = ["dragon", "frostine", "bramble", "grimble", "lyra", "vesper", "warden", "seraphine"].map((n) => `/games/spirebreak/portraits/${n}.webp`);
const COLS = [[S[0], B[0], S[3], B[3], S[6], S[9], B[6]], [B[1], S[1], S[4], B[4], S[7], S[10], B[7]], [S[2], B[2], S[5], B[5], S[8], S[11]]];
export function CastWall() {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      <div className="absolute -inset-x-6 -top-10 grid -rotate-6 grid-cols-3 gap-3">
        {COLS.map((col, c) => (
          <div key={c} className="castcol grid gap-3" style={{ animationDuration: `${46 + c * 9}s`, animationDirection: c === 1 ? "reverse" : "normal" }}>
            {[...col, ...col].map((src, i) => <img key={i} src={src} alt="" loading="lazy" className="aspect-square w-full rounded-2xl bg-[#17191a] object-cover" />)}
          </div>
        ))}
      </div>
      <div className="absolute inset-0" style={{ background: "linear-gradient(0deg, #08090a 6%, rgba(8,9,10,0.9) 26%, rgba(8,9,10,0.12) 58%, rgba(8,9,10,0.35) 100%)" }} />
    </div>
  );
}
