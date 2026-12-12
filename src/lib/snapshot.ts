/**
 * A project's own picture and a few seconds of film, taken from the game as it runs in the Lab, so the project cards show the
 * world itself rather than a colour. The script runs inside the sandboxed preview (it cannot reach Promis) and hands the
 * frames to the Lab with postMessage; the Lab uploads them for the owner. Nothing is taken from a page without a canvas, from
 * a canvas that is still blank, or from one the browser will not let be read.
 */
export function snapshotScript(nonce: string) {
  return `<script>(function(){var N=${JSON.stringify(nonce)};if(window.parent===window)return;var raf=window.requestAnimationFrame.bind(window),phase=0,rec=null,out=null,ctx=null,t0=0;
function big(){var b=null,a=0;document.querySelectorAll("canvas").forEach(function(c){var r=c.getBoundingClientRect(),s=r.width*r.height;if(c.width>=320&&s>a){a=s;b=c;}});return b;}
function lively(o){try{var d=o.getContext("2d").getImageData(0,0,o.width,o.height).data,n=0,s=0,s2=0;for(var i=0;i<d.length;i+=388){var v=d[i]+d[i+1]+d[i+2];s+=v;s2+=v*v;n++;}var m=s/n;return s2/n-m*m>400;}catch(e){return false;}}
function step(){if(phase===1){var c=big();if(!c)return;var w=640,h=Math.min(480,Math.max(180,Math.round(w*c.height/c.width)));out=document.createElement("canvas");out.width=w;out.height=h;ctx=out.getContext("2d");ctx.drawImage(c,0,0,w,h);
if(!lively(out)){phase=0;setTimeout(function(){phase=1;},4000);return;}parent.postMessage({promisShot:N,still:out.toDataURL("image/webp",0.82)},"*");
var type=window.MediaRecorder&&out.captureStream?["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].filter(function(x){return MediaRecorder.isTypeSupported(x);})[0]:null;if(!type){phase=9;return;}
var chunks=[];rec=new MediaRecorder(out.captureStream(30),{mimeType:type,videoBitsPerSecond:1400000});rec.ondataavailable=function(e){if(e.data.size)chunks.push(e.data);};
rec.onstop=function(){var b=new Blob(chunks,{type:"video/webm"});if(b.size<4000||b.size>2800000)return;var r=new FileReader();r.onload=function(){parent.postMessage({promisShot:N,clip:r.result},"*");};r.readAsDataURL(b);};rec.start(500);t0=performance.now();phase=2;return;}
if(phase===2){var c2=big();if(c2)ctx.drawImage(c2,0,0,out.width,out.height);if(performance.now()-t0>5000){phase=9;rec.stop();}}}
window.requestAnimationFrame=function(cb){return raf(function(t){cb(t);try{step();}catch(e){phase=9;}});};setTimeout(function(){phase=1;},8000);})();</script>`;
}

const MAX_STILL = 400_000, MAX_CLIP = 2_800_000;
/** Checks an uploaded picture or film by its bytes, not by what it says it is. */
export function readUpload(kind: "still" | "clip", dataUrl: unknown): Buffer | null {
  if (typeof dataUrl !== "string") return null;
  const m = /^data:(image\/webp|video\/webm)(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl); if (!m) return null;
  if ((kind === "still") !== (m[1] === "image/webp")) return null;
  const buf = Buffer.from(m[2], "base64"); if (!buf.length || buf.length > (kind === "still" ? MAX_STILL : MAX_CLIP)) return null;
  if (kind === "still" && !(buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP")) return null;
  if (kind === "clip" && buf.readUInt32BE(0) !== 0x1a45dfa3) return null;
  return buf;
}
export const coverKey = (id: string, kind: "still" | "clip") => { if (!/^[a-z0-9_]{6,48}$/.test(id)) throw new Error("invalid id"); return `covers/${id}.${kind}.json`; };
