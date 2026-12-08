# 汉化补丁网页（原型）

玩家选择自己的原版 ROM，浏览器内按 MD5 识别版本、打 IPS 补丁，选择成品（美版第一世代）、存档版本和 logo，下载 3DS VC（Luma3DS）补丁包或汉化 ROM。全部在前端完成，ROM 不上传。

## 目录

- **两个站点**：`python3 build_patches.py` 一次生成两个，页面文件（`index.html`、`bps.html`、`*.js`、`style.css`、截图）相同，只差数据：
  - `g1g2patcher/`（约 22MB）：现在上传用。日版汉化暂未推出：不含日版补丁，`versions.json` 只留日版原版的 MD5 和名称（`released: false`）；首页日版一行显示删除线和“日版汉化暂未推出”，读到日版 ROM 时提示暂不支持。
  - `g1g2patcher_jp/`（约 29MB）：含日版汉化，测试用，日版推出时上传这个；首页显示正常的日版一行（`app.js` 按 `versions.json` 切换带 `data-jp` 的文字）。
  - 构建时会删掉两个站点里的 `.DS_Store` 和 `._*`，并放一个空的 `.nojekyll`（GitHub Pages 不经 Jekyll 直接发布），最后写出站点文件清单 `files.json`。
  - `offline/`（源在 `webpatcher/offline/`，构建时复制进两个站点）：下载副本用的启动脚本。`serve.py` 只用 Python 3 标准库，在 127.0.0.1:47321（被占用时换空闲端口）开服务并用默认浏览器打开，`--no-browser` 不开浏览器；`start-mac.command`、`start-windows.bat`（先 `py -3` 再 `python`）、`start-linux.sh` 双击启动。网页打包时把它们放到 zip 根目录，`.command` / `.sh` / `.py` 设为可执行。
  - 首页最下方“下载本站”：按 `files.json` 在浏览器里把全站文件打成 `pokemon-chs-patcher.zip`（附说明：双击 index.html 读不到补丁，需 `python3 -m http.server` 或上传到静态网页空间）。所以构建后不要再往站点里手动加文件，否则清单里没有。
  - 上传：把 `g1g2patcher/` 里的全部内容（含 `.nojekyll`）放到 GitHub Pages 仓库的根目录或子目录即可，都是相对路径，不需要在服务器上构建。`g1g2patcher/` 有 100 多个文件，GitHub 网页拖拽上传一次最多 100 个，建议用 git 或 GitHub Desktop 推送；用 Finder 打开过文件夹后会重新生成 `.DS_Store`，上传前重新跑一次构建或在仓库里忽略它。
- `build_patches.py`：生成 `patches/`、`logos/`（取自 G2logochanger）、版本区别对照表和 `versions.json`。每次重新编译 ROM 或换发布包后运行一次。改页面只改 `g1g2patcher/` 里的文件，`g1g2patcher_jp/` 每次构建时从 `g1g2patcher/` 复制。
  - 原版 ROM 取自 `_PMG2/pokerelease/original_ROM/`（只读，不进 `g1g2patcher/`）。
  - 日版汉化取各 repo 的 `lumavcpatch/`；美版金银水晶取 `pokeg1jpn/【美版汉化】金银水晶v161/`，美版红绿蓝黄取 `pokeg1jpn/【美版汉化】红绿蓝黄 v130/`（换版本时改脚本里的 `US2` / `US1`）。
  - 每个原版有一个或多个成品（edition），各有自己的 IPS、VC Title ID 与 VC 文件、存档变体、汉化版本号和更新说明。
  - 汉化版本号：日版从源码读取（第一世代 `ChsVersionText`、日版金银 options `.Version`、水晶 `CHS_VERSION`）；美版取发布包文件夹名（金银水晶另与源码 `CHS_VERSION` 核对）。显示为 `v0.1.0`、`v1.6.1`、`v1.3.0`。
  - 更新说明：`_PMG2/pokegoldCHS/VersionUpdate.md`、`_PMG2/pokecrystal_cn_build/pokecrystalCHS/VersionUpdate.md`、发布包里的 `汉化版更新历史-红绿蓝.md`、`汉化版更新历史-黄.md`，转成 `g1g2patcher/patches/changelog/*.html`；拖入美版原版 ROM 后，识别结果下方显示对应的更新说明，默认收起，点开时载入。
  - 原版的 No-Intro 名称（`NO_INTRO`，按 MD5；名称和 CRC32 取自 libretro-database 收录的 No-Intro Game Boy / Game Boy Color DAT，2026.11.14）：构建时核对 CRC32，并把名称、大小、CRC32、MD5、SHA-1 写进 `versions.json`；首页“原版 ROM 信息（No-Intro 命名）”展开后列出当前站点支持的原版。
  - BPS 补丁（`bps.html`）：每个成品按“存档版本 × logo”各出一个，存在 `patches/<id>/bps/`，用 `_PMG2/pokerelease/flips`（Floating IPS，delta 方式）生成，再用 flips 应用回去核对；宝可梦 logo 的组合先改 $3FFF 再用 pret 的 `tools/stadium` 重算校验。`g1g2patcher/` 24 个、`g1g2patcher_jp/` 32 个，与网页打出的 ROM 的 MD5 一致。BPS 页面只提供“附带虚拟传送地区设置”这一个 3DS 选项（勾选时下载 BPS + `luma/titles/00040000000C9C00/locale.txt` + 说明的 zip），不提供 VC 补丁包。
  - VC 文件不放：ROM（页面生成）、`face_cgb.ttp`（取自任天堂水晶 CIA 的 GBC 边框）、游戏本体的 `locale.txt`。
- `make_previews.py`：用 SameBoy（`pokegoldjpn/sameboy_test`）截美版第一世代 14 个成品的标题画面，以及精灵宝可梦·红、绿、蓝各自原版 / 彩色 Gen1 / 彩色 Gen2 的大嘴蝠图鉴（共 9 张，原版用 SGB 配色），存到 `g1g2patcher/previews/`。发布包更新时再跑。
- `g1g2patcher/`：要部署的静态网页（GitHub Pages 等），只含补丁和截图，不含任何 ROM。
  - `index.html` + `app.js`：首页，拖入原版 ROM 在浏览器里打补丁，下载汉化 ROM 或 3DS VC 补丁包。
  - `bps.html` + `bps.js`：“只下载 BPS 补丁”页面（首页有入口），不需要原版：选原版 → 版本 / 画面 → 存档版本 → logo，图像预览、大嘴蝠对比、效果图、版本区别对照表、更新说明都和首页一样；3DS 只提供“附带虚拟传送地区设置”。另有“下载全部 BPS 补丁”：在浏览器里把站点的全部 BPS 按原版分文件夹打成 zip（`g1g2patcher/` 24 个约 9.3MB，`g1g2patcher_jp/` 32 个约 11.7MB），附按 `versions.json` 生成的说明.txt（每个原版的 No-Intro 名称和 MD5，每个补丁的版本 / 画面 / 存档版本 / logo 和打完后的 MD5）；页面上有“各版本是做什么的”简要说明。
  - `common.js`：两个页面共用的界面（版本 / 存档版本 / logo 选择和图片、更新说明、原版 ROM 信息、日版文字切换）；`style.css`：共用样式。
  - `patcher.js`：MD5、IPS、ROM 头识别、存档版本、logo 与竞技场校验、zip（仅存储，UTF-8 文件名），可在 node 里 `require` 测试。

## 支持的原版

| id | 原版 | 原版 MD5 | 成品 → VC |
|---|---|---|---|
| red | 日版红 1.1 | `4c44844f8d5aa3305a0cf2c95cf96333` | 日版 VC 0004000000170C00 DMGAPAJ1.B90 |
| green | 日版绿 1.1 | `16ddd8897092936fbc0e286c6a6b23a2` | 0004000000170D00 DMGAPBJ1.B91 |
| blue | 日版蓝 | `c1adf0a77809ac91d905a4828888a2f0` | 0004000000170E00 DMGAPEJ0.C62 |
| yellow | 日版黄 1.3 | `90ae2ea218f8e21afa678c6a4e7b6013` | 0004000000170F00 DMGAPSJ3.E58 |
| gold | 日版金 1.1 | `79aece8a042e4fa57aba9455c4d21a97` | 0004000000172300 DMGAAUJ1.H98 |
| silver | 日版银 1.1 | `75519c8b57cea3ac91133b3dec7658de` | 0004000000172400 DMGAAXJ1.H99 |
| crystal | 日版水晶 | `9c3ae66bffb28ea8ed2896822da02992` | 0004000000172500 CGBBXTJ0.534 |
| gold_us | 美版金 | `a6924ce1f9ad2228e1c6580779b23878` | 英文版 VC 0004000000172600 DMGAAUP0.J56 |
| silver_us | 美版银 | `2ac166169354e84d0e2d7cf4cb40b312` | 0004000000172700 DMGAAXP0.J57 |
| crystal_us | 美版水晶 1.1 | `301899b8087289a6436b0a241fbbb474` | 0004000000172800 CGBBYTE1.784 |
| red_us | 美版红 | `3d45c1ee9abd5738df46d2bdda8b57dc` | 宝可梦·红 → 英文版红 171000；精灵宝可梦·红（普通 / 彩色 Gen1 / 彩色 Gen2）→ 法文版红 171600 |
| blue_us | 美版蓝 | `50927e843568814f7ed45ec4f944bd8b` | 宝可梦·蓝 → 英文版蓝 171100；精灵宝可梦·绿（3 种）→ 法文版蓝 171700；精灵宝可梦·蓝（3 种）→ 西班牙文版蓝 171A00 |
| yellow_us | 美版黄 | `d9290db87b1f0a23b89f99ee4469e34b` | 宝可梦·黄 → 英文版黄 171200；精灵宝可梦·皮卡丘（普通 / 颜色可切换）→ 法文版黄 171800 |

其他 ROM 按 ROM 头给出提示：不支持的版本号（红绿 1.0、黄 1.0–1.2、日版金银 1.0、美版水晶 1.0）、欧洲各语言版、其他地区、已汉化的 ROM、内容不符的 ROM。

## 存档版本、logo、校验、VC

- 存档版本：日版水晶 64KB（MBC30，VC 用）/ 32KB（MBC3，去除了除 GS 球事件以外的手机联动）；美版金银 GBC 专用版（MBC3，VC 用）/ GB/GBC 共通版（MBC30）。各版本之间只差文件头 $149 和 $14D，页面改 $149 后重算文件头校验和与全局校验和。
- logo（美版汉化金银水晶）：$3FFF = $00 精灵宝可梦、$A0 宝可梦。改完后重算竞技场（Pokémon Stadium 2）校验数据——ROM 末尾的 N64PS3 块（每半个 bank 的 16 位和 + CRC），美版水晶还有其前面的 base 块（各 bank 是否与原版相同）——最后重算全局校验和 $14E。算法同 pret `tools/stadium.c`，已与其输出逐字节比对。文件头校验和 $14D 不覆盖 $3FFF，不变。
- VC 的 `.patch` 不引用 $3FFF、文件头和末尾的竞技场数据，改 logo 后照常可用。
- VC 补丁包只提供给 VC 对应的存档版本（美版金银 MBC3、日版水晶 MBC30）；选了另一个存档版本时 VC 按钮不可用。
- 美版第一世代彩色版的 VC 包另含 `code.ips`（修 VC 地图色板发白）和 `romfs/config.ini`（SoundMultiSample 2）。
- Luma3DS 的 `locale.txt`（loader `loadTitleLocaleConfig`）：放在 `luma/titles/<本体 Title ID>/`，固定列 `RRR LL CC SS` = 地区、语言、国家（Luma 列表里的两字母代码）、州/省（两位十六进制），最多读 12 字节，每项单独生效；国家写 `00` 等不在列表里的值时不生效。
  - VC 游戏本体不需要 `locale.txt`；只有宝可梦虚拟传送（本体 `00040000000C9C00`，不是更新数据的 `0004000E…`）需要：非 VC 游戏地区的 3DS 要让它以游戏的地区运行。
  - VC 包可选加入 `luma/titles/00040000000C9C00/locale.txt`：日版汉化 `JPN JP JP 00`（美版、欧版、韩版、港台版、神游机用），美版汉化 `USA EN CA 00`（日版、韩版、港台版、神游机用，取自 `_PMG2/pokerelease/lumavcpatch/00040000000C9C00/`）。

## 本地测试

```bash
python3 -m http.server 8765 --bind 127.0.0.1 -d g1g2patcher      # 或 g1g2patcher_jp
```

然后打开 http://localhost:8765/ 。
