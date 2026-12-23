# 六类产品选型与询价

## 本地查看

在项目根目录运行 `npm run preview:catalog`，打开[英文产品矩阵](http://127.0.0.1:3271/en/products) 或[中文产品矩阵](http://127.0.0.1:3271/zh/products)。沿用玻璃绝缘子原有的本地预览命令和端口。该命令禁用数据库并开启 `GLASS_PREVIEW=1`。模拟提交只在浏览器内校验。关窗后保留当前询价状态，点击「完成」后可以新建。

运行 `npm run preview:review` 可在 [3273 端口](http://127.0.0.1:3273/zh/products) 启动链接检查用的预览。总览、分类和型号搜索只使用手册目录。原后台产品记录及图片保留，核准具体规格前不关联到详情。

## 手册与选型

| 类别 | 记录 | 资料 | 核对示例 |
| --- | ---: | --- | --- |
| 悬式绝缘子 | 265 | 英文 Disc 160 列、Suspension 105 列 | 搜索 XWP4-420，对比两条记录的爬距 545 和 635 mm |
| 支柱绝缘子 | 290 | 英文 Post v5 | C4-95 II 对应目录号 34431 和 34431W |
| 玻璃绝缘子 | 92 | [英文 Glass v1](glass-insulators.md) | U240BP/170 两条记录的连接标记不同 |
| 穿墙套管 | 92 | 复合干式 30 条，另有英文套管手册的油纸 11 条和瓷套管附录 51 条 | FCRG-L-40.5/630 可选一体化或贯穿式 |
| 变压器套管 | 89 | Transformer & Wall Bushings，含性能和使用条件 | BRDLW-550/1600-4 有三个产品代号 |
| 环氧树脂绝缘子 | 309 | Epoxy Resin Insulators，含配件及断路器复合绝缘件 | DXJ9-40.5 的 24 kV 和 40.5 kV 条目索引为 13.04 和 15.04 |

合计 1,137 条，按原表行、列或图册条目计数。同名型号和跨册资料保留各自来源。14 条悬式记录列有一对型号，另有 13 列分别列出 4 个货号，对应圆锥头、圆柱头和是否带锌套。精确搜索会通过 `?model=` 带入货号，直接从系列进入须手动选择。服务端按规格 ID 校验后附上结构和原始尺寸。12 条环氧配件按原品名、图纸、PDF 页序和页内序号识别。扫描图没有整理成参数表的尺寸请看原图。整机避雷器不在网站六类产品中，保留避雷器绝缘外壳。独立开关、锁具等设备未并入选型。

中英文网页和询价统一使用七本英文 PDF 的实际页序，封面为第 1 页。中英文网站均不提供三本中文底稿下载。只有显式本地预览会模拟七本都已发布。正式环境下，下载弹窗、分类页和详情页共用后台发布清单。未发布、空清单或删除的记录不自动补回。后台可选择英文手册版本，不用重复上传。原五册通过历史上传记录里的对象文件名识别，三条旧底稿路径只映射到对应英文版。新英文套管、环氧两本需有对应的已发布记录才展示。其他独立上传的资料须在后台核对为英文版，换文件时重新核对。下架控制页面入口，已知的公开静态英文 PDF 地址仍可直接访问。系列照片、图纸仅作系列参考。详情优先取同条记录中的图，或按原表明确给出的图号关联。

新英文手册按原册翻译、重排，首页和目录均可点击。原册页码保存在源数据中，英文页码按规格 ID 写到 `src/lib/catalog-manual-pages.json`。环氧 REF. 用原册页序和页内位置组成。原册第 68 页的 DXQ 显示器系列不收录在网站和英文手册中，其余产品的原始索引保持不变。原图内嵌标注和实物铭牌保留，常用图纸符号附英文释义。33.03、42.03、42.04 三个条目的型号与图内标识不一致，PDF 和网站均注明。避雷器整机和独立配套设备仅作手册参考，不增加询价条目。

## 重建和核验

`src/lib/catalog.ts` 在服务端从静态资料生成目录摘要与单条详情。展示层位于 `src/app/products/catalog/`。复核手册换版时请保留稳定的规格 ID，修改页序、表序或图序前先对照已生成的链接。

在仓库根目录运行以下命令。英文导入的目录需包含完整手册文件夹和网站上传版 PDF。中文导入、排版与校验使用 Python 3.10 以上及 pypdfium2、Pillow、numpy、reportlab、pypdf。固定页码和图表坐标对应本次原件。排版默认使用 macOS 的 Arial 系列，可用 `SUCI_FONTS` 指向含 Arial、Arial Bold、Arial Black、Arial Unicode 四个 TTF 文件的字体目录。

```sh
node scripts/import-glass-catalog.mjs "<英文资料目录>/SUCI_Glass_重新制作_v1/full"
python3 scripts/import-suspension.py "<英文资料目录>"
python3 scripts/import-post-wall.py "<英文资料目录>"
python3 scripts/import-cn-catalog.py "<苏州南瓷样册目录>"
python3 scripts/import-porcelain.py "<苏州南瓷样册目录>"
python3 scripts/manuals/build.py
python3 scripts/manuals/check.py
npm run test:catalog
```

环氧扫描页的中英文名称和图片定位见 `scripts/catalog-cn/epoxy.json`。瓷穿墙套管扫描表录入值在 `scripts/import-porcelain.py`。总目录封面单独保存在 `public/catalog/covers`，悬式与环氧来自厂方照片，支柱和变压器来自各自手册第 2 页。穿墙和玻璃复用原册系列图片。

悬式瓷绝缘子的系列卡按伞形与负荷选用厂方原图。双伞 120 kN 复用 `disc.jpg`，双伞和三伞 160 kN 分别使用 `disc-double-160.jpg` 和 `disc-triple-160.jpg`。原文件名依次为「120kN 瓷.jpg」「160kN 瓷.jpg」「160kN 三伞型 瓷.jpg」。详情页保留原工程图为首图，仅当选中记录的额定负荷一致时附上对应伞形的参考照片。照片不用于确认型号、交直流类别、货号或参数。换册时需复核 `src/lib/catalog.ts` 的系列 ID 和额定负荷列。

套管与环氧的技术说明及附表译文在 `scripts/manuals/*-guide.json`，原册插图及版式素材保存在同目录的 `references` 和 `brand` 中。换版时同时核对这些文件。加 `--proof` 可将排版草稿放在 `.codex-temp/pdf`。正式生成时同步更新两个 PDF 与页码表，随后用 `check.py` 从 PDF 读回核对链接、型号、套管参数列、环氧图册索引和额定电流。

## 询价校验

服务端只接受稳定规格 ID 和采购信息。共享原表列的型号还须通过该列的型号列表校验。类别、型号、系列、原始参数、页码和待确认说明均从手册数据取回。非预览模式沿用网站的 `createInquiry`。本地测试用内存函数代替实际处理，覆盖重复型号、无效 ID、混入其他型号、参数缺失和询价长度上限。


## 回归检查

本地检查命令均在项目根目录执行，运行前移除数据库变量并设置预览标志。

```sh
unset DATABASE_URL DIRECT_URL
export GLASS_PREVIEW=1 NEXT_TELEMETRY_DISABLED=1
npm run test:catalog
npm run test:taxonomy
npm run test:operations
npm run test:inquiries
npm run lint
npm run build
# 另一个终端已启动 npm run preview:review 时
npm run test:catalog-links
```

`test:inquiries` 用内存 PostgreSQL 验证两种询价入口、并发重试、通知失败和手册上下架。目录表单为同一次请求生成 UUID，数据库复用原有主键去重，只有首次新增记录才发通知。原联系入口仍可不带请求号。客户端在当前详情页内保留草稿，刷新或离开页面后新建的请求会有独立编号。

邮件以官网部署 `dpl_7La2WYyGDvHyFFRAvgsSXQqCziq3` 的源文件为准。配置模块和它的七项原版测试只统一了换行。发送器沿用原版的邮件正文、上海时间、认证、超时和连接复用逻辑。EmailJS 只传 name、email、title、time、message、to_email 六个字段。没有 EmailJS 配置时使用 SMTP，优先 OAuth2，其次密码。EmailJS 或 OAuth2 设置不全时会报错，避免切换通道造成误发。OAuth2 只识别 SMTP_OAUTH_CLIENT_ID、SMTP_OAUTH_CLIENT_SECRET、SMTP_OAUTH_REFRESH_TOKEN 和 SMTP_OAUTH_TOKEN_URL。

本地预览、开发环境或缺少数据库配置时，发送器也会拦截请求。正式路径仍把通知失败写到原后台，外部服务的错误只保留状态码或错误码，不保存原始响应。`test:operations` 验证原版配置，`test:inquiries` 通过模拟传输验证原联系表单、按型号询价和管理员重发。实际收信和第三方模板渲染不在本地测试范围内。

站点地图只列已发布语言，每个分类保留所有规格 ID。同名多规格不合并。型号视图每页最多 30 条。链接检查仅访问本机预览，独立读取源表，核对站点地图和无需 JavaScript 的页面链接。
