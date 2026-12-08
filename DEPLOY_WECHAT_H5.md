# Cromma Hold'em · 微信内 H5 + 好友扫码秒进房 部署指南

本方案无需下载 App、无需小程序/游戏版号审核。部署到云服务器后，朋友在 **微信聊天内点击链接或扫码** 即可秒进 6 位房号同桌开打，且已内置以下微信专项优化：

- **自动 HTTPS + WSS**：Caddy 2 自动申请与续期 Let's Encrypt 证书，无需手动折腾 Certbot。
- **微信长按识码 PNG 二维码**：邀请卡二维码输出高清 PNG `<img>`，微信内长按可直接「发送给朋友 / 保存 / 识别图中二维码」，同时支持一键「复制微信邀请文案」。
- **微信后台切换不断线不毁房**：切出微信去群里粘贴链接时，服务端保留 **60 秒断线宽限期** 与 **5 分钟空私人房保留期**；切回 H5 页面自动心跳恢复并无缝回到原座位。
- **微信防缓存 & 音频解锁**：`index.html` 自动禁止缓存防微信锁旧版；自动监听 `WeixinJSBridgeReady` 与首次触控解锁全部机械/筹码音效。
- **URL 同步房号**：进入私人房后地址栏自动带 `?room=XXXXXX`，点微信右上角「··· → 转发给朋友」即可直接分享该桌。

---

## 一、快速部署（推荐：Docker Compose + Caddy 自动 HTTPS，全程 3 分钟）

### 1. 准备条件
- 一台带公网 IP 的云服务器（1 核 1G 以上即可，阿里云/腾讯云/海外轻量云均可；如使用中国大陆服务器，域名需完成 ICP 备案）。
- 一个二级域名（如 `poker.yourdomain.com`），在 DNS 控制台添加一条 **A 记录** 指向该服务器公网 IP。
- 服务器安全组 / 防火墙放行 **TCP 80**、**TCP 443**（以及可选 UDP 443）。

### 2. 上传项目并一键启动
在云服务器上安装 Docker & Docker Compose 后，进入项目根目录：

```bash
# 1. 复制环境变量模板并修改 DOMAIN 为你的域名
cp .env.deploy.example .env
nano .env   # 设置 DOMAIN=poker.yourdomain.com

# 2. 一键构建并启动（会自动构建 shared/server/client 并自动申请 HTTPS 证书）
docker compose up -d --build

# 3. 查看运行状态与健康检查
docker compose ps
docker compose logs -f holdem caddy
```

几秒后访问 `https://poker.yourdomain.com/api/health`，返回 `{"ok":true,...}` 即上线成功！玩家数据与战绩自动持久化在宿主机 `./data/db.json`，更新代码重新 `docker compose up -d --build` 不会丢失数据。

---

## 二、备选方案：已有 Nginx / 宝塔面板

如果服务器 80/443 端口已由宿主机 Nginx 或宝塔面板占用：

1. 仅启动游戏后端容器（把端口映射到本机 `127.0.0.1:3888`）：
   ```bash
   docker build -f server/Dockerfile -t cromma-holdem .
   docker run -d --name cromma-holdem --restart unless-stopped \
     -p 127.0.0.1:3888:3888 \
     -v "$(pwd)/data:/app/data" \
     cromma-holdem
   ```
2. 参考 [deploy/nginx.conf](./deploy/nginx.conf) 配置反向代理（重点保留 `/ws` 的 `Upgrade`、`Connection` 与 `proxy_read_timeout 3600s`）。

---

## 三、微信内开房与联机测试流程

1. 房主在微信打开 `https://poker.yourdomain.com` → 点击「**创建好友房**」设置盲注与 AI 补位人数。
2. 弹窗自动展示热敏风格 **邀请卡**：
   - 方式 A：点击「**复制微信邀请文案**」，直接粘贴发到微信群（含 6 位房号与可点击链接）。
   - 方式 B：长按二维码「发送给朋友」或让身旁朋友微信扫一扫。
   - 方式 C：直接点微信右上角「··· → 转发给朋友」。
3. 好友在微信内点开链接 → **自动直达该房间** → 点空座「坐下」即可开打。

---

## 四、可选进阶：微信转发带自定义封面卡片（JSSDK）

默认裸链或二维码分享已 100% 可用；若希望点微信右上角「··· 转发给朋友」时自动显示带缩略图、房号标题和描述的精致分享卡片：
1. 准备一个已认证的微信服务号，在微信公众平台 →「设置与开发」→「公众号设置」→「功能设置」→「JS 接口安全域名」中填入你的域名（例如 `poker.yourdomain.com`），并在「基本配置」将服务器公网 IP 加入 IP 白名单。
2. 在 `.env` 中填入 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`，执行 `docker compose up -d` 即可自动生效（后端 `/api/wechat/jssdk` 已写好签名与 Token 缓存）。
