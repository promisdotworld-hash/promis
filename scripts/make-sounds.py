# Builds public/library/sound/ from CC0 packs on OpenGameArt (listed in public/library/sound/CREDITS.txt).
# Each sound is trimmed of silence, made mono, set to the same peak and written as mp3 (which every browser decodes).
#   python3 scripts/make-sounds.py <folder with the unpacked packs> <folder with the single files>
import glob, json, os, re, subprocess, sys
X, DL = sys.argv[1], sys.argv[2]; OUT = os.path.join(os.path.dirname(__file__), "..", "public", "library", "sound"); os.makedirs(OUT, exist_ok=True)
C = os.path.join(X, "150gameeffectsounds"); R = os.path.join(X, "rpg_sound_pack", "RPG Sound Pack"); E = os.path.join(X, "80-CC0-RPG-SFX_0")
def g(*pats):
    out = []
    for p in pats: out += sorted(glob.glob(p, recursive=True))
    return [f for f in out if "__MACOSX" not in f]
SFX = {
  "step_soft": g(X + "/fantozzi/**/Fantozzi-Sand*.ogg"), "step_hard": g(X + "/fantozzi/**/Fantozzi-Stone*.ogg"), "step_wood": g(X + "/footsteps/**/step_lth*.ogg", X + "/footsteps/**/step_cloth[12].ogg"),
  "swing": g(X + "/swishes/**/swish-[1-8].wav"), "swing_blade": g(X + "/sword_-_starninjas_1/**/sword.[1-6].ogg"), "hit": g(C + "/**/impact_punch_medium_00[0-4]*.wav"), "hit_heavy": g(C + "/**/impact_punch_heavy_00[0-4]*.wav"),
  "slice": g(C + "/**/knife_slice*.wav"), "clash": g(X + "/sword_clash_-_starninjas_0/**/sword_clash.[1-6].ogg"), "block": g(X + "/impact_-_starninjas/**/impact.[1-6].ogg"), "draw": g(R + "/battle/sword-unsheathe*.wav"),
  "gun_light": g(C + "/**/Shoot_0[1-4]_s01.wav"), "gun_heavy": g(C + "/**/HeavyShot_0[1-3]_s01.wav"), "laser": g(C + "/**/Laser Pistol [1-5]_s09.wav"), "laser_rifle": g(C + "/**/Laser Rifle [1-5]_s09.wav"),
  "explode": g(C + "/**/explosion_crunch_00[0-4]*.wav", C + "/**/BlastImpact_0[1-3]_s01.wav"), "explode_big": g(C + "/**/low_frequency_explosion_00[01]*.wav"),
  "zap": g(C + "/**/Lightning Spell Impact [1-5]_s06.wav"), "fire": g(C + "/**/Fire Spell Impact [1-5]_s06.wav"), "ice": g(C + "/**/Ice Spell Impact [1-5]_s06.wav"), "earth": g(C + "/**/Earth Spell Impact [1-5]_s07.wav"),
  "wind": g(C + "/**/Wind Spell Impact [1-5]_s07.wav"), "water": g(C + "/**/Water Spell Impact [1-5]_s06.wav"), "heal": g(C + "/**/Healing Spell Impact [1-6]_s08.wav"), "cast": g(DL + "/magical_[1-7]*.ogg", R + "/battle/magic1.wav"),
  "charge": g(C + "/**/Retro Charge Magic 11_s05.wav", C + "/**/Retro Charge StereoUP 0[1]_s05.wav", C + "/**/Retro Charge StereoUP 12_s05.wav"), "break": g(X + "/sfx_breaking_and_falling/**/bfh1_wood_breaking_0[1-4].ogg", X + "/sfx_breaking_and_falling/**/bfh1_breaking_0[1-3].ogg"),
  "coin": g(R + "/inventory/coin*.wav", E + "/**/item_coins_0[1-4].ogg"), "gem": g(E + "/**/item_gem_0[1-4].ogg"), "potion": g(R + "/inventory/bottle.wav", R + "/inventory/bubble*.wav"), "chest": g(E + "/**/lock_0[1-3].ogg"), "door": g(R + "/world/door.wav"),
  "beast": g(R + "/NPC/gutteral beast/mnstr[1-8].wav"), "slime": g(R + "/NPC/slime/slime[1-6].wav"), "ogre": g(R + "/NPC/ogre/ogre*.wav", R + "/NPC/giant/giant[1-3].wav"), "shade": g(R + "/NPC/shade/shade[1-6].wav"), "bite": g(R + "/NPC/beetle/bite-small*.wav"),
  "roar": g(E + "/**/creature_roar_0[1-3].ogg"), "creature_die": g(E + "/**/creature_die_01.ogg", E + "/**/creature_hurt_0[12].ogg"), "ui": g(R + "/interface/interface[1-6].wav"), "cloth": g(R + "/inventory/cloth*.wav"),
}
MUSIC = { "overworld": DL + "/RPG%20Overworld.flac", "town": DL + "/RPG%20town.flac", "battle": DL + "/battleThemeA.mp3", "action": DL + "/fight_looped.wav", "dark": DL + "/forest.ogg", "dungeon": DL + "/dungeon002_0.ogg", "adventure": DL + "/happy_adveture.mp3", "crystal": DL + "/song18_0.mp3" }
AMB = { "amb_day": DL + "/amb_outdoor1_loop.ogg", "amb_night": DL + "/crickets_1.mp3", "amb_cave": DL + "/dungeon_ambient_1_0.ogg" }
def peak(f):
    o = subprocess.run(["ffmpeg", "-hide_banner", "-i", f, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr; m = re.search(r"max_volume: (-?[\d.]+) dB", o); return float(m.group(1)) if m else 0.0
def enc(src, dst, mono=True, br="96k", trim=True, maxlen=None, target=-1.0):
    gain = target - peak(src); af = (["silenceremove=start_periods=1:start_threshold=-48dB,areverse,silenceremove=start_periods=1:start_threshold=-48dB,areverse"] if trim else []) + ["volume=%.2fdB" % gain]
    if maxlen: af.append("afade=t=out:st=%.2f:d=0.25" % (maxlen - 0.25))
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", src, "-af", ",".join(af)] + (["-t", str(maxlen)] if maxlen else []) + (["-ac", "1"] if mono else ["-ac", "2"]) + ["-ar", "44100", "-c:a", "libmp3lame", "-b:a", br, dst]; subprocess.run(cmd, check=True)
bank = {}
for name, files in SFX.items():
    files = files[:8]; assert files, name; bank[name] = len(files)
    for i, f in enumerate(files): enc(f, os.path.join(OUT, "%s_%d.mp3" % (name, i)), maxlen=1.6 if name in ("cast", "heal", "charge") else 2.4)
for name, f in {**MUSIC, **AMB}.items(): enc(f, os.path.join(OUT, name + ".mp3"), mono=name.startswith("amb_"), br="80k" if name.startswith("amb_") else "112k", trim=False, maxlen=150 if name in ("dark", "dungeon", "amb_cave") else None, target=-3.0 if name.startswith("amb_") else -1.0); bank[name] = 0
json.dump(bank, open(os.path.join(OUT, "bank.json"), "w")); print(json.dumps(bank))
