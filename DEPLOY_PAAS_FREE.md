# 方案 1：零服务器免运维 · 5 分钟一键托管上线（电脑关机 24 小时微信拉好友玩）

本项目根目录已内置云平台自动识别的 `Dockerfile`、`render.yaml` 与 `fly.toml`，无需购买服务器、无需手配 HTTPS 证书。部署完拿到 `https://xxx` 永久网址，**电脑彻底关机也能随时在手机微信里开房联机**。

---

## 第一步：把代码推到你的 GitHub 仓库（只需做一次）

1. 登录 https://github.com 新建一个私有或公开仓库（例如 `cromma-holdem`），**不要勾选** README / .gitignore。
2. 在本机 PowerShell 中进入项目目录 `d:\Antigravity\德州` 执行（将 `<你的用户名>` 换成你的 GitHub 用户名）：

```powershell
cd "d:\Antigravity\德州"
git init
git add .
git commit -m "feat: Cromma Hold'em V3 WeChat H5 ready"
git branch -M main
git remote add origin https://github.com/<你的用户名>/cromma-holdem.git
git push -u origin main
```

---

## 第二步：选一个云托管平台一键部署（推荐 A 或 B）

### 推荐 A：Zeabur（国内微信打开最快，支持香港/日本/新加坡节点）
1. 用 GitHub 登录 https://zeabur.com → 点击 **Create Project**（区域选 **Hong Kong** 或 **Tokyo / Singapore**）。
2. 点击 **Add Service** → **Git** → 选择你的 `cromma-holdem` 仓库。
3. Zeabur 会自动识别根目录的 `Dockerfile` 并开始构建（约 1–2 分钟）。
4. 构建完成后，点开该服务 → **Networking** → **Generate Domain**，免费生成一个 `https://xxx.zeabur.app` 永久 HTTPS 域名（自动支持 WSS 联机！）。
5. *(可选，保持战绩永久不丢失)*：在服务 → **Storage / Volumes** 挂载一个数据卷到 `/app/data`。

### 推荐 B：Render（自带免费额度，零成本直接试玩）
1. 用 GitHub 登录 https://render.com → 点击 **New +** → **Blueprint**（自动读取根目录 `render.yaml`，默认选新加坡节点与免费计划）。
2. 授权并选择 `cromma-holdem` 仓库 → 点击 **Apply**，等待约 2 分钟构建完成。
3. 拿到 `https://cromma-holdem.onrender.com` 即可直接在手机微信打开。
   - *提示*：Render 免费版闲置 15 分钟会休眠，首次打开需等约 20–30 秒唤醒；只要有人在房间里玩就不会休眠。如需永不休眠 + 永久保存金币排行榜，升到 Starter 或改用 Zeabur 即可。

---

## 第三步：在手机微信拉好友开打（媲美小程序的体验）

1. 在手机微信聊天框发送你的 `https://...` 链接（例如发给「文件传输助手」），点开即全屏进入游戏。
2. 点微信右上角 `···` → **收藏** 或 **浮窗**，以后随时像小程序一样一键打开。
3. 点击「**创建好友私人房**」→ 直接点「**复制微信邀请文案**」发到好友微信群，或**长按热敏邀请卡上的二维码转发给好友** → 好友微信内点开/扫码直接进房入座，**完全无需下载 App，也无需开电脑**！
