# 苔灯 Mosslamp

苔灯是一块跑在树莓派上的终端状态屏。主界面用 TypeScript、Bun 和 OpenTUI 编写，在小屏上全屏运行，支持触控和键盘输入。

- 大字时钟、农历、可翻页月历和指定地点的天气
- IP、上下行网速、CPU、内存、磁盘和温度
- System Dashboard、五点触控测试、颜色测试、桌面快捷入口和登录自启动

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

安装后，桌面会出现 **苔灯 Mosslamp** 图标。点图标可全屏进入苔灯，点界面里的 **回到桌面** 可退出。每次登录桌面后，苔灯会自动启动。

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
| `D` | 打开 System Dashboard 或返回主界面 |
| `T` | 打开五点触控测试 |
| `C` | 打开颜色测试 |
| `R` | 刷新读数，在触控测试里重新开始 |
| `←` / `→` | 在主界面翻月，在 System Dashboard 切换标签 |
| `0` | 回到本月 |
| `B` / `Esc` | 返回主界面 |
| `Q` | 回到桌面 |

触控测试中，依次点四角和中央的目标。结果按终端字符格显示落点偏移。

### System Dashboard

在主界面点 **系统** 或按 `D` 进入。默认打开 **Overview**，整合 CPU、内存、存储、温度、供电和网络的关键读数。其他四个标签对应 **CPU**、**内存**、**存储** 和 **网络**，可查各核心负载、Swap、根分区 I/O 和各网卡数据。

点标签、用 `1`–`5` 或按左右方向键切换。内容超出屏幕时，可拖动右侧滚动条，或用滚轮、上下方向键及 `PgUp` / `PgDn` 查看。用 `B` 或 `Esc` 返回苔灯主界面。这个应用的紧凑监控概览参考了 [SystemPi](https://github.com/WastelandSYS/systempi)。

### 颜色测试

在主界面点 **颜色** 或按 `C` 打开。**常用色**包含 RGB 三原色、青、品红、黄、黑白、橙和三档灰。点击色块进入纯色全屏，再点一下或按 `B` / `Esc` 返回。

**SystemPi 主题**包含 Matrix、Amber、Ocean、Raspberry Pi、Synthwave 和 Ice。点击主题可对比文字与底色，再点单个色块可全屏查看。色块使用 [SystemPi 的代表色](https://github.com/WastelandSYS/systempi/blob/main/systempi.py)转换成 RGB，预览底色由苔灯搭配。

用 `1` / `2` 切换「常用色」和「SystemPi 主题」，方向键选择，`Enter` 确定。选色后的全屏预览可用于检查偏色、亮度不均和坏点。

## 地点与时区

默认显示北京天气，时钟使用 `Asia/Shanghai`。桌面版可在 `~/.config/mosslamp/settings.env` 中配置，文件不存在时可创建。每行写一个 `变量=值`，值包含空格时用引号括起。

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

在树莓派的源码目录运行以下命令，可在当前终端体验同一个 TypeScript 界面。按 `Q` 返回终端。

```bash
bun install --frozen-lockfile
bun run start
```

## 天气数据

系统读数在树莓派本机采集。天气功能把配置的经纬度作为查询参数发送到 Open-Meteo，并将天气代码转换为中文描述。天气数据由 Open-Meteo 提供，采用 CC BY 4.0。默认接入非商业 API。 [Open-Meteo](https://open-meteo.com/) · [CC BY 4.0 许可证](https://creativecommons.org/licenses/by/4.0/) · [许可与署名](https://open-meteo.com/en/licence) · [API 文档](https://open-meteo.com/en/docs)
