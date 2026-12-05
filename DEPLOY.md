# 把这一页发给别人：三种方式

> 结论：**必须是 HTTPS 的公网地址**。`127.0.0.1` 只对他自己有效，内网 IP 也调不起摄像头（浏览器只在安全上下文里给 `getUserMedia` 权限）。

---

## 方式一：临时隧道（最快，几分钟）

需要这台电脑保持开机，链接关掉就失效。

```bash
# 1) 装 cloudflared（macOS）
brew install cloudflared        # 没有 brew 的话见 https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/

# 2) 本地起服务（监听所有网卡）
cd xmas
python3 -m http.server 8000 --bind 0.0.0.0

# 3) 另开一个终端，开隧道
cloudflared tunnel --url http://localhost:8000
```

终端会打印一行 `https://xxxx-xxxx.trycloudflare.com`，把它发给朋友即可（带 `/index.html` 也行，根路径就是首页）。

注意：
- 这条链接在你关掉 cloudflared 后立即失效；
- 隧道期间相当于把本机 8000 端口临时暴露到公网，只转发这一个静态目录，玩完就 `Ctrl+C`；
- 免费版速度一般，第一次打开要下 7.5MB 手势模型，等几秒。

## 方式二：GitHub Pages（永久、免费）

```bash
cd xmas
git init
git add .
git commit -m "xmas tree"
# 建一个空仓库后：
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git branch -M main
git push -u origin main
```

然后在 GitHub 仓库 → Settings → Pages → Source 选 `Deploy from a branch` → 分支 `main` / 根目录 → Save。
约 1 分钟后得到 `https://<用户名>.github.io/<仓库名>/`。

要点：
- 工程本来就是纯静态、无构建，直接推即可；
- `vendor/` 里是 29MB 依赖（three.js + 手势模型），单文件最大 7.5MB，GitHub 完全放得下；
- 以后换照片/改文案，`git push` 就更新，链接不变。

## 方式三：Vercel / Netlify 拖拽（不用命令行）

1. 把 `xmas/` 整个目录打成 zip；
2. 打开 https://app.netlify.com/drop （或 vercel.com/new → 选 “Deploy without Git”）；
3. 把 zip 拖进去，几十秒后得到 `https://xxxx.netlify.app`。

要点：同样免费 HTTPS；想改内容就重新拖一次。

---

## 别忘了这三件事

1. **手机第一次打开要允许摄像头**，否则会自动降级成鼠标模式（能看，不能手势）。
2. **微信里打开大概率不能用手势**：微信内置浏览器对 WebGL/摄像头支持不稳定，让对方点右上角「…」→「在浏览器打开」（Safari / Chrome）。
3. **照片不会上传**：所有照片只在浏览器内存里处理，换设备打开就没有你的照片，需要重新「放入我的照片」。

## 想验证链接是否真的对公网可用

```bash
curl -I https://<你的链接>/index.html     # 期望 200
```

再用手机**关掉 Wi-Fi 走流量**打开一次——这一步能确认它不依赖你的局域网。
