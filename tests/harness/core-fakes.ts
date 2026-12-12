/* A stand-in GDD: generic shape only, the content is whatever a model would write; nothing here encodes an expected answer for a prompt. */
export const fakeGdd = (title: string, framing = "open", extra: Record<string, unknown> = {}) => ({
  title, pitch: `${title} in one line`, fantasy: "be the one the idea makes you", coreLoop: ["do the thing", "get the reward", "raise the stakes"], verbs: ["move", "act", "dodge"], progression: ["harder rounds"],
  engagement: { first10s: "act at once", firstMinute: "first win", first5Minutes: "a twist", keepsPlaying: ["beat the best"] }, camera: "third", controls: ["WASD move", "E act"],
  world: { framing, spaces: [{ name: "Start", purpose: "learn", look: "bright" }, { name: "Heart", purpose: "the main play", look: "busy" }, { name: "Finale", purpose: "the end", look: "loud" }], layout: "start to heart to finale", landmarks: ["a tall sign"], scale: "human", size: framing === "interior" ? 60 : 400, time: "night", weather: "clear" },
  hero: { role: "the hero", look: "an original character a picture model can draw", behaviour: "brave" }, characters: [{ role: "helper", look: "ordinary", behaviour: "helps" }], enemies: [{ role: "rival", look: "sharp", behaviour: "chases" }],
  art: { palette: ["#112233", "#ff0066", "#ffee00"], materials: ["plastic"], shapes: "chunky", lighting: "neon", reference: "bold cartoon" },
  ui: "big chunky HUD", audio: "punchy synth", win: "reach the goal", lose: "run out of time", players: "solo", never: [], tools: [], ...extra });

