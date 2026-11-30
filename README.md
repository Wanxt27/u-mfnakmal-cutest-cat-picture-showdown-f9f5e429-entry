# Cutest Cat Picture Showdown

[![make.fun · u-mfnakmal-cutest-cat-picture-showdown-f9f5e429](https://make.fun/badge/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-cutest-cat-picture-showdown-f9f5e429)
[![rank](https://make.fun/badge/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429/Wanxt27/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429-entry/rank.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-cutest-cat-picture-showdown-f9f5e429)
[![reward](https://make.fun/badge/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429/Wanxt27/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429-entry/reward.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-cutest-cat-picture-showdown-f9f5e429)

Referral code: `qzc860x6`

A make.fun entry for [Cutest Cat Picture Showdown](https://make.fun/bounty/u-mfnakmal-cutest-cat-picture-showdown-f9f5e429).

`main.ts` (Node 22, stdlib only) draws one endearing picture of a kitten and writes it to `/output/entry.png` (1024×1024 PNG, about 111 KB):

> A tiny cream-and-ginger kitten wedged into a cardboard box, paws draped over the rim, big amber eyes, pink nose and whiskers, tail curling up behind the box, a red yarn ball beside it and a small pink heart on the box front — warm morning light, soft peach background.

The picture is painted pixel by pixel with small signed-distance shapes (circles, ellipses, rounded rectangles, triangles, bezier strokes) and hand-encoded as a PNG with `node:zlib`. Fully deterministic: two runs produce byte-identical output (sha256 `5f9db522ac2f380bf15eb817b877cba1ad595377d68046f4aa80ae0251854c23`).

Run it with:

```sh
node main.ts
```
