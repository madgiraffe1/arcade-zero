# WebGL Tangent-Space Normal Lighting & X-RAY 3D Spec

Use these techniques selectively for lit scenes. Start from [environment-art.md](environment-art.md) and an unfiltered gameplay frame.

## 1. Harmonized Scene vs. Sprite Exposure (`uSpriteShade`)

One of the hardest pitfalls in 2.5D normal-lit games is **brightness mismatch**: either bright daylight blows the sidewalk/sky pure white while bleaching characters, or lowering sprite exposure too far turns characters into murky dark stickers.

### Battle-Tested GLSL Solution
Pass `uniform float uSpriteShade;` (`0.0` for background/scene layers, `0.5` for midground living props, `1.0` for heroes/vehicles/rivals/enemies/bosses):

```glsl
// Harmonized base albedo (both share the same sunlit world!)
vec3 sceneAlbedo  = pow(max(albedo, vec3(0.0001)), vec3(0.88)) * 1.04;
vec3 spriteAlbedo = pow(max(albedo, vec3(0.0001)), vec3(0.87)) * 1.02;
vec3 flatBase     = mix(sceneAlbedo, spriteAlbedo, sAmt);

// Controlled daytime dynamic-light scaling (prevents 3x overlapping lamps from bleaching white)
float daylightAmt = smoothstep(0.45, 0.85, dot(uAmbientDark, vec3(0.333)));
vec3 sceneDyn  = rawDynLight * mix(0.95, 0.38, daylightAmt);
sceneDyn       = sceneDyn / (1.0 + sceneDyn * 0.85);
vec3 spriteDyn = rawDynLight * mix(0.82, 0.28, daylightAmt);
spriteDyn      = spriteDyn / (1.0 + spriteDyn * 1.15);

// Emissive auto-attenuation in bright daylight (keeps windows/neon glowing without flat white blowout)
float eScene  = mix(1.12, 0.45, daylightAmt);
float eSprite = mix(0.95, 0.55, daylightAmt);

// Hue-Preserving Highlight Roll-Off (keeps yellow/pink/red saturated instead of clipping to #FFFFFF!)
float peak = max(col.r, max(col.g, col.b));
if (peak > 0.90) {
  float comp = 0.90 + (peak - 0.90) / (1.0 + (peak - 0.90) * 3.1);
  col *= comp / peak;
}
```

### Critical Light Rules
- **Mouse / Cursor Searchlight Halo Sprite (`haloMesh`)**: Keep additive halo opacity <= `0.22` when placed in front of sprites so it never fogs over characters.
- **Flip Normal X on Mirrored Sprites**: Whenever `uFlipX < 0.0`, ALWAYS negate `N.x = -N.x` in the fragment shader so left-facing characters receive directional sunlight from the true scene direction!


---

## 2. Five Ready-to-Use Lighting Presets

| Preset ID | `ambientDark` RGB | Sun Dir `(x,y,z)` | Dynamic Light Character | Best Genres / Stages |
|---|---|---|---|---|
| `cartoon-daylight` | `[0.95, 0.98, 1.00]` | `[-0.34, 0.82, 0.46]` | Overhead caustic shimmer, crisp sunlit bevels, restrained daytime lamps | SpongeBob, OutRun Coastal Beach, Sunny Soccer Pitch |
| `sunset-golden` | `[0.96, 0.72, 0.58]` | `[-0.65, 0.42, 0.62]` | Warm orange rim light, long dramatic shadows, gleaming golden asphalt/water | OutRun Miami Sunset, Touge Dusk, Beach Volleyball |
| `stadium-floodlight` | `[0.42, 0.50, 0.66]` | `[0.00, 0.88, 0.48]` | 4 strong cool-white corner stadium point lights + fiery super-ball dynamic light | Night Kunio-kun Soccer, Streetball Court, Boxing Ring |
| `neon-cyber` | `[0.28, 0.34, 0.54]` | `[-0.20, 0.70, 0.68]` | Saturated magenta/cyan neon signs, wet-asphalt specular reflections, twin car headlights | Initial D Night Expressway, Jellyfish Canyon, Cyber Street Fighter |
| `volcanic-boss` | `[0.78, 0.46, 0.34]` | `[0.25, -0.55, 0.78]` | Under-lit lava glow from below (`N.y < 0`), fiery sparks, intense muzzle/laser flashes | Final Boss Citadel, Volcano Circuit |

---

## 3. Optional inspector

Set `Hd2dRenderer.dynamicLight` to match the art direction. Prefer flat normals for flat-color sprites. For lit scenes compare ambient, a single key light and local impact lights in that order. Check clipped highlights before enabling extra postprocessing.

Use the existing `xrayEnabled` and `xrayLayer` controls for developer inspection via F9 or `?dev=1`. Keep the HUD dedicated to player decisions. Only add a visible layer inspector if requested.
