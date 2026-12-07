# X 日英翻译

Chrome / Edge 扩展：在 [X](https://x.com)（原 Twitter）上自动把日语和英语推文译成中文，并显示在原文下方。

当前版本：1.0.7

## 功能

- 自动识别日语和英语推文，跳过中文内容
- 译文显示在原文下方，可在扩展弹窗中开关自动翻译
- 兼容 X 旧版网页（`data-testid="tweetText"`）以及 2026 年 11 月之后的新版页面结构
- 默认使用 Microsoft Edge 翻译接口，失败时回退到 Google 翻译

## 安装

1. 下载或克隆本仓库
2. 在 Chrome 打开 `chrome://extensions`，或在 Edge 打开 `edge://extensions`
3. 打开右上角「开发者模式」
4. 点击「加载已解压的扩展程序」，选择本仓库根目录（包含 `manifest.json` 的文件夹）
5. 打开 [x.com](https://x.com)，确认扩展已启用；如没有译文，打开扩展「详情」，将网站访问设为允许 `x.com`

修改代码后，在扩展页点击「重新加载」，并刷新或重开 X 标签页。

## 权限

- `storage`：保存开关状态
- `x.com` / `twitter.com`：在时间线中读取推文并插入译文
- `edge.microsoft.com` / `translate.googleapis.com`：调用翻译接口

## 目录

```
manifest.json
src/            内容脚本、后台翻译服务、弹窗
icons/          扩展图标
demo/           预览页
test/           语言检测测试
```
