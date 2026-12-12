/* ----- guards that keep every game running -----
   A ray that meets a sprite (a glow, a label, a spark) needs the camera to know which way the sprite faces. A ray cast without one, by the
   engine or by a game's own code, used to throw on the first sprite it touched, every frame, and the game stood still. Such a ray now passes
   through sprites instead: nothing a player can stand on or hide behind is a sprite. */
{ const cast = THREE.Sprite.prototype.raycast; THREE.Sprite.prototype.raycast = function (raycaster, hits) { if (!raycaster.camera) return; return cast.call(this, raycaster, hits); }; }
