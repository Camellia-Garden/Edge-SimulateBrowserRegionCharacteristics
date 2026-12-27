# 随区 · Clash Locale

适用于 Windows 上的 Microsoft Edge 和 Clash Verge Rev。扩展跟随 ChatGPT 策略组选中的节点，调整目标网页使用的语言和时区。Clash 可以继续自动测速和切换节点。

## 安装

1. 将完整仓库保存在固定目录。启动 Clash Verge Rev，开启系统代理或 TUN。
2. 双击 install.cmd。它使用 Windows 的 .NET Framework 编译本机组件，并在当前用户的 Edge NativeMessagingHosts 下注册 local.clashlocale.edge。无需管理员权限。若已在此目录安装过本机组件，可跳过。
3. 在 Edge 打开 edge://extensions，打开「开发人员模式」，点「加载解压缩的扩展」，选择本项目的 **extension** 子目录。
4. 将「随区」固定到工具栏，查看地区、语言和时区。保存已打开页面的草稿，刷新一次。若使用 InPrivate，需要在扩展详情中另行允许。

## 使用和范围

- 仅匹配 HTTPS 的 chatgpt.com、chat.openai.com、openai.com 和 www.openai.com。使用 ChatGPT 的策略作为四个域名的共同地区参考。
- 有目标标签页时约每 6 秒复查一次，Edge 休眠时可能延后。点击「立即同步」可手动检查。关闭全部目标页后停止持续轮询。刚启动 Edge 或长时间没有打开目标网站时，首次请求可能早于同步完成。
- 调整目标站点的 Accept-Language、顶层网页的 navigator.language / languages、Intl.DateTimeFormat 和常用 Date 本地时间接口。显式指定的时区、UTC 时间戳及系统设置保留原值。
- 顶层 GET 导航去掉开头的 /zh-Hans-CN/ 区域段，保留后续路径和查询参数。不会重写表单提交或强制刷新页面。网站已保存的界面语言可能优先。
- 支持 47 个地区。美国节点名包含常见城市时自动选区，否则使用面板中的默认项。初始选择为西部洛杉矶，可切换到东部纽约、中部芝加哥或山区丹佛。由浏览器的时区库处理夏令时。其他多时区国家使用预设代表城市。
- 工具栏标记显示已识别的地区代码。OFF 表示暂停，感叹号表示未同步，打开面板看原因。关掉「自动同步」可撤销当前规则和页面设置。网页已缓存的格式化对象可能需要刷新。

## 隐私和兼容性

本机组件只读 Clash Verge Rev 当前生成的规则和本地 verge-mihomo 命名管道，沿选中策略逐级查找节点。它向扩展传回地区代码、美国时区提示或错误类型。没有本地监听端口，没有公网定位、遥测或外部依赖服务。扩展不读取聊天正文、表单、Cookie 或账号凭据，不发送聊天请求。扩展只在本机保存开关和美国默认时区。

规则模式依赖运行配置中的 DOMAIN 或 DOMAIN-SUFFIX,chatgpt.com 规则，全局模式跟随 GLOBAL。代理关闭、直连、规则缺失、读取失败或地区未知时回退到浏览器默认设置。节点名称和策略组当前选择仅供估计，实际出口可能因中转、已建立的连接、分流或负载均衡而不同。

页面脚本适用于顶层文档，无法改变 Edge 自身界面、Worker、其他框架或服务器记录。Date 模拟覆盖常用本地格式、读写和 ISO 本地日期时间，非标准日期字符串等边缘情况仍由浏览器处理。扩展没有切换 ChatGPT 模型的能力，也不能保证改变服务端路由或回答质量。

## 移除和迁移

先在面板关闭同步，再到 edge://extensions 移除扩展，最后双击 uninstall.cmd 注销本地组件。如需移动目录，请先注销，再在新位置安装。脚本不会删除浏览器资料或修改 Clash。不要将本地生成的 bridge/host.json 或 Bridge.exe 提交到仓库。

## 开发与测试

地区表在 extension/regions.js。修改后运行 node tests/build-profiles.cjs，生成用于 document_start 的独立地区脚本。保留 manifest 的公钥，扩展 ID 必须与本机消息白名单相同。

本机组件可用 bridge\Bridge.exe --check 自检。集成测试需要已注册的本机组件、可识别的 Clash 节点、Edge、Node.js、OpenSSL 和 playwright-core。安装测试依赖后执行 node tests/edge.cjs。

测试使用独立临时浏览器配置，将测试域名映射到本机 HTTPS 服务。它检查真实请求头、路径重写、页面启动时语言、美国四区冬夏偏移、自动切换、断开恢复、其他网站隔离和暂停恢复。测试使用实时地区作为起点，后续在隔离环境中模拟节点变化，不操作真实账号。
