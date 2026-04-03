# AI 目录说明

## 目录目标

本目录是标准 Serverless 模板，提供模板为代码助手服务。

## 当前结构

- `bin/ai-starter.ts`：CDK 应用入口
- `lib/stack/ai-starter-stack.ts`：基础栈定义
- `lib/constructs/ai-assistant-function.ts`：博客 Lambda 构造（含 DynamoDB / S3 环境注入）
- `lib/constructs/ai-http-api.ts`：博客 HTTP API 路由构造
- `bin/lambda/ai/chat/index.js`：博客后端 API 实现
- `bin/web/index.html`：公开博客页面（静态资源）
- `bin/web/admin.html`：个人管理页面（静态资源）

## 博客接口与页面

- `GET /`：公开博客界面
- `GET /admin`：个人管理界面（登录后可管理）
- `POST /api/admin/login`：管理登录（预置账号密码）
- `GET /api/admin/posts`：管理端查看全部博客
- `POST /api/admin/posts`：管理端新建博客
- `PATCH /api/admin/posts/{id}/visibility`：管理端切换公开状态
- `POST /api/admin/upload-image`：管理端上传富文本图片
- `GET /api/public/posts`：公开端博客列表
- `GET /api/public/posts/{id}`：公开端博客详情
- `GET /api/health`：健康检查接口

## 数据存储

- DynamoDB：存储博客元数据（标题、摘要、发布时间、修改时间、可见性等）
- S3（内容桶）：存储博客详细富文本内容与图片资源
- S3（页面桶）：存储公开页与管理页静态 HTML
- API Gateway：转发 `/` 和 `/admin` 到页面桶，转发 `/api/*` 到 Lambda API

## 自定义域名

- 生产对外域名：`https://bbs.cytern.click`

## 快速使用

1. 安装依赖：`npm install`
2. 合成模板：`npm run synth`
3. 部署：`npm run deploy`
