# TennoGen Reference Files — Разбор и наработки

Источник: официальные reference-паки Warframe TennoGen. Цель — усилить контур
моддинга (OpenWF + metadata patches + attachments) авторитетными данными DE
вместо реверс-инжиниринга.

## 1. Что это и откуда брать

- **TennoGen Tool** — бесплатный Steam-инструмент (`steam://install/396050`,
  appid 396050), категория «Инструменты». С ноября 2025 — «Tool 2.0»: из него
  убрали превью/экспортёр, их делает **Blender-плагин** (превью + экспорт в
  `.zip`). Сам тул нужен **только для сабмита** в Workshop.
- **Reference-модели скачиваются напрямую с warframe.com, без тула.**
  По одному `.zip` на фрейм:
  `https://www-static.warframe.com/uploads/steamworkshop/{Name}.zip`
  (полный список — на странице
  [Content Files and Examples](https://www.warframe.com/en/steamworkshop/content-files-and-examples)).
- Имена с особым написанием: `Cyte09.zip`, `SiriusOrion.zip`.

## 2. Состав пака (на примере Gauss.zip, ~21 МБ)

```
GaussBody.fbx / .obj            — тело (статика)
GaussBodyClosed.fbx / .obj      — тело, закрытые флапы
GaussHelmet.fbx / .obj          — шлем (кастом-геометрия разрешена)
GaussHelmetClosed.fbx / .obj
Triangulated/GaussFlaps*.fbx    — флапы (открытые/закрытые)
InGameTextures/*TintMask_d.png  — тинт-маска (RGBA = каналы тинта)
InGameTextures/*_e.png          — эмиссив
InGameTextures/*_n.png          — нормали
SourceTextures/*Albedo.png      — альбедо/диффуз
```

### Ключевой факт: скелета в паках НЕТ
Бинарный FBX — **статичный меш** (геометрия + материалы). Сканирование не нашло
`GAME_*`, `ATT_*`, `Deformer`, `Cluster`, `Skin`, `Bone`, `LimbNode`,
`NodeAttribute`, `Skeleton`. Причина: «Warframe Skin» = только материалы +
кастомный шлем, риг артисту не нужен.

**Вывод:** авторитетный *скелет* отсюда не достать (кости `GAME_C1_*`/`ATT_*`
уже известны из клиента — `universal-bones.json`). Но достаётся **точная
геометрия и тинт-семантика**, см. ниже.

## 3. Система координат (важная находка)

Из `GaussBody.obj` (заголовок: «uses centimeters as units»):

| Величина | Значение |
|---|---|
| Оси | Y-up, X влево/вправо, Z вперёд/назад |
| Единицы | **сантиметры** |
| Origin | **у ступней** (min Y ≈ 1.8 см → земля Y=0) |
| Центральная линия | X=0.0 **точно** (меш зеркально-симметричен) |

Gauss body bounds (см): X `-63.76..63.76`, Y `1.84..170.37`, Z `-33.31..21.85`
→ размер **127.5 × 168.5 × 55.2 см** (высота ~1.69 м — реалистичный рост).

### Калибровка игровых единиц = метры
`pos`/`scale` в `armor-fitments.json` (OverrideTable) имеют порядок `~0.03`,
`~1.0`, а reference — сантиметры. Значит **игровая единица = метр = 100 см**
(reference `/100`). Это даёт авторитетный перевод между «игровыми» числами и
реальными сантиметрами для проверки fitment.

## 4. Семантика тинт-маски

`GaussBodyTintMask_d.png` (2048×2048), поканально:

| Канал | Покрытие (nonzero) | Mean | Смысл |
|---|---|---|---|
| **R** | **100%** | 255 | «Базовый» канал тинта (залит везде) |
| G | 17.8% | 44 | Акцентный канал (частично) |
| B | 25.0% | 63 | Акцентный канал (частично) |
| A | 82.9% | 28 | Акцентный канал (частично) |

→ **RGBA тинт-маски = 4 канала тинта** (`TintColor0..3` в терминах п.5 KB).
R — всегда-включённый базовый, G/B/A — частичные акценты. Это авторитетное
подтверждение раскладки каналов, которую раньше выводили эмпирически.

Поканальная статистика по всем фреймам — `data/tint-masks.json` (**41 фрейм**;
формат `{Frame: {<маска>.png: {size, R/G/B/A nonzero-доля, full_channels}}}`).
У части новых фреймов (Caliban, Citrine, Dagath, Dante, Gyre, Kullervo, Lavos,
Qorvex, Sevagoth, Styanax, Voruna, Yareli и др.) масок с именем `*TintMask_d`
нет — там другая раскладка текстур («Specular/Roughness/Diffuse»).

## 5. Маппинг codename ↔ display-name

Reference-имя файла ≠ внутреннее имя меша в клиенте:

| Display (reference) | Codename (клиент) | Suit | Базовый меш |
|---|---|---|---|
| Gauss | Sapient | `/Lotus/Powersuits/Runner/Runner` | `.../Sapient/SapientBody_skel.fbx` |
| Saryn | Medusa | `/Lotus/Powersuits/Saryn/Saryn` | `.../Medusa/MedusaBody_skel.fbx` |
| Equinox | Anima | `/Lotus/Powersuits/YinYang/YinYang` | `.../Anima/Anima_skel.fbx` |
| Nova | Antimatter | `/Lotus/Powersuits/AntiMatter/Anti` | `.../Antimatter/AntimatterBody_skel.fbx` |

(полная таблица suit→меш уже в `studio/warframe-base-meshes.json`)

Data-derived индекс **codename → suits + базовые меши** (без догадок о
display-name) собран из `warframe-base-meshes.json` → `data/codename-index.json`
(**65 codename**: `Sapient`, `Medusa`, `Anima`, `Antimatter`, `Gunslinger`,
`Berserker`, `Decree`, `Dragon`, `Faerie`, `Necromancer`, `MonkeyKing`,
`Stalactis`, `Devourer`, `Quill`, `Odalisk`, `Shield`, `Tengu`, `Lycath`,
`Wraithe`, `Brutalist`, `Hoplite`, `Mummy`, `Priest`, …).

## 6. Габариты по фреймам

Сводный результат батч-парсинга — `data/frame-dimensions.json` (**67 фреймов**:
все доступные из Content Files and Examples, включая `Cyte09`, `SiriusOrion`).
Формат: `{ "Frame": { "FrameBody": {center,size_cm,size_m,vertices}, ... } }`.

Пример (Gauss):

```json
"Gauss": {
  "GaussBody": {
    "vertices": 18937,
    "center": [0.0, 86.1025, -5.7307],
    "size_cm": [127.5183, 168.535, 55.1562],
    "size_m": [1.2752, 1.6853, 0.5516]
  }
}
```

## 7. Что это даёт контуру (и чего не даёт)

| Задача | Результат |
|---|---|
| Авторитетные габариты тела/шлема по фреймам | ✅ `frame-dimensions.json` |
| Калибровка см↔метры для fitment | ✅ /100 |
| Раскладка тинт-каналов (RGBA) | ✅ подтверждена |
| Маппинг codename↔меш↔suit | ✅ |
| Авторитетный скелет/кости | ❌ в паках нет (есть в клиенте) |
| Достать чужие неодобренные скины | ❌ невозможно (односторонний пайплайн) |

## 8. Скрипты (reusable)

- `scripts/download_remaining.py` — докачка фреймов с пропуском уже извлечённых.
- `scripts/download_frames.py` — батч-загрузка + парсинг OBJ → `frame-dimensions.json`.
- `scripts/rebuild_dimensions.py` — пересборка JSON по уже извлечённым папкам (рекурсивно; чинит вложенные паки вроде `Wisp/Wisp/TGenWisp.obj`).
- `scripts/collect_tintmasks.py` — поканальная статистика тинт-масок → `tint-masks.json`.
- `scripts/build_mesh_map.py` — data-derived индекс codename→suit→меш → `codename-index.json`.
- `scripts/parse_obj_bounds.py` — габариты отдельного OBJ.
- `scripts/analyze_tintmask.py` — поканальный разбор тинт-маски.
- `scripts/crossref.py` — сверка reference-фреймов со `studio/*.json`.

> ⚠️ Гоча: структура паков неоднородна. У части фреймов zip содержит **вложенную папку**
> (напр. `Wisp/Wisp/TGenWisp.obj`), а имена OBJ бывают нестандартными (`TGenWisp`
> вместо `WispBody`). Поэтому парсинг — **рекурсивный** (`rebuild_dimensions.py`),
> а не по верхнему уровню.

## 9. Как расширить

```powershell
python scripts/download_frames.py <Frame1> <Frame2> ...   # полный список фреймов — из Content Files and Examples
```
