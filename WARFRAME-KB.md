# Warframe Modding Knowledge Base

Сводная база знаний по моддингу Warframe (Cosmetic Studio + OpenWF). Собрана из SESSION-*.md, HANDOFF.md, NATIVE-ATTACHMENTS.md, ANIMATIONS-PROTOFRAMES-RESEARCH.md, CHANGELOG.md, README.md и сессии skin-elements. Реюзабельные факты, а не нарратив.

---

## 1. Инфраструктура и окружение

| Компонент | Значение |
|---|---|
| Рабочая папка | `C:\Users\yan\Documents\deepseek-harness\default-workspace` (студия в `studio/`) |
| Studio-сервер | `node studio/server.cjs`, HTTP **6191** (env `STUDIO_PORT`); страницы `/` (Bake), `/extras` |
| OpenWF | `http://127.0.0.1:6155` |
| MongoDB | `mongodb://127.0.0.1:27117`, БД `openWF`, коллекции `inventories`, `loadouts`, `accounts`, ... |
| Клиент игры | `D:\WarframeOffline\Client44` |
| Сервер игры | `D:\WarframeOffline\SpaceNinjaServer` (Node-модули здесь, в т.ч. `mongodb`) |
| Скрипты | `D:\...\OpenWF\Scripts` (`.pluto`) |
| Патчи | `D:\...\OpenWF\Metadata Patches` (`.txt`) |
| Sandbox-инвентарь | `_id = 6b1fca4ec1b5a22c2b8e6c82`, аккаунт `yan-sandbox-30194a9d@local.test` (основной `yan@local.test` **не трогать**) |
| Node | v24.21.0 (встроенный `fetch`) |
| Версия | U44; U45-направление заморожено |

- **Git нет** — откат только файловыми бэкапами (`state.backup-*.json`, `backups/YAN-*`, `D:\WarframeOffline\Backups\...`, `D:\WarframeOffline\Sandbox\...`).
- Автозапуск: `Start-Studio.cmd` вызывается из `Start-Server.cmd` → студия стартует вместе с сервером.
- Долгие стартовые сканы типов → зависание 25–29 с; каталоги (`known`/`cosmetic`/`armor`/`bones`/`defaults`) **кэшировать**.

---

## 2. Метаданные: как читать и загружать

### Чтение (API)
- `GET http://127.0.0.1:6155/get_effective_metadata_as_json?<path>` — отдаёт «эффективные» метаданные (база + применённые патчи) как JSON.
- `GET .../get_effective_metadata?<path>` — тот же контент как EeNotation-текст.

### Состояния ответа
- **`no such patch`** — предмета нет в `metadata_patches` (базовый контент, ещё не прочитан игрой / не попал в map).
- **`patch not applied (yet)`** — предмет ЕСТЬ в map (был прочитан или есть патч), но `applied=false` (после `reload_metadata_patches` или до полного рестарта).

### Как заставить метаданные появиться
OpenWF отдаёт метаданные **только уже загруженных игрой** предметов. Триггеры загрузки (по надёжности):
1. **`Avatar:Attach(Type(deco), bone, offset)`** — реально грузит deco-тип **и его `AutoSimChildren`**. Самый надёжный способ.
2. **`cust:SetSkin(Type(path), slot)`** — грузит метаданные **кастомизации** (но не всегда вложенные deco-типы; в цикле без задержек грузит не все).
3. **`Type(path)`** — грузит тип-объект, но **НЕ триггерит** `serialiseProperyText` → метаданные через `get_effective_metadata` всё равно не появятся.

Плюс глобальный тумблер: **`/save_all_metadata?true`** (OpenWF) — при `true` каждый read метаданных создаёт implicit-patch, делая их доступными для `get_effective_metadata`. (Отключить: `/save_all_metadata?false`.)

### reload и кэш
- `reload_metadata_patches` — hot-reload: **НЕ регистрирует новые типы** и **не обновляет уже закэшированные wrapper-типы** (effective остаётся «patch not applied»).
- **Новые/изменённые типы видны только после полного рестарта игры (relogin).**

### Локальный дамп
- `extracted/` — 106k JSON-файлов метаданных (путь = путь типа, `/`→каталоги). Источник для `build-auto-children.cjs`.
- `itemlists-ru.json` — списки предметов (`WeaponSkins` 4796, `Suits` 121, ...). Формат `{uniqueName, name}`.
- `packages_owntext.jsonl` **не содержит** OverrideTable-типов (их отдаёт только `get_effective_metadata_as_json` по запросу).

---

## 3. Рендер / аттач (carrier + AutoSimChildren)

### Carrier-обёртка (главный паттерн)
Многие «предметы» — это **невидимая обёртка + видимое содержимое в `AutoSimChildren`**:
- Обёртка: `Mesh` отсутствует или placeholder (`PistolShell.fbx`) + `OverrideMaterial=[Hidden]`/`InvisMat`.
- Видимое: `AutoSimChildren` (cloth/FX/deco).

**Пример санданы** `PrimeAkrabuSyandanaDeco`:
- `Mesh=PistolShell.fbx` + `OverrideMaterial=[Hidden]` → обёртка невидима.
- `AutoSimChildren=[PrimeAkrabuSyandanaCloth]` → `PrimeAkrabuSyandanaCloth` (`Mesh=PrimeAkrabuSyandana_skel.fbx`) — видимая ткань.
- Ткань имеет свои `AutoSimChildren` (монетки `PrimeAkrabuCoin*SyandanaSkeletalCloth`).

### Как Attach обрабатывает AutoSimChildren
- Игра при `Avatar:Attach(wrapper, ...)` **сама доаттачивает** `AutoSimChildren` (сразу; probe: cloth `count=1`, `scale=1.0`).
- Менеджер их **синхронизирует** (тег/масштаб/цвет) через `syncAutoChildrenForBinding` → `eachAutoChild` → **`auto-children.json`**.
- **Правило:** если deco — carrier, его `AutoSimChildren` обязаны быть в `auto-children.json`, иначе менеджер не тегирует/не масштабирует видимое содержимое.

### auto-children.json
- Формат `{ parentType: [{type, scale}, ...] }` (рекурсивно: дети тоже могут быть родителями).
- Сборка: `node studio/build-auto-children.cjs` (читает `extracted/<deco>.json`; источники: signa/cosmetic/ephemera/syandana-catalog).
- **Ограничение:** хранит только `{type, scale}`, теряя `LocalPosition/LocalRotation` — стоит хранить и их (нужно для гринер-roll, капюшонов).
- Охват: в метаданных `AutoSimChildren` у ~16 330 типов, в json только ~378 родителя.

### Attach-механика (ограничения API)
- `Entity:Attach(type, bone, offset)` — offset в **локальных осях parent**; `bone` может быть `nil`; ребёнок наследует rotation/позицию/анимацию.
- `Avatar:Attach(type, bone, pos, Rotation(...))` — **4-й аргумент (rotation) игнорируется**.
- `SetRotation`/`SetPosition` на attached-ребёнке **не работают** (скелет перезаписывает transform; `GetPosition` может врать).
- `SetMeshScale` **работает live** (без перепривязки).
- `SetMeshScale(parent)` масштабирует offset детей, но `child:GetMeshScale()` остаётся `1.0` (mesh scale не наследуется).
- `Avatar:Attach(type)` без кости — root-attach → объект у ног (не для трансформов).
- `Entity:Destroy()` на привязанных к аватару — фактически no-op (утечка; чистит только relogin).
- Два аватара: `gRegion:GetLocalPlayerAvatar()` + объект с тегом `ArsenalAvatar` — extras вешать на оба.
- World-путь (`gRegion:CreateEntity`) — transform держится, но нет нативного depth-pass → x-ray/дёрганье. **Отвергнут.**

### Видимость/скрытие
- `SetVisibility(false,true)` + fallback `SetMeshScale(0)` — надёжно скрывает (skeletal cloth/Kullervo capes не скрываются одной видимостью).
- `restoreNativeSkinTree` — восстановление частей, скрытых прошлым экземпляром (scale≈0).
- Скрытые объекты копятся до relogin; **не удалять теги слепо**.

### Fitment / OverrideTable
- `OverrideTable=<Name>` у deco-типа → тип `<package>/<Name>` с `Overrides[] = {LocalPosition, LocalRotation(quat x,y,z,w), MeshType, PowerSuitType, MeshScale}` (обычно 300+ записей; у ~1028 deco-типов, 577 armor-deco).
- Lookup по `MeshType` (имя `_skel.fbx` body-меша) и/или `PowerSuitType` (путь `/Lotus/Powersuits/...`). Mesh-specific должен побеждать suit-specific.
- `MeshScale` = итоговый нативный масштаб (не множитель к metadata `Scale`).
- **Fitment-поворот (`LocalRotation`) нельзя применить через `SetRotation`/4-й аргумент Attach** — только через metadata-carrier (`AutoSimChildren.LocalRotation`) + полный relogin.
- `armorCorrections` = калибровкой измеренная копия OverrideTable, **потерявшая поворот** — не источник placement.

---

## 4. Кости и скелет (L/R асимметрия)

### Группы костей
- `GAME_C1_*`: `ROOT`, `HEAD1`, `NECK1`, `CHEST`, `CHEST1`, `SPINE1..5`, `HIP1`, `CLAV1`, `ARM1/ARM2`, `HAND1`, `LEG1/LEG2`, `TAIL1`, `WING`, `TWIST1/TWIST2`. L/R через `GAME_L1_*` / `GAME_R1_*`.
- `ATT_*` (armor-кости): `ATT_C1_CHESTARMOUR`, `ATT_R1/L1_SHOULDERARMOUR`, `ATT_R1/L1_LEG2ARMOUR`, `ATT_*_VENT*` (13 rest-костей).

### L/R асимметрия (ключевой факт)
- Кости L и R **зеркальны**, а deco-меш имеет **зашитую ориентацию** под конкретную кость. Движок **не зеркалит** deco при смене L↔R.
- Калибровка GrnAmphis (GaussDeluxeII): R offset `[0.17,-0.05,0.07]` rot `[-11.0,3.2,-17.7]`; L offset `[0.17,-0.05,-0.07]` rot `[11.1,-2.7,-17.9]` → X/Y общие, **Z и rotX зеркальны**.
- Поэтому deco на `GAME_R1_HAND1` может «сидеть», а на `GAME_L1_HAND1` — уезжать (нет авто-зеркалирования).

### Универсальные vs фрейм-специфичные
- `ATT_*` rest-кости совпадают у base/Deluxe/DeluxeII/Prime (DeluxeII отличается только `GAME_C1_HEAD1`).
- Фрейм-специфичные: `GAME_C1_HOOP` (Нежа), `GAME_*_GRENADE*` (Протея), `GAME_*_A*ARMOR` (Заку), `ATT_*_VENT*` (Гаусс).

### Гринер-скелеты
- Kahl / `GrineerFemaleBody` / `GrineerFemaleHead` — одинаковый roll **+12.48° вокруг Z** относительно Warframe/Operator; кватернион `{0,0,0.108692,0.994076}`. Компенсируется через `AutoSimChildren.LocalRotation`.

### character-space vs head-local
- Эвристика: `|center.y| > 0.7` (bbox mesh-space) → character-space → корень `GAME_C1_ROOT`; иначе head-local → `GAME_C1_HEAD1`.

### Скелет протофрейма / голова (тупик)
| Меш | Костей |
|---|---|
| `WF1999WispHead_skel.fbx` (голова протофрейма) | **179** (~100 лицевых) |
| `WispHelmet_skel.fbx` (обычный шлем) | **83** |
| `WispBody_skel.fbx` (тело Висп) | 87 |
| `WF1999WispBody_skel.fbx` (тело протофрейма) | 171 (без головы) |

- Голова применяется нативно через `UpgradeSkinOverride=WF1999WispWeaponSkin → TpMeshOverride=head_skel.fbx` + **`AnimController=MarieAnimController`** + `NamedSubTrees` (`IdleAdditive`/`IdleAdditivePose`/`EyesClosed`).
- Слот **Helmet невозможен**: лицевой меш требует Gemini-скелета (179 костей), шлем лигается к 83 → `GetMesh()` падает.
- Вывод: «голова/прайм-боди» — замена тела, в deco/фулл-сет не выносится без полного экспорта меша + ре-рига.

---

## 5. Материалы и тинты

- `OverrideMaterial=[Hidden]`/`InvisMat` — невидимая обёртка (carrier).
- `applyColors` параметры: `TintColor0..3`, `EmissiveTintColor`, `EnergyColor`, `GlowTintColor`, **`HighColor`/`LowColor`** (обязательны для FX-свечения, напр. Protovyre).
- Палитра: `suit:GetCustomization():GetColors(1)` (ColorCustomizationSlot.Attachments).
- `ColorSlot=Syandana`, `=Attachments`.
- **«Белый» предмет = нет тинта**: фулл-сеты (метапатчи) вешают deco как голые `UpgradeAutoChildren` **без материала/тинта** → в мире deco без тинта белые, в Арсенале кастомизация накладывает материал (войдшелл-оболочка). Разница Арсенал vs мир = разный путь наложения материала.

---

## 6. Слоты и кастомизация

### Индексы скинов (`cust:GetSkin(N)` / `SetSkin(type, N)`)
`PowerSuitCustomizationSlot` (0-indexed): `Helmet=0, ArmLeft=1, LegLeft=2, CustomEmblem=3, EventEmblem=4, AnimationSet=5, Neckwear=6, BodySkin=7, Chest=8, ArmRight=9, LegRight=10, Face=11, SigilChest=12, SigilBack=13, SpecialEvent=14, FxSet=15, SpecialFxSet=16`.

Дополнительно: **эфемера = 16, Signa = 25**. `CAPTURE_SLOTS = {1,2,8,9,10,11,25}`.

### Ключевые поля
- **`UpgradeSkinOverride`** — замена body-меша (слот BodySkin). НЕ переносится в deco.
- **`THIRD_PERSON_Attachment.UpgradeAutoChildren`** — deco-дети (это и есть «фулл-сет»/extra-слои).
- **`AttachedFxOverrides`** — FX-части скина.
- **`RequiredCustomizations`** — форсит другой скин (напр. пальто Вобана форсит Heirloom-скин).
- **`AdditionalItems`** — тянет за собой доп. предметы.
- **`ForcedCustomizations`** — напр. `{Helmet=...}` (волосы протофрейма).
- **`AlwaysAvailable=1`** — предмет бесплатный/всегда доступен.
- **`CompatibleSlots`** — допустимые слоты (`BodySkin`, `Face`, `Neckwear`, ...).
- Пустой слот = `EmptyCustomization`.

### Детект Арсенал vs мир
- `get_active_input_filter()` = `/Lotus/Types/Input/LoadoutReduxInputFilter` (Арсенал/Appearance), `/Lotus/Types/Player/TennoShipInputFilter` (корабль).
- Тег `ArsenalAvatar` может оставаться в регионе и вне Арсенала → **роль выбирать по input filter, не по тегу**.
- `cust:GetSkin(7)` — чтение body skin напрямую из игры.

---

## 7. Метапатчи и инвентарь

### Формат патча (`.txt` в Metadata Patches)
```
+<path>|/Lotus/Types/Game/LotusWarframeCustomization
Weapon=/Lotus/Types/Game/PowerSuits/PlayerPowerSuit
CompatibleSlots={Face}
LocalizeTag=...
Icon=...
AlwaysAvailable=1
THIRD_PERSON_Attachment={
UpgradeAutoChildren={
{ LocalPosition=... LocalRotation=... BoneName=... Type=<deco> ... }
}
}
+<store>|/Lotus/Types/Game/StoreItemSpecializations/LotusSuitCustomizationStoreItem
TypeName=<path>
...
> /Lotus/Types/Game/Store/ProductsManifest
a|StoreItems|<store>
```
- `Weapon=/Lotus/Types/Game/PowerSuits/PlayerPowerSuit` = совместим со **всеми** фреймами.
- Новый item-тип обязан регистрироваться в `ProductsManifest`.

### Инвентарь (`inventories.WeaponSkins`)
- Запись `{ItemType, IsNew, _id}`.
- **`_id` обязателен** для скоупа AlwaysAvailable-предмета по фрейму/конфигу: без `_id` предмет «протекает» на чужой фрейм («фулл-сет последнего сохранённого»). Детерминированный `_id = md5(ItemType)[0:24]`.
- `buildConfigSkins()` читает sandbox-инвентарь → сигнатуры `Suits[].Configs[]` (по слотам `{0,1,2,5,6,7,8,9,10,11}`).

---

## 8. Рецепты «чтобы заработало»

1. **Привязать extra** → `Avatar:Attach(type, bone, ...)`; никогда без кости (root утягивает к ногам).
2. **Сменить позицию live** → перепривязать слой к той же кости с новым offset (`reattachMovedBindings`), не `SetPosition`.
3. **Сменить масштаб live** → `SetMeshScale` прямо на привязанном объекте.
4. **Надёжно скрыть skeletal cloth** → `SetVisibility(false,true)` + fallback `SetMeshScale(0)`.
5. **Масштабировать вокруг центра** → offset `(1-scale)*meshCenter` (`mesh-centers.json`); `SetMeshScale` масштабирует от кости.
6. **Правильный fitment-поворот** → metadata-carrier с AutoSim `LocalRotation` из OverrideTable + `Avatar:Attach` + полный relogin.
7. **Закрасить FX-свечение** → `HighColor`/`LowColor` + Energy/Emissive/Tint.
8. **Загрузить новый/изменённый тип** → полный рестарт клиента (reload_metadata_patches не обновляет кэш).
9. **Загрузить метаданные конкретного предмета** → `save_all_metadata?true` + `Attach(Type(deco))` (или `SetSkin`) → потом `get_effective_metadata_as_json`.
10. **Сделать deco-only версию предмета с заменой тела** → патч только `UpgradeAutoChildren`, БЕЗ `UpgradeSkinOverride`/`RequiredCustomizations`.
11. **Не терять captured при рестарте** → `syncExtrasStatus`/`persistExtrasScript` с той же `GENERATION`.
12. **Не копить сущности при live-масштабе** → обновлять только затронутый слой, не полный `processAll` (накопленное чистит только relogin).
13. **Быстрый HTTP из игры** → встроенный `require("http").request` (~6 мс) вместо `io.popen('node/curl')` (~5 с).
14. **Определить Арсенал vs корабль** → `get_active_input_filter()`.
15. **Посадить direct-root капюшон** → `GAME_C1_ROOT`, carrier-дети → `GAME_C1_HEAD1`.
16. **Выровнять гринер-очки** → roll +12.48° Z через `AutoSimChildren.LocalRotation`.
17. **Кэшировать base-scale AutoSim-ребёнка** по ключу `parentType|childType` (не по userdata — `GetAllAttachments` возвращает новый wrapper на тот же entity).
18. **Не использовать metadata-патчи без явного разрешения пользователя.**

---

## 9. Специфичные «категории предметов»

- **Сандана** = carrier (`XxxSyandanaDeco` невидимая + `AutoSimChildren`=ткань) @ `GAME_C1_SPINE5`; слот Neckwear=6.
- **Signa** = слот 25; пустая кость / `HeirloomMesaSigna*` → заменить на `GAME_C1_HEAD1`; character-space меши → `GAME_C1_ROOT`.
- **Эфемера** = слот 16; меш → `GAME_C1_ROOT`, FX → `GAME_C1_SPINE2`.
- **Фулл-сет (Face=11)** = deco-дети скина без материала/тинта; для скрытия частей — `skinParts` + `fullSetMap`.
- **AUX с заменой тела** (пальто/накидки) — deco-only версия убирает `UpgradeSkinOverride`/`RequiredCustomizations`.

---

## 10. Официальный OpenWF (Bootstrapper / warframe-dll)

Источник: `warframe-dll-src/OpenWF/bootstrapper-manual.html`, `Metadata Patches.txt`, `Script API Reference.pluto`, исходники `main.cpp`/`owf_web.cpp`/`owf_config.cpp`. Официальный репозиторий: **https://github.com/spaceninjaserver/warframe-dll** (issues там же).

### Синтаксис метапатчей (полный, из мануала)
- `>` — начало патча; несколько путей через `&` (амперсанд в конце/начале строки).
- строка без спец-токена — добавляет top-level свойство (дубли резолвятся игнорированием последующих).
- `r|A|Z` — замена всех вхождений `A`→`Z`.
- `s|regex|subst` — regex-подстановка (Regex engine Soup).
- `q|path|value` — query-присваивание (напр. `q|Upgrades.0.Value|123`).
- `a|path|value` — append в массив (значение с `{` парсится как объект).
- `$clear` — выбросить оригинальные метаданные; `$debug` — логирование query-присваиваний.
- `+path|parentType` — **создать новый тип** (parent обязан существовать).
- Препроцессор: `$if` / `$elseif` / `$else` / `$endif` с Lua-выражениями (`can_add_new_types()`, `compareversions(owf_get_build_version(), "...") >= 0`).
- Несколько патчей на один путь **комбинируются**.
- Метапатчи применяются **только после рестарта игры**.
- Добавление новых типов через метапатчи: **>= U42**.

### Конфиг `OpenWF/Client Config.json`
`server_host`, `http_port`, `https_port`, `secure_connections`, `autologin`(+email/password), `fallback_language/VO/graphicsDriver/windowMode/cluster`, `high_damage_numbers_patch`, `simulacrum_blacklisted/whitelisted`, `save_all_metadata`, `write_all_metadata_reads_to_console/ee_log`, `write_patched_metadata_reads_to_*`, `fov_override`, `freecam`, `teleport`, `alternative_loading`, `client_http_port`, `keep_console_open` и др.

### HTTP-интерфейс (маршруты)
`/ping`, `/status`, `/memory`, `/scripts`, `/start_script`, `/start_script_inline`, `/autostart_scripts`, `/add_autostart_script`, `/remove_autostart_script`, `/get_effective_metadata`, `/get_effective_metadata_as_json`, `/save_all_metadata`, `/write_all_metadata_reads_to_console`, `/write_all_metadata_reads_to_ee_log`, `/write_patched_metadata_reads_to_*`, `/apply_hotfix`, `/version`, `/game_version`, `/toggle_console`, `/server_host`, `/pause_always_stops_time`.

### Команды (HTTP `/cmd?val`, WebSocket, `owf_command("cmd")`)
`logout`, `save_config`, `reload_hotkeys`, `reload_label_replacements`, `reload_metadata_patches`, `available_scripts`, `running_scripts`, `autostart_scripts`, `script_log`, `clear_script_log`, `stop_script`, `high_damage_numbers_patch`, `skip_mission_start_timer`, `disable_profanity_filter`, `simulacrum_blacklisted`, `simulacrum_whitelisted`, `alternative_loading`, `ee_log_in_console`, `fov_override`, `freecam`, `lockcam`, `gamecam`, `teleport`, `enable_pause_always_stops_time`, `disable_pause_always_stops_time`, `request_bgscript_broadcasts`, `download_latest_hotfix`, `check_for_updates`.

### Совместимость версий
Label Replacements ≥ U23; Scripting ≥ U14; High Damage Numbers U36–U41.1; Metadata Patches (Object Header) ≥ U22; **добавление новых типов ≥ U42**; Pause Always Stops Time ≥ U37; Overlay ≥ U22; Content Replacements U33.6–U39.1.

### Прочее
- **Tunables** (`/custom/tunables.json`): `prohibit_*` (skip_timer/filter/fov/freecam/teleport/scripts), `motd`, `token`, `nrs`, `irc`, `udp_proxy_upstream` (UDP-прокси на 127.0.0.1:6951), `disable_websocket`.
- **Label Replacements**: `OpenWF/Label Replacements.cat.txt` (формат CaT).
- **Content Management**: `OpenWF/Content/` — режимы Managed / Unmanaged / Passthrough.
- **WebSocket**: `ws://server_host:http_port/custom/ws`, сообщения `sync_inventory` / `sync_world_state` / `tunables` / `ports`.
- **Traffic deviations**: login/worldState/hub получают `buildLabel`+`clientMod`; login — `metadataPatchesInUse=1`; inventory.php — `xpBasedLevelCapDisabled`.
- **Lua API** (полный справочник): `OpenWF/Script API Reference.pluto` — `Type()`, `owf_is_key_down`, `owf_command`, `owf_register_command`, `Entity`/`Avatar` методы, `PowerSuitCustomizationSlot`/`ColorCustomizationSlot` енамы и т.п.
