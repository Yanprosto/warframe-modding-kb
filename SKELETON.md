# Авторитетный скелет варфреймов (из клиента)

> **Источник ≠ TennoGen reference.** Reference-паки DE **не содержат** ригов
> (только статичные меши + текстуры, см. `tennogen-reference/TENNOGEN-REFERENCE.md`).
> Полный скелет извлекается **из самого клиента** через
> `Warframe-Exporter` (GLB-экспорт), который содержит иерархию костей + rest-позы.

## Как это получено

1. **Инструмент** — `D:\WarframeOffline\Tools\Warframe-Exporter-v2.16\Warframe-Exporter-CLI_Windows.exe`
   (CLI, `--extract-models`). Экспортирует `.fbx` из кэша игры в **GLB**.
2. **Кэш U44** — `D:\WarframeOffline\Client44\Cache.Windows`.
3. **Команда** (пример Excalibur):
   ```powershell
   Warframe-Exporter-CLI_Windows.exe --extract-models --game Warframe `
     --cache-dir "D:\WarframeOffline\Client44\Cache.Windows" `
     --internal-path "/Lotus/Characters/Tenno/Excalibur" `
     --output-path <out>
   ```
   → выдаёт 124 GLB (тела, шлемы, deluxe/prime/protoframe/Umbra, cloth).
4. **Парсинг** — `scripts/build_skeleton_canonical.mjs` (читает GLB-чанк JSON,
   берёт `skins[].joints` + иерархию `nodes.children` + rest-трансформы).
   Результат — `data/skeleton-hierarchy.json`.

## Ключевой результат: универсальный риг = 86 костей

GLB-скелет тела содержит **86 костей** + 1 меш-ноду (имя ноды меняется по
фрейму: `WispBody_`, `Body1`, …; она отфильтрована). Иерархия и rest-позиции
**идентичны у Wisp и Excalibur** (проверено) → это единый универсальный риг.

`data/skeleton-hierarchy.json`: `{ boneCount: 86, units: "meters", bones: { NAME: {parent, translation, rotation, scale, childCount} } }`.

### Иерархия (фрагмент, с rest-смещениями в метрах)

```
GAME_C1_ROOT
└─ GAME_C1_HIP1                    @[-0.001, 1.093, -0.008]
   ├─ GAME_C1_SPINE1               @[0,0,0]  (rot ~90°)
   │  └─ GAME_C1_SPINE2            @[0.051,0,0] → SPINE3..5 (шаг 0.051)
   │     ├─ GAME_L1/R1_CLAV1       @[±0.142, 0.030, ∓0.036]
   │     │  └─ ARM1 → TWIST1 / ARM2 → TWIST2 → BLADE1/2 → ARM3
   │     │     └─ WEAPON1, FINGER1..15, ATT_*_SHOULDERARMOUR
   │     ├─ GAME_C1_NECK1 → NECK2 → HEAD1 → JAW1 → JAW2
   │     ├─ ATT_C1_CHESTARMOUR, GAME_C1_RIFLEATTACH
   │     └─ ... attach-точки (HOLSTER/COMMUNICATOR/TRICORDER)
   └─ GAME_L1/R1_LEG1 @[±0.094,-0.105,∓0.005] → LEG2..5, ATT_*_LEG2ARMOUR
```

### Важные семантические факты

- **Единицы rest-поз — метры** (HIP1 на `y=1.093` ≈ высота таза 1.09 м, что
  согласуется с reference-габаритами тел в см ÷ 100).
- **SPINE1 имеет поворот ~90°** (кватернион ≈ `[-0.502,-0.498,0.501,0.499]`),
  поэтому SPINE2..5 смещаются по **X**, а не по Y (локальные оси).
- **L/R зеркальны**: X и rot зеркальны, Y/Z общие — подтверждает п.4 KB
  (например, `CLAV1` L=`[0.142,0.030,-0.036]`, R=`[0.142,0.030,+0.037]`).

## Расхождения с п.4 WARFRAME-KB.md (важно)

KB-список «Группы костей» был приблизительным. Фактический **базовый** скелет
тела (Wisp/Excalibur) содержит:

| В KB упомянуто | Фактически в базовом скелете |
|---|---|
| `GAME_C1_CHEST`, `CHEST1` | ❌ нет (нет в базовом теле) |
| `GAME_C1_HAND1` | ❌ нет — вместо него `ARM3` |
| `GAME_C1_TAIL1`, `WING` | ❌ нет (фрейм-специфичны) |
| `GAME_C1_JAW1/JAW2` | ✅ есть (в KB не упомянуты) |
| `GAME_C1_ARM3`, `WEAPON1` | ✅ есть (в KB не упомянуты) |
| `GAME_*_FINGER1..15` | ✅ есть (KB упоминал лишь частично) |
| `GAME_L/R1_LEG3..5` | ✅ есть (KB говорил только LEG1/2) |
| `ATT_C1_CHESTARMOUR` и др. | ✅ есть |
| `ATT_*_VENT*` (Gauss) | фрейм-специфичны (не в базовом) |

Полный актуальный список — `data/skeleton-hierarchy.json` (86 костей).

## Фрейм-специфичные кости (базовое тело)

Экспорт + сравнение 7 фреймов дало каталог доп. костей сверх универсальных 86
(данные: `data/frame-specific-bones.json`):

| Фрейм | Codename | Доп. костей | Имена |
|---|---|---|---|
| Wisp / Excalibur / Rhino | — | **0** | — |
| Chroma | Dragon | 2 | `GAME_L1_WING`, `GAME_R1_WING` |
| Nezha | Nezha | 1 | `GAME_C1_HOOP` |
| Protea | Odalisk | 12 | `GAME_L1/R1_GRENADE1..5`, `GAME_L1/R1_HATCH1` |
| Gauss | Sapient | 10 | `GAME_L1/R1_TWIST1B`, `ATT_L1/R1_VENTARM1/2`, `ATT_L1/R1_VENTLEG1/2` |

**Уточнения к KB п.4:**
- `GAME_C1_HOOP` (Нежа) и `GAME_*_GRENADE*` (Протея) — **подтверждены**.
- `ATT_*_VENT*` (Gauss) — не «13», а **8** (4 arm + 4 leg) + 2 `TWIST1B`.
- `GAME_C1_CHEST`/`CHEST1` — **нет даже у Rhino** (массивный фрейм, но 86 костей);
  вероятно, это кости другого контекста (Operator) или устаревшие данные.

**Особые отдельные скелеты** (не базовое тело, а альтер-формы/деко — при
аттаче НЕ к универсальному ригу): Titania Archwing (141 кость), Butterfly (4),
Protea TurretGun (20) / Dispensary (8) и т.п.

## Как расширить на все фреймы

Экспорт одного фрейма занимает <1 с. Для всех фреймов — цикл по
`--internal-path /Lotus/Characters/Tenno/<Frame>` (codename из
`data/codename-index.json`), затем `build_skeleton_canonical.mjs` по каждому
`*Body_skel.glb`. Это даст фрейм-специфичные кости (CHEST/TAIL1/WING/VENT/HOOP/GRENADE…),
которых нет в базовом риге.
