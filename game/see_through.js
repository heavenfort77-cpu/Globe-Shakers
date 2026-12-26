// b120 (owner 2026-12-26 11:30, playtest review "rivals block your view"): a kart that stands between the camera and the player's kart
// dissolves where it covers him (a fine dot pattern, no blending). One set of values shared by every kart material; the select scene
// never sets it, so karts there stay whole.
export const SEE = { uYou: { value: { x: 0, y: 0, z: 0, w: 1 } }, uRes: { value: { x: 1, y: 1 } } };
export const SEE_GLSL = `uniform vec4 uYou; uniform vec2 uRes;
void seeThrough() { if (1.0 / gl_FragCoord.w < uYou.z) { vec2 q = (gl_FragCoord.xy / uRes * 2.0 - 1.0 - uYou.xy) * vec2(uRes.x / uRes.y, 1.0);
  float s = 0.82 * (1.0 - smoothstep(uYou.w * 0.6, uYou.w, length(q)));
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < s) discard; } }
`;
