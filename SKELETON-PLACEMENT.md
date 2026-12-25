# Скелетная посадка deco (FK-расчёт позиций костей)

Инструмент и находки по точной посадке deco на базе `data/skeleton-hierarchy.json`
(авторитетный скелет из клиента, см. `SKELETON.md`).

## Инструмент: `scripts/compute_bone_world.mjs`

Forward-kinematics: по rest-трансформам (translation/rotation/scale + parent) считает
**мировую позицию каждой кости** (model-space, метры, origin у ступней) и находит
**L/R зеркальные пары**.

```powershell
node scripts/compute_bone_world.mjs <skeleton.json> <out.json>
```

Результат: `{ boneCount, world: { NAME: {pos:[x,y,z], parent} }, mirrorPairs: [{L,R,L_pos,R_pos,...}] }`.

Пример (Wisp):

| Кость | Мировая позиция (м) |
|---|---|
| `GAME_C1_ROOT` | `[0, 0, 0]` |
| `GAME_C1_HIP1` | `[-0.001, 1.093, -0.009]` |
| `GAME_C1_SPINE5` | `[0, 1.295, -0.010]` |
| `GAME_C1_HEAD1` | `[0, 1.666, 0.011]`  ← высота ~1.67 м, совпадает с reference-габаритами |
| `ATT_L1_SHOULDERARMOUR` | `[0.271, 1.427, -0.069]` |
| `ATT_R1_SHOULDERARMOUR` | `[-0.271, 1.427, -0.069]`  ← X зеркален, Y/Z равны |

Найдено **36 L/R зеркальных пар** (CLAV1, ARM1..3, TWIST1/2, BLADE1/2, WEAPON1,
FINGER1..15, LEG1..5, SHOULDERARMOUR, LEG2ARMOUR, VENT*, …).

## Ключевая находка: fitment зашит прямо в скелет

Сравнение мировых позиций общих костей Wisp vs GaussDeluxeII:

| Кость | Wisp (м) | GaussDeluxeII (м) | Δ |
|---|---|---|---|
| `GAME_*` (spine/head/arms/…) | — | — | **≤ 0.005 м** (универсальны) |
| `GAME_L1_LEG2` | — | — | 0.037 м (rest-поворот ноги) |
| `ATT_L1_SHOULDERARMOUR` | `[0.271, 1.427, -0.069]` | `[0.244, 1.478, -0.064]` | **0.058 м** |
| `ATT_L1_LEG2ARMOUR` | `[0.157, 0.153, -0.137]` | `[0.138, 0.153, -0.126]` | **0.022 м** |
| `ATT_C1_CHESTARMOUR` | `[0, 1.385, 0.115]` | `[0, 1.380, 0.106]` | **0.010 м** |

**Вывод:**
- **`GAME_*` кости** — позиции универсальны (одинаковы у всех фреймов).
- **`ATT_*` армор-кости** — позиции **пер-фреймовые** (движок двигает точку крепления
  брони на 1–6 см под форму тела). Это и есть тот fitment, который раньше
  подбирался вручную — теперь он известен **точно из скелета**.

Практика: если крепить броню к `ATT_*`-костям, игра сама позиционирует её под фрейм;
если к `GAME_*` — нужен offset, который теперь считается из мировых позиций, а не
калибруется.

## L/R зеркало

Для любой пары (`X` зеркален, `Y/Z` равны) можно автогенерировать L-вариант из R
(и наоборот). Правило из KB (GrnAmphis): offset `X/Y` общие, `Z` и `rotX/rotY`
зеркальны. Скелет даёт точные значения для проверки/генерации.

**Точная формула зеркала fitment** (проверена на GrnAmphis R/L):
- позиция `[x,y,z]` → `[x,y,-z]` (зеркалится только Z);
- поворот (кватернион `[x,y,z,w]`) → `[-x,-y,z,w]` (зеркалятся X,Y).

**Реализовано в менеджере** (`studio/server.cjs`): флаг `ENABLE_FITMENT_MIRROR`
в Lua + `mirrorPos/mirrorRot/mirrorCarrier/side` в endpoint `/api/extras/fitments`.
При несовпадении стороны deco (`fit.side`) и стороны кости (`_L1_`/`_R1_`) fitment
зеркалится (pos + rot + carrier). Это чинит «левую на правой» — броня перестаёт
висеть в воздухе с чужой поправкой.

## Данные

- `data/bone-world-wisp.json` — мировые позиции 86 костей Wisp.
- `data/bone-world-gaussdeluxeII.json` — мировые позиции 104 костей GaussDeluxeII.
- `data/frame-specific-bones.json` — каталог доп. костей по фреймам (7 проверенных).
- `data/frame-specific-bones-full.json` — полный каталог по 65 codename (best-effort, см. ниже).

## Сверка fitment-scale (priority 2)

Скрипт `scripts/fitment_crosscheck.mjs`: сравнение `scale` в `armor-fitments.json`
(180 920 записей) против авторитетных высот тел (reference).

**Результат:** `scale` ≈ **1.0** для всех базовых тел независимо от роста
(корреляция «высота ↔ медианный scale» = **0.003**).

| Что это значит |
|---|
| `scale` **НЕ** кодирует подгонку под размер тела. |
| `scale = 0.08` / `0.00` — маркер **скрытого** deco (как `SetMeshScale(0)`). |
| Реальная подгонка — в `OverrideTable.pos/rot` **и** в пер-фреймовых `ATT_*` костях (см. выше), а не в `scale`. |

**Вывод (связка priority 3 + 2):** fitment = пер-фреймовые `ATT_*` кости +
`OverrideTable.pos/rot` (почти identity), при `scale ≈ 1.0`. Это объясняет, почему
«белый предмет = нет тинта» и «фулл-сет без материала» ведут себя так: геометрия и
посадка уже в скелете, а `scale` почти всегда нативный.

## Полный каталог фрейм-костей (priority 1)

`scripts/build_full_frame_catalog.mjs` экспортировал все 65 codename из U44-кэша
(`Warframe-Exporter`) и собрал `data/frame-specific-bones-full.json`.

**Заметные фрейм-специфичные кости (базовое тело):**

| Фрейм | Codename | Доп. кости |
|---|---|---|
| Chroma | Dragon | `GAME_L1/R1_WING` |
| Nezha | Nezha | `GAME_C1_HOOP` |
| Grendel | Devourer | `GAME_C1_BELLY1` |
| Gauss | Sapient | `ATT_L1/R1_VENT*` ×8 (+`TWIST1B` ×2) |
| Voruna | Lycath | `*FENRUS/MEZZIK/SHYUR/VONELL*` (62 — 4 волчьи головы) |
| Qorvex | Brutalist | `*PLATE*`/`*BITS*` (224) |
| Xaku | BrokenWarframe | `*ARMOR` (25) |
| Lavos | Alchemist | `TUBEA/TUBEB ATTCH` (12) |
| Protea | Odalisk | `GAME_L1/R1_GRENADE1..5`, `HATCH1` (12) |
| Equinox | Anima | без доп. (86) |

> ⚠️ Best-effort: детект «базового тела» по «минимум отсутствующих костей» иногда
> выбирает полнокадровый шлем/делюкс вместо базового тела (напр. Protea→`HAT` вместо
> `GRENADE`, Gauss→пропущен `TWIST1B`). Для точности конкретного фрейма — смотреть
> его `*Body_skel.glb` напрямую (`build_skeleton_canonical.mjs`).

## Точный реплей калибровки GrnAmphis (итог)

Скрипт `scripts/replay_calibration.mjs` попытался воспроизвести нативную
калибровку `GrnAmphis` на GaussDeluxeII (`LocalPosition [0.17,-0.05,0.07]`,
`LocalRotation [-0.078204,-0.057913,-0.176567,0.979466]`, кость `ATT_R1_LEG2ARMOUR`)
из разницы позиций костей между базовым Gauss и GaussDeluxeII.

**Результат — скелет НЕ воспроизводит fitment:**

| Кость | base vs deluxe (FK) |
|---|---|
| `ATT_R1_LEG2ARMOUR` | Δ = **0.0000 м** (идентична) |
| `ATT_L1_LEG2ARMOUR` | Δ = 0.0000 м |
| `ATT_R1_SHOULDERARMOUR` | Δ = 0.0000 м |
| все `GAME_*` кости | Δ ≤ 0.001 м |

Весь скелет **идентичен** между скинами одного фрейма (base = deluxe = prime).
Значит `[0.17,-0.05,0.07]` кодирует **разницу меш-геометрии**, а не костей.

**Габариты мешей** (`scripts/glb_bounds.mjs`, `data/body-mesh-dimensions.json`,
334 тела):

| Тело Gauss | size (X×Y×Z, м) |
|---|---|
| `SapientBody` (base) | 1.275 × 1.704 × **0.459** |
| `GaussDeluxeIIBody` | 1.270 × 1.700 × **0.513** (глубже на **5.4 см**) |
| `GaussDeluxeBody` | 1.317 × 1.723 × 0.498 |
| `GaussPrimeBody` | 1.275 × 1.694 × 0.481 |

### Итоговая модель placement (важно)

```
итог = ATT_*-кость (пер-ФРЕЙМ)  ×  OverrideTable-fitment (пер-МЕШ/скин)
```

- **Скелет** (`ATT_*`): пер-фреймовый (Wisp ≠ Gauss), но **одинаковый** у скинов
  одного фрейма (base = deluxe = prime).
- **OverrideTable** (`armor-fitments.json`): пер-мешевый (`LocalPosition/Rotation/
  MeshScale`), кодирует форму конкретного тела (делюкс глубже/шире).
- Поэтому калибровку `[0.17,-0.05,0.07]` нельзя «вывести из скелета» — она живёт в
  OverrideTable и связана с **габаритами меша**, а не с позициями костей.

Это закрывает вопрос «скелет vs fitment»: скелет даёт cross-frame посадку,
OverrideTable — cross-skin посадку. Оба источника теперь авторитетны
(`skeleton-hierarchy.json` + `armor-fitments.json` + `body-mesh-dimensions.json`).
