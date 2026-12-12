<p align="center"><img src="docs/media/zero.webp" alt="Arcade Zero" width="100%"></p>
<p align="center"><strong>INSERT IDEA. PRESS START.</strong></p>

Arcade Zero is an agent skill for making retro 2D and 2.5D browser games. It pairs design notes with a TypeScript kit for WebGL2 rendering, Web Audio, menus, collision and scene checks.

[Download the skill](https://github.com/madgiraffe1/arcade-zero/releases/latest/download/arcade-zero.zip) · [Download the interactive intro](https://github.com/madgiraffe1/arcade-zero/releases/latest/download/arcade-zero.html) · [中文](README.md)

| Cloudstep · Platformer | Neon Drift ’89 · Racing |
| --- | --- |
| ![Supported bridge and floating islands](docs/media/valley.webp) | ![Coastal road with a clear sightline into the turn](docs/media/road.webp) |

These screenshots show games built with the kit. Full game projects are maintained separately.

## Install

From your game project, clone the skill into your agent’s skill directory or extract the [release archive](https://github.com/madgiraffe1/arcade-zero/releases/latest) there.

```sh
git clone --depth 1 https://github.com/madgiraffe1/arcade-zero.git .agents/skills/arcade-zero
```

Keep the whole folder together. If your client uses a different directory, point it at [SKILL.md](SKILL.md). The main guide is in Chinese, with English genre references.

## Try a first scene

> Use $arcade-zero to build an original GBA-style platform game. Start with one playable valley. Let a courier ride a lift, cross a wooden bridge and deliver a letter at a lighthouse. Show the bridge supports and make the lift visibly distinct from solid ground. Add quick retries. Play through the route and check the landing zone on two screen sizes.

Pick a [visual direction](references/platforms.md) and one of [eight genres](references/archetypes/). Use your own artwork or a drawing tool available in the workspace. The packer accepts local images.

## Explore the kit

- [Integration](references/start.md) and [interactive intro source](examples/boot.html)
- [WebGL2 renderer](kit/gfx/Hd2dRenderer.ts), [sprite clips](kit/gfx/SpriteClip.ts) and [HUD components](kit/ui/)
- [Scene support](kit/scene/Support.ts), [collision](kit/physics/CollisionWorld.ts) and [Web Audio](kit/audio/RetroSynth.ts)
- [Asset processing](kit/pack/pack.mjs) requires ffmpeg, ffprobe and cwebp. [Automated screenshot checks](kit/qa/preflight.mjs) use ego-browser. You can also play through the same scenes manually.

[Release notes](CHANGELOG.md) · [Development](CONTRIBUTING.md) · [Font notices](kit/ui/font-licenses.txt)
