# 金色圣诞 · Merry Christmas

首页的三道水晶星环向内汇聚，镜头从低处追随金色枝层生长，随后拉远，露出树顶、三只礼盒和地面的金蓝星海。树冠以香槟金、琥珀金和暖白为主，枝尖有少量玫瑰粉、冰蓝与紫晶星芒。开场约 7.5 秒，可以跳过或重播。树成形后直接点击枝头礼盒，即可查看确认提示。输入有效姓名并点亮圣诞树时启动背景音乐，也可使用右上角按钮播放或暂停。

使用鼠标拖动和滚轮，或在触屏上用单指拖动和双指捏合来观察。右上角的音量设置可以分别调节音乐和音效。使用键盘时，按 Tab 可聚焦礼盒按钮。设备无法启动 WebGL2 时，页面会直接显示三个礼盒按钮。

## 本地预览

安装 Node.js 22.12+ 和 pnpm 10。在此目录执行以下命令。

```powershell
pnpm install --frozen-lockfile
pnpm dev --host 127.0.0.1
```

开发预览为 [本机 5173](http://127.0.0.1:5173/)。生产预览使用以下命令。

```powershell
pnpm build
pnpm preview --host 127.0.0.1
```

生产产物在 `dist/`。默认仓库子路径的预览为 [本机 4173](http://127.0.0.1:4173/ChristmasWonderland/)。原来的 `?scene=particle` 仍会进入金色场景，`?scene=snow` 可查看实体雪松版。两种预览服务均只绑定本机地址，分享给别人时使用 HTTPS 托管后的地址。浏览器通过 HTTP 或 HTTPS 加载构建后的资源。

进入场景时，三份礼物随机各装进一个盒子。Vite 开发模式和本机回环预览可反复试开。「回到圣诞树」后可另选，刷新后重新分配。正式托管地址会保存第一份已确认的礼盒和礼物，刷新或重新访问时恢复同一份结果。

礼盒确认与揭晓界面采用「雪白冰蓝」。点中枝头的礼盒后，会看到「神秘礼物」和「三个礼物，只能选一个哦。」

## 更换照片、祝福和音乐

| 礼物 | 照片路径（相对 `public/`） |
| --- | --- |
| 脆升升零食礼包 | `images/gifts/crisp-snack-pack.jpg` |
| 圣诞曲奇礼盒 | `images/gifts/christmas-cookies.jpg` |
| 随机甜品 | `images/gifts/surprise-dessert.webp`（示意图） |

在 `src/features/gifts/giftConfig.ts` 的 `prizes` 中可以更换图片路径 `image`、图片说明 `imageAlt`、名称 `title` 和祝福 `blessing`。

当前背景音乐是 Justin Bieber 的《Mistletoe》，音效由代码合成。更换音乐时，将文件放在 `public/audio/`，然后更新 `src/audio/audioConfig.ts` 中的 `musicFile`。礼物照片在揭晓时加载。

选择记录以页面来源和浏览器配置为范围。清除站点数据或更换设备后可重新选择。公开静态托管的照片可以被直接访问，保存选择用于正常开盒流程。发布前确认照片可公开访问。

## GitHub Pages 部署

解压部署包，把 `package.json`、`src/`、`public/` 和 `.github/` 等文件与目录上传到 GitHub 仓库的根目录，并提交到默认分支。保留 `.github/workflows/deploy-pages.yml` 的目录结构。

1. 在仓库 **Settings → Pages → Build and deployment** 选择 **GitHub Actions**。
2. 打开 **Actions → Deploy Christmas Wonderland to GitHub Pages → Run workflow**，选择默认分支运行。工作流会读取 Pages 的站点路径，再安装依赖、构建并发布。
3. 运行成功后，从 **Settings → Pages** 或工作流页面打开网址。分别体验金色版和冰蓝版，并确认开场音乐、礼盒图片和刷新恢复正常。

部署步骤参考 [Vite 的 GitHub Pages 指南](https://vite.dev/guide/static-deploy.html#github-pages)。

## 来源

基于 [Acrelate/ChristmasWonderland](https://github.com/Acrelate/ChristmasWonderland) 提交 `1417510af48c1dbeebe11a1081704ad1085700f1`。保留 © 2026 Acrelate 的 [MIT 许可证](LICENSE)。原仓库注明其架构和视觉方向参考了 [Vitrine](https://github.com/felixpy/vitrine)，© Felix Yang，MIT。
