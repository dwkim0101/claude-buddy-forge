# Claude Buddy Forge 🔨

> An interactive CLI for customizing your Claude Code companion buddy, with animated ASCII art previews.
>
> **[🇰🇷 한국어 가이드는 아래에 있습니다](#-한국어-가이드)**

## What is Claude Buddy?

In [Claude Code](https://claude.ai/code), a small ASCII art companion sits beside your input box — that's your **buddy**. Each buddy is randomly generated from your account ID and a salt value, which determine its species, rarity, eyes, hat, and whether it's shiny.

**Claude Buddy Forge** lets you pick your own: browse every species, choose your exact combination, and patch your local Claude launcher to get the buddy you want.

## ❄️ Winter 2026 season (default)

Claude Code 2.1.347+ brings the buddy back for winter: you can hatch one with `/buddy` from December 15 through January 3 UTC. The forge targets this season by default; pass `--season april` for the April 2026 buddy.

| | Winter 2026 | April 2026 |
|---|---|---|
| Seed | FNV-1a of account UUID + salt | `Bun.hash()` of account UUID + salt |
| Salt in the binary | `friend-2026-1201-11294` (22 chars) | `friend-2026-401` (15 chars) |
| Species | 26: arctic hare, moose, penguin, arctic fox, snowy owl, stoat, seal pup, lynx, robin, polar bear, mammoth, husky, yak, squirrel, yeti, snow goose, otter, mountain goat, cuppa, kettle, snow globe, igloo, radiator, snowman, snowball, pebble | 18 |
| Eyes | · ✦ × ◉ ✻ ° | · ✦ × ◉ @ ° |
| Hats | none, earmuffs, ushanka, icecrown, snowcap\*, goggles\*, cocoa\*, tinypenguin | none, crown, tophat, propeller, halo, wizard, beanie, tinyduck |
| Needs Bun | no | yes |

\* The card never displays hat names; these three labels are the forge's own.

Both seasons roll attributes in the same order using mulberry32: rarity (60/25/10/4/1), species, eye, hat (none for common), shiny (1%), and stats. The winter model was verified against the `/buddy` card in Claude Code 2.1.348: species and rarity across 143 salts, plus species, rarity, eyes, hat, and all five stats for 21 salts chosen by the forge. Shiny was not verified on screen.

### Plans and accounts

- **Team and Enterprise logins do not get a buddy.** On a Claude Team login, Claude Code responds with `Unknown command: /buddy`, and patching cannot change that (Enterprise is untested; the docs list Pro, Max, and Ultra).
- **Buddies are rolled per account, while the patch applies per computer.** Every login on the machine shares the patched binary, and each account gets its own buddy from the same salt. The forge targets the login Claude Code uses: `$CLAUDE_CONFIG_DIR/.claude.json` if set, otherwise `~/.claude.json`. Pass `--config` to specify another.
- Desktop and web compute the buddy independently, so they continue showing your original one.
- **April patches have no effect on Claude Code 2.1.341+.** These builds draw the April buddy from the seed saved in `~/.claude/cc-plugin-buddy/buddies.json`; even with the April salt patched, 2.1.348 still showed the old April buddy.

```
  |\/**\/|       q[###]p          =[]-[]=         @/"""\@
  ,^^^^^^,        .---.         \uuu\_/uuu/        .---.
W { ✦  ✦ } W     ( ◉v◉ )          _/◉ ◉)--.     Y ( °>° ) Y
 \{ `vv´ }/     /( .-. )\        (..__/    )     \.`---´./
 (___)(___)      ^(-v-)^           V `U--U´      (___:___)
★★★★★ yeti      ★★★★ penguin    ★★★ moose       ★★ snowman
```

## Quick Install

```bash
# Just run it (no install needed)
npx claude-buddy-forge

# Or install globally
npm install -g claude-buddy-forge

# Or one-liner install
curl -fsSL https://raw.githubusercontent.com/dwkim0101/claude-buddy-forge/main/install.sh | sh
```

## Preview

### Title Screen
```
╔══════════════════════════════════════════════════╗
║                                                  ║
║   ✦  C L A U D E   B U D D Y   F O R G E  ✦      ║
║                                                  ║
║       Interactive Companion Reroller             ║
║                                                  ║
╚══════════════════════════════════════════════════╝

              ✧ Press Enter to start ✧

Winter 2026 • 26 species • 6 eyes • 8 hats • 5 rarities
```

### Mode Selection
```
                   ⚡ Choose Your Mode ⚡

╔══════════════════════════╗    ┌──────────────────────────┐
║                          ║    │                          │
║    ⭐ ULTRA PRESET ⭐    ║    │    🎨 CUSTOM BUILD 🎨    │
║                          ║    │                          │
║        |\/**\/|          ║    │         q[###]p          │
║        ,^^^^^^,          ║    │          .---.           │
║      W { ✦  ✦ } W        ║    │         ( ◉v◉ )          │
║       \{ `vv´ }/         ║    │        /( .-. )\         │
║       (___)(___)         ║    │         ^(-v-)^          │
║                          ║    │                          │
║    Legendary + Shiny     ║    │    Choose everything     │
║     Yeti + Icecrown      ║    │         Your way         │
║                          ║    │                          │
╚══════════════════════════╝    └──────────────────────────┘

         ← → Navigate  │  Enter Select  │  Esc Back
```

### Species Grid (animated)
```
                        ✦ Choose Your Species ✦
               Rarity: legendary  │  26 species available

╔════════════════╗╭────────────────╮╭────────────────╮╭────────────────╮
║    (\   /)     ║│ \uuu\_/uuu/    ││     .---.      ││   /\_/\__      │
║     \\_//      ║│   _/· ·)--.    ││    ( ·v· )     ││  < · · > `.    │
║   =(· ω ·)=    ║│  (..__/    )   ││   /( .-. )\    ││  ,-\o/--. )    │
║    (")_(")o    ║│    V `U--U´    ││    ^(-v-)^     ││  `~~~~~~~´     │
║  ▸ARCTIC HARE  ║│      moose     ││     penguin    ││   arctic fox   │
╚════════════════╝╰────────────────╯╰────────────────╯╰────────────────╯
╭────────────────╮╭────────────────╮╭────────────────╮╭────────────────╮
│   .-----.      ││    n_n         ││    .---.       ││    |     |     │
│  ((·)v(·))     ││   (·ω·)  ##    ││   / · · \ \/   ││   /^\___/^\    │
│  (\ ' ' /)     ││    )"(   ))    ││  ( = ω = `-/   ││  <( · ω · )>   │
│   `-m-m-´      ││   (,_,)_//     ││  <_/`--´\_>    ││   ("")_("")o   │
│    snowy owl   ││      stoat     ││    seal pup    ││      lynx      │
╰────────────────╯╰────────────────╯╰────────────────╯╰────────────────╯
╭────────────────╮╭────────────────╮╭────────────────╮╭────────────────╮
│    .---.       ││ (")-----(")    ││    .-^-.__     ││   /\____/\     │
│  <( ·   \_//   ││  / · _ · \     ││   ( · · ) `.   ││  ( · \/ · )    │
│   (###\___/    ││  \  (ω)  /     ││  \_| |_/www)   ││   \  .Y.  /    │
│    `-||-´      ││  (,,)-(,,)     ││   (_/  U  U    ││    `--U--´     │
│      robin     ││   polar bear   ││     mammoth    ││      husky     │
╰────────────────╯╰────────────────╯╰────────────────╯╰────────────────╯
╭────────────────╮╭────────────────╮╭────────────────╮╭────────────────╮
│ (__.----.__)   ││   /)_(\ .--.   ││   ,^^^^^^,     ││   <(· )        │
│   /////· \     ││  ( ·.· )(_ )   ││ W { ·  · } W   ││     ) )___,    │
│  //|(oo)|\\    ││   `(")´  ) )   ││  \{ `vv´ }/    ││    (  `--#>    │
│  "||||||||"    ││   (_)(_)__/    ││  (___)(___)    ││     `-L-L´     │
│       yak      ││    squirrel    ││      yeti      ││   snow goose   │
╰────────────────╯╰────────────────╯╰────────────────╯╰────────────────╯
╭────────────────╮╭────────────────╮╭────────────────╮╭────────────────╮
│    .---.       ││    )_(         ││  ,_______      ││    __o__       │
│  o( · · )o     ││  <(· ·)>--.    ││ /|       |-.   ││ .-/     \_//   │
│  =( `ω´ )=     ││    \ω/    )    ││ #| · ω · |_)   ││ (_(· ω ·)_/    │
│   (")_(")__>   ││     V `U-U     ││   \_____/      ││   \_____/      │
│      otter     ││  mountain goat ││      cuppa     ││     kettle     │
╰────────────────╯╰────────────────╯╰────────────────╯╰────────────────╯
╭────────────────╮╭────────────────╮╭────────────────╮╭────────────────╮
│    .-----.     ││    .---.       ││  .nnnnn.       ││     .---.      │
│   / '  * .\    ││  .´· ω ·`.     ││  ||·ω·|| E     ││  Y ( ·>· ) Y   │
│   \ · ω · /    ││ /_|__|__.--.   ││  |||||||  )    ││   \.`---´./    │
│    /=====\     ││ |__|__|_(  )   ││  `o---o´~´     ││   (___:___)    │
│   snow globe   ││      igloo     ││    radiator    ││     snowman    │
╰────────────────╯╰────────────────╯╰────────────────╯╰────────────────╯
                  ╭────────────────╮╭────────────────╮
                  │ * .-"""-.      ││                │
                  │  / ·   · \ *   ││                │
                  │  \   ω .:/     ││     .--.       │
                  │ .:`-...-´:.    ││    (·__·)      │
                  │    snowball    ││     pebble     │
                  ╰────────────────╯╰────────────────╯

             ← → ↑ ↓ Navigate  │  Enter Select  │  Esc Back
```

### Final Preview
```
                    ⚡ Final Preview ⚡

╔══════════════════════════════════════════════════════════╗
║                                                          ║
║     |\/**\/|      Rarity: LEGENDARY ★★★★★                ║
║     ,^^^^^^,      Species: yeti                          ║
║     {✦  ✦  } W    Eyes: ✦                                ║
║   W-{`vv´  }/     Hat: icecrown                          ║
║    (___)(___)     Shiny: ✨ YES                          ║
║                                                          ║
║    ✨ YETI ✨     ─── Stats Preview ───                  ║
║                   DEBUGGING  ██████████ ░░░░░░░░░░  50   ║
║                   PATIENCE   ██████████ ░░░░░░░░░░  50   ║
║                   CHAOS      ██████████ ░░░░░░░░░░  50   ║
║                   WISDOM     ██████████ ░░░░░░░░░░  50   ║
║                   SNARK      ██████████ ░░░░░░░░░░  50   ║
║                                                          ║
║                   Probability: ~1 in 12,480,000          ║
║                                                          ║
╚══════════════════════════════════════════════════════════╝

              ⏎ Press Enter to search & patch
                       Esc to go back
```

## Authentication & Login

Claude Buddy Forge automatically detects your Claude account using two methods:

- **OAuth login** — reads `oauthAccount.accountUuid` from your Claude config
- **Legacy login** — falls back to reading `userID`

The tool checks both `~/.claude.json` and `~/.claude/.config.json`.

> **⚠️ Important:** You must log in to Claude Code at least once before using this tool. If no account is found, you will see an error asking you to run `claude` and log in first.

## Features

- **Seasons**: Winter 2026 (26 species, default) and April 2026 (18 species)
- **Interactive grid catalog** with real-time animation
- **5 rarities**: common (60%), uncommon (25%), rare (10%), epic (4%), legendary (1%)
- **6 eye styles** and **8 hats** per season (see the table above)
- **Shiny variants** with sparkle effects (1% chance per roll)
- **Ultra preset**: legendary shiny yeti + icecrown (winter) or dragon + tinyduck (April)
- Arrow key navigation with visual previews
- Automatic backup and restore

## What It Needs

- Node.js 18+
- **[Bun](https://bun.sh)** runtime, required only for `--season april` (that season is seeded with `Bun.hash()`)
- **Claude Code 2.1.347+** for the winter season, in fullscreen mode (`/tui fullscreen`), on a Pro, Max, or Ultra plan
- Claude Code **logged in at least once**
- Permission to edit your local Claude launcher and `~/.claude.json`

## ⚠️ Before You Start

1. **Quit Claude Code completely** before running this tool — the launcher file cannot be in use during patching.
2. Run `claude-buddy-forge` from a **regular terminal** (not inside Claude Code's terminal).
3. After patching, **restart Claude Code**.
4. Run `/buddy` in Claude Code — your chosen buddy will appear and stay locked in.
5. If a Claude Code update resets your buddy, run the tool again to re-apply your preferences quickly.
6. The tool **automatically backs up** your launcher on the first patch. You can restore it anytime with `claude-buddy-forge restore`.

## Commands

```bash
claude-buddy-forge guided       # Interactive flow with animated previews (default)
claude-buddy-forge catalog      # Browse all species in a grid
claude-buddy-forge current      # Show your current buddy
claude-buddy-forge apply --rarity legendary --shiny --species yeti --eye "✦" --hat icecrown
claude-buddy-forge apply --season april --rarity legendary --species dragon --hat tinyduck
claude-buddy-forge restore      # Undo every season's patch
```

## Guided Flow

1. View the animated title banner
2. Choose the Ultra preset or a Custom build
3. Pick a rarity (with probabilities shown)
4. Toggle shiny mode with a visual comparison
5. Browse the season's species in an animated grid
6. Preview each eye style on your chosen species
7. Try on different hats
8. Review the final preview with stats and probability
9. Search for a matching salt and patch the launcher

## Restore

On the first patch, the forge saves an untouched copy of the launcher. Every subsequent patch starts from that copy, allowing winter and April patches to coexist:

```
~/.claude-buddy-forge/<launcher path>.orig   # untouched launcher
~/.claude-buddy-forge/<launcher path>.json   # salt per season
```

Because `claude` is a symlink into a versions folder, the forge operates on the file it points to. Each Claude Code update creates a new file, so run the forge again after updating. Forge 1.0.x stored `claude.buddy-orig.bak` next to the symlink; after an update that backup belongs to an older version, and the forge no longer uses it.

To restore:

```bash
claude-buddy-forge restore
```

## Species Catalog

Winter 2026 species, in roll order. For the April list, run `claude-buddy-forge catalog --season april`.

```
 1. arctic hare     8. lynx           15. yeti           22. igloo
 2. moose           9. robin          16. snow goose     23. radiator
 3. penguin        10. polar bear     17. otter          24. snowman
 4. arctic fox     11. mammoth        18. mountain goat  25. snowball
 5. snowy owl      12. husky          19. cuppa          26. pebble
 6. stoat          13. yak            20. kettle
 7. seal pup       14. squirrel       21. snow globe
```

## How It Works

Claude Code is a **Bun-based binary** that seeds your buddy from your account ID and a salt (FNV-1a for Winter 2026, `Bun.hash()` for April 2026). Since 2.1.340, its JavaScript ships as bytecode, leaving the salt embedded in the binary as a bare string. The forge:

1. **Searches** for a salt that produces your chosen buddy combination
2. **Patches** the salt directly in the binary at the byte level while preserving file size
3. **Re-signs** the binary with an ad-hoc code signature on macOS
4. **Backs up** the original binary on the first run and restores from that backup before re-patching

When Bun is installed, the forge re-executes under Bun. The April season requires it and will not run without it; the winter season does not need it.

## Notes

- This is not an official Claude Code workflow.
- Because it patches your local launcher, Claude updates may overwrite the patch.
- Fully restart Claude Code after patching.
- The tool is self-contained and requires no external data files.
- You can re-forge as many times as you like; your backup is always preserved.

---

# 🇰🇷 한국어 가이드

Claude Code를 쓰다 보면 입력창 옆에 작은 ASCII 아트 캐릭터가 있습니다. 이 캐릭터가 바로 **버디**(buddy)입니다. 버디는 계정 ID와 솔트 값을 바탕으로 무작위 생성되며, 여기서 종, 레어리티, 눈, 모자, 샤이니 여부가 정해집니다.

**Claude Buddy Forge**는 시즌별 캐릭터를 미리 살펴보고 원하는 조합을 고른 뒤, 로컬 Claude 런처를 패치해 주는 인터랙티브 CLI 도구입니다.

## 빠른 설치

```bash
# 설치 없이 바로 실행
npx claude-buddy-forge

# 글로벌 설치
npm install -g claude-buddy-forge

# 원라이너 설치
curl -fsSL https://raw.githubusercontent.com/dwkim0101/claude-buddy-forge/main/install.sh | sh
```

## 인증 & 로그인

이 도구는 Claude 계정을 자동으로 찾아냅니다.

- **OAuth 로그인**: `oauthAccount.accountUuid` 사용
- **레거시 로그인**: 위 값이 없을 때 `userID` 사용

설정 파일은 `$CLAUDE_CONFIG_DIR/.claude.json`(설정되어 있을 때), `~/.claude.json`, `~/.claude/.config.json` 순서로 찾습니다. 다른 계정은 `--config`로 지정할 수 있습니다.

## ❄️ 2026 겨울 시즌 (기본값)

Claude Code 2.1.347부터 겨울 버디가 나옵니다(12월 15일 ~ 1월 3일 UTC 사이에 `/buddy`로 부화). forge는 기본적으로 겨울 시즌을 다루며, 4월 버디는 `--season april`로 선택할 수 있습니다.

- 겨울 버디의 seed는 계정 UUID + salt를 `Bun.hash()`가 아닌 **FNV-1a**로 해시해 만듭니다. 그래서 겨울 시즌에는 Bun이 필요 없습니다.
- salt는 `friend-2026-1201-11294` (22자)입니다. 뽑는 순서는 4월과 같습니다(레어리티 → 종 → 눈 → 모자 → 샤이니 → 스탯).
- 종 26가지, 눈 `· ✦ × ◉ ✻ °`, 모자 none, earmuffs, ushanka, icecrown, snowcap\*, goggles\*, cocoa\*, tinypenguin(\* 표시는 forge가 붙인 이름이며, 카드에는 모자 이름이 나오지 않습니다).
- Claude Code 2.1.348의 실제 `/buddy` 카드와 결과를 대조했습니다. salt 143개의 종과 레어리티가 일치했고, forge가 고른 salt 21개는 종·레어리티·눈·모자·스탯 다섯 가지가 모두 일치했습니다. 샤이니 여부는 화면에서 확인하지 못했습니다.

**플랜과 계정**
- **Team·Enterprise 계정에는 버디가 없습니다.** Claude Team 계정으로 로그인하면 `/buddy`가 `Unknown command`로 나오며, 패치로도 바꿀 수 없습니다(Enterprise는 미확인, 문서상 대상은 Pro·Max·Ultra).
- **버디는 계정별로 정해지지만, 패치는 컴퓨터 단위로 적용됩니다.** 같은 컴퓨터에서 다른 계정으로 로그인하면 같은 salt로 각기 다른 버디를 받게 됩니다.
- 데스크톱과 웹은 버디를 따로 계산하므로 원래 버디가 그대로 보입니다.
- **Claude Code 2.1.341 이상에서는 4월 패치가 적용되지 않습니다.** `~/.claude/cc-plugin-buddy/buddies.json`에 저장된 seed로 4월 버디를 그리기 때문입니다(2.1.348에서 4월 salt를 바꿔도 4월 버디는 그대로였습니다).

> **⚠️ 중요:** 이 도구를 쓰기 전에 Claude Code에 최소 한 번은 로그인해 두어야 합니다. 계정을 찾지 못하면 `claude` 명령어로 먼저 로그인하라는 안내가 나옵니다.

## 주요 기능

- **시즌**: 2026 겨울(26종, 기본값), 2026 4월(18종)
- **5단계 레어리티**: common (60%), uncommon (25%), rare (10%), epic (4%), legendary (1%)
- 시즌별 **눈 6종**, **모자 8종** (위 겨울 시즌 설명 참고)
- **샤이니 변형**: 반짝이 효과 (확률 1%)
- **울트라 프리셋**: 전설급 샤이니 yeti + icecrown(겨울), 드래곤 + 작은오리 모자(4월)
- 방향키 탐색과 실시간 미리보기
- 자동 백업 및 복원

## 필요 조건

- Node.js 18 이상
- **[Bun](https://bun.sh)** 런타임: `--season april`에만 필요 (4월 버디는 `Bun.hash()`로 계산)
- 겨울 시즌: **Claude Code 2.1.347 이상**, fullscreen 모드(`/tui fullscreen`), Pro·Max·Ultra 플랜
- Claude Code **최소 1회 로그인 완료**
- Claude 런처 및 `~/.claude.json` 편집 권한

## ⚠️ 사용 전 확인사항

1. 도구를 실행하기 전에 **Claude Code를 완전히 종료**하세요. 패치할 때 런처 파일이 사용 중이면 안 됩니다.
2. Claude Code 내부 터미널이 아닌 **일반 터미널**에서 실행하세요.
3. 패치가 끝나면 **Claude Code를 다시 시작**하세요.
4. Claude Code에서 `/buddy`를 실행하면 선택한 버디가 나타나고 그대로 고정됩니다.
5. Claude Code 업데이트로 버디가 초기화되더라도 도구를 다시 실행하면 금방 다시 적용할 수 있습니다.
6. 처음 패치할 때 **런처 백업이 자동으로 만들어집니다.** 언제든 `claude-buddy-forge restore`로 복원할 수 있습니다.

## 명령어

```bash
claude-buddy-forge guided       # 인터랙티브 가이드 모드 (기본)
claude-buddy-forge catalog      # 전체 종 그리드 보기
claude-buddy-forge current      # 현재 버디 확인
claude-buddy-forge apply --rarity legendary --shiny --species yeti --eye "✦" --hat icecrown
claude-buddy-forge apply --season april --rarity legendary --species dragon --hat tinyduck
claude-buddy-forge restore      # 모든 시즌 패치 되돌리기
```

## 가이드 플로우

1. 애니메이션 타이틀 배너
2. 울트라 프리셋 또는 커스텀 빌드 선택
3. 레어리티 선택 (확률 표시)
4. 샤이니 모드 켜기/끄기 (비교 미리보기)
5. 애니메이션 그리드에서 해당 시즌 캐릭터 선택
6. 눈 스타일 미리보기 및 선택
7. 모자 미리보기 및 선택
8. 최종 미리보기 (스탯과 확률 확인)
9. 조건에 맞는 솔트 검색 후 런처 패치

## 복원

처음 패치할 때 원본 런처를 따로 보관해 두고, 이후 패치는 매번 이 원본을 기준으로 적용합니다. 덕분에 겨울 패치와 4월 패치를 함께 유지할 수 있습니다.

```
~/.claude-buddy-forge/<런처 경로>.orig   # 원본 런처
~/.claude-buddy-forge/<런처 경로>.json   # 시즌별 salt
```

`claude`는 버전 폴더를 가리키는 심볼릭 링크이므로 forge는 링크가 가리키는 실제 파일을 수정합니다. Claude Code가 업데이트되면 새 파일이 생기니, 업데이트 후에는 forge를 다시 실행하세요. 1.0.x 버전이 링크 옆에 남긴 `claude.buddy-orig.bak`은 업데이트 이후 옛 버전 파일이 되어 더 이상 사용하지 않습니다.

복원 명령어:

```bash
claude-buddy-forge restore
```

## 작동 원리

Claude Code는 **Bun 기반 바이너리**로, `Bun.hash()`(wyhash)를 이용해 계정 ID와 salt로 버디 특성을 계산합니다. Forge는 다음 순서로 동작합니다.

1. 원하는 버디 조합이 나오는 salt를 **검색**합니다.
2. 바이너리 안의 salt를 바이트 단위로 직접 **패치**합니다(파일 크기 유지).
3. macOS에서는 ad-hoc 코드 서명으로 바이너리를 **다시 서명**합니다.
4. 처음 실행할 때 원본을 **백업**해 두고, 다시 패치할 때는 항상 백업본에서 먼저 복원합니다.

해시 호환성을 맞추기 위해 Forge는 자동으로 Bun 환경에서 다시 실행됩니다. Bun이 설치되어 있지 않으면 계산된 버디 결과가 Claude Code에 표시되는 버디와 일치하지 않습니다.

## 주의사항

- 공식 Claude Code 워크플로우가 아닙니다.
- 로컬 런처를 패치하는 방식이므로 Claude가 업데이트되면 패치가 덮어씌워질 수 있습니다.
- 패치 후에는 Claude Code를 완전히 다시 시작해야 합니다.
- 외부 데이터 파일 없이 단독으로 동작합니다.
- 백업은 항상 보존되므로 원하는 만큼 여러 번 다시 적용할 수 있습니다.
