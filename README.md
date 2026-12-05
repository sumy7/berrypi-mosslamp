# 苔灯 Mosslamp

苔灯是一块跑在树莓派上的终端状态屏。主界面使用 TypeScript、Bun、React 和 OpenTUI，并通过 Zustand 管理导航、设置与采集状态，在小屏上全屏运行，支持触控和键盘输入。

- 大字时钟、农历、可翻页月历和指定地点的天气
- IP、上下行网速、CPU、内存、磁盘和温度
- 应用启动器、系统监控、日历、绘图、五点触控测试、颜色测试、宠物、鱼缸、设置和桌面登录自启动

## 安装

使用 **64 位 Raspberry Pi OS Desktop** 的 Wayland 会话和 **Bun 1.4.5 或更新版本**，并确保用户会话由 systemd 管理。桌面入口通过 Python 和 GTK/VTE 提供全屏窗口并转发触摸。已在树莓派 3B+（ARM64）上测试 Bun 1.4.5 和 OpenTUI 0.9.9。 [OpenTUI 运行环境](https://opentui.com/docs/getting-started/runtime-support/)

```bash
sudo apt update
sudo apt install git curl unzip python3 python3-gi gir1.2-gtk-3.0 gir1.2-vte-2.91 xdg-user-dirs
```

尚未安装 Bun 时，可以安装已测试的版本。 [Bun 安装文档](https://bun.com/docs/installation)

```bash
curl -fsSL https://bun.com/install | bash -s -- bun-v1.4.5
export PATH="$HOME/.bun/bin:$PATH"
bun --version
```

使用运行桌面的普通用户安装苔灯。

```bash
git clone https://github.com/sumy7/berrypi-mosslamp.git
cd berrypi-mosslamp
./mosslamp install
~/.local/bin/mosslamp start
```

安装后，桌面会出现 **苔灯 Mosslamp** 图标。点图标可全屏进入苔灯。退出时，在 **启动器** 里点 **回到桌面**。每次登录桌面后，苔灯会自动启动。

## 管理命令

| 命令 | 用途 |
| --- | --- |
| `./mosslamp install` | 从源码目录安装或更新 |
| `~/.local/bin/mosslamp start` | 全屏启动 |
| `~/.local/bin/mosslamp stop` | 停止苔灯并回到桌面 |
| `~/.local/bin/mosslamp restart` | 重启苔灯 |
| `~/.local/bin/mosslamp status` | 查看运行状态 |
| `~/.local/bin/mosslamp logs` | 查看运行日志 |
| `~/.local/bin/mosslamp uninstall` | 卸载苔灯、桌面图标和登录启动项 |

卸载后会保留你的配置文件，以及另外安装的系统依赖和 Bun。

源码更新后，重新安装，再重启以载入新版本。

```bash
git pull --ff-only
./mosslamp install
~/.local/bin/mosslamp restart
```

## 操作

| 按键 | 用途 |
| --- | --- |
| `L` | 打开启动器，在启动器里按下可返回主界面 |
| `1`–`8` | 在启动器依次打开系统监控、触控测试、颜色测试、设置、日历、绘图、宠物和回到桌面 |
| `D` / `T` / `C` / `S` | 在启动器打开系统监控、触控测试、颜色测试和设置 |
| `M` | 在主页或启动器打开日历 |
| `H` / `W` | 在主页打开时钟和天气 |
| `P` | 在启动器打开绘图 |
| `E` | 在启动器打开宠物 |
| `9` / `A` | 在启动器打开鱼缸 |
| `R` | 刷新读数，在触控测试里重新开始 |
| `←` / `→` | 在主界面翻月，在系统监控和设置中切换标签 |
| `0` | 回到本月 |
| `B` / `Esc` | 返回上一层 |
| `Q` | 在启动器打开「回到桌面」 |

点主页的 **启动器**，可直接点击应用，也可以用方向键选择并按 `Enter` 打开。各应用使用统一窗口，标题和标签在上方，操作菜单在底部。点「返回主页」可直接回到时钟主页。

在 **触控测试** 中，依次点四角和中央的目标。结果按终端字符格显示落点偏移。

### 系统监控（System Dashboard）

从 **启动器** 打开 **系统监控**。默认打开 **总览**，整合 CPU、内存、存储、温度、供电和网络的关键读数。其他四个标签对应 **CPU**、**内存**、**存储** 和 **网络**，可查各核心负载、Swap、根分区 I/O 和各网卡数据。

点标签、用 `1`–`5` 或按左右方向键切换。内容超出屏幕时，可拖动右侧滚动条，或用滚轮、上下方向键及 `PgUp` / `PgDn` 查看。用 `B` 或 `Esc` 返回主页。这个应用的紧凑监控概览参考了 [SystemPi](https://github.com/WastelandSYS/systempi)。

### 颜色测试

从 **启动器** 打开 **颜色测试**。点击色块进入纯色全屏，再点一下或按 `B` / `Esc` 返回调色盘。点调色盘底部的「返回主页」关闭颜色测试。也可以用方向键选择色块，按 `Enter` 全屏。纯色可用于检查偏色、亮度不均和坏点。

### 绘图

从 **启动器** 打开 **绘图**。右侧工具栏从上到下是六个色块、画笔和橡皮图标，以及一排表示粗细的像素圆点。点按或拖动左侧画布可以画线或擦除，画笔和橡皮共用粗细设置。绘图在苔灯本次运行期间保留，返回主页后可继续。

### 宠物

从 **启动器** 打开 **宠物**，点「选择宠物」切换苔灯看板娘、树莓派主板或树莓果。「在桌面显示」默认关闭，打开后，宠物会在苔灯主页来回反弹。选择与开关会自动保存。

点「启动全屏屏保」可在黑底上单独显示正在移动的宠物，减少长时间显示静态界面的情况。按任意键或点一下屏幕可返回「宠物」。树莓果优先使用 Raspberry Pi OS 自带的树莓标识，Mock 等缺少系统素材的环境会显示内置像素树莓果。Raspberry Pi is a trademark of Raspberry Pi Ltd. [树莓派品牌指南](https://www.raspberrypi.com/trademark-rules/)

### 鱼缸

从 **启动器** 打开 **鱼缸**。鱼、水草、气泡和缸底都用字符绘制，背景随苔灯主题切换。轻触水中的任意位置，鱼食会从落点缓缓下沉，鱼儿会游过去吃。也可以点底部的「投喂鱼食」，或按空格、`Enter` 向鱼缸中间投喂。点「返回主页」或按 `B`、`Esc` 退出。

### 设置

从 **启动器** 打开 **设置**，点标签或用 `1`–`3` 切换。单选设置显示当前值，点设置行或聚焦后按 `Enter` 打开浮动菜单。选项超出菜单时，可以拖动右侧滚动条查看。用 `Esc` 或点菜单外侧取消。开关可直接点按切换。

| 标签 | 设置项 |
| --- | --- |
| 外观 | 切换简体中文、繁體中文、日本語或 English，切换纸白、苔绿和六款取色自 SystemPi 的主题 |
| 时钟 | 12/24 小时制、显示秒数、日历以周日或周一开始 |
| 天气 | 显示或隐藏天气，选择北京、上海、广州、成都或系统配置的地点 |

语言和主题即时生效。默认使用简体中文和纸白主题。设置自动保存在 `~/.config/mosslamp/preferences.json`，下次启动会自动加载。 [SystemPi](https://github.com/WastelandSYS/systempi)

### 日历

从 **启动器** 打开 **日历**，也可以直接点主页的月历。主页月历下方显示下次假期倒计时。

- **月历** · 点日期查看农历、干支生肖和节日。「休」标记放假日，「班」标记补班日。「今天」区显示当年的已历天数和年度进度。2026、2027 年农历依据香港天文台的公农历对照表。 [公历与农历日期对照表](https://www.hko.gov.hk/tc/gts/time/conversion.htm)
- **节假日** · 按年查看放假日期和补班安排。内置 2026、2027 年中国大陆的放假安排，断网可查。其他年份会提示当年数据未收录。 [2026 年通知](https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm) · [2027 年通知](https://www.gov.cn/zhengce/content/202611/content_7085101.htm)

点标签或按 `1`、`2` 切换。月历里用方向键选日期，`PgUp`、`PgDn` 翻月，`0` 回到今天。按 `B` 或 `Esc` 返回主页。

### 时钟和天气

点主页的时钟可查看大字时间、完整日期、农历和时区。可在窗口底部切换 12/24 小时制和秒数显示，也可以按 `F` 和 `S` 切换。修改会自动保存并应用到主页。

点主页的天气可查看当前地点的气温、天气状况、观测时间，以及从今天起五日的最低和最高气温。屏幕较小时，可滑动滚动条、使用滚轮或按上下方向键查看。点「返回主页」或按 `B`、`Esc` 可关闭应用。

## 地点与时区

默认显示北京天气，时钟使用 `Asia/Shanghai`。时区及「系统配置」对应的天气地点可以在 `~/.config/mosslamp/settings.env` 中配置，文件不存在时可创建。每行写一个 `变量=值`，值包含空格时用引号括起。

| 环境变量 | 用途 |
| --- | --- |
| `MOSSLAMP_TIMEZONE` | 时钟和日历使用的 IANA 时区 |
| `MOSSLAMP_WEATHER_LOCATION` | 显示的地点名称 |
| `MOSSLAMP_WEATHER_LATITUDE` | 天气查询纬度 |
| `MOSSLAMP_WEATHER_LONGITUDE` | 天气查询经度 |

例如，以下配置使用原来的北京位置和时区。

```dotenv
MOSSLAMP_TIMEZONE=Asia/Shanghai
MOSSLAMP_WEATHER_LOCATION=北京
MOSSLAMP_WEATHER_LATITUDE=39.9075
MOSSLAMP_WEATHER_LONGITUDE=116.39723
```

修改文件后运行 `~/.local/bin/mosslamp restart`。直接从终端运行时，将对应的变量设为环境变量。

## 在 SSH 终端预览

在树莓派的源码目录运行以下命令，可在当前终端体验同一个 TypeScript 界面。在启动器按 `Q` 返回终端。

```bash
bun install --frozen-lockfile
bun run start
```

## 在本地使用 Mock 调试

在 macOS 或 Linux 的终端里使用 Bun 1.4.5 或更新版本。从项目目录运行以下命令，无需树莓派、GTK/VTE 或 systemd。

```bash
bun install --frozen-lockfile
bun run start:mock
```

Mock 使用同一套桌面和键鼠交互。主页和系统监控使用模拟的设备读数，CPU 负载会周期变化，天气设置中的城市切换会显示对应的本地样例。启动后可离线调试。按 `L` 打开启动器，按 `1` 进入系统监控，按 `Ctrl+C` 退出。

调试设置保存在项目内的 `.mosslamp-mock/preferences.json`。删除该文件可恢复默认设置。

## 项目结构

| 目录 | 内容 |
| --- | --- |
| `src/desktop/` | 桌面入口、widget 布局、启动器和共享 Zustand 状态 |
| `src/apps/` | 独立应用模块，包括日历、时钟、天气、系统监控、设置、绘图、触控、颜色测试和宠物 |
| `src/ui/` | 应用共用的窗口、菜单和主题 |
| `src/i18n/` | i18next 初始化、语言配置及桌面共用翻译 |
| `src/system/` | 设备指标采集与状态汇总 |

每个应用在自己的 `index.ts` 导出配置，并在 `i18n/` 维护四种语言的资源。应用 ID 同时用作 i18next 命名空间。带窗口的应用声明 `Screen`，在启动器里显示的应用使用 `launcher` 定义快捷键，标题和简介来自应用自己的翻译。

应用可以导出 `widgets`，供桌面按位置、宽高和显示模式组合。时钟、天气和宠物作为桌面 widget 使用。新增模块在 `src/apps/index.ts` 注册，桌面布局在 `src/desktop/home.tsx` 定义。

## 天气数据

系统读数在树莓派本机采集。天气功能把配置的经纬度作为查询参数发送到 Open-Meteo，并按当前语言显示天气描述。天气数据由 Open-Meteo 提供，采用 CC BY 4.0。默认接入非商业 API。 [Open-Meteo](https://open-meteo.com/) · [CC BY 4.0 许可证](https://creativecommons.org/licenses/by/4.0/) · [许可与署名](https://open-meteo.com/en/licence) · [API 文档](https://open-meteo.com/en/docs)
