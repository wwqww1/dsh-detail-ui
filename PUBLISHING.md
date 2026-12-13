# 发布到 GitHub / 插件市场

DSH **没有官方上架审核**：任何人都可以把自己的 `index.json`（插件市场索引 format 1）作为一个
「索引源」发给别人，对方在 Plugins → 发现 → 管理索引源里加上就能搜到并安装。
所以「发布」= **一个可访问的仓库/包** + **一个符合 format 1 的 index.json**。

## 路线一：GitHub 仓库 + 仓库根目录的 index.json（最省事）

1. 在 GitHub 新建仓库（例如 `dsh-detail-ui`，public）。
2. 把本目录内容推送上去：
   ```bat
   git init
   git add .
   git commit -m "dsh-detail-ui 1.1.0"
   git branch -M main
   git remote add origin https://github.com/wwqww1/dsh-detail-ui.git
   git push -u origin main
   ```
   没有 git 时，也可以在网页上 “upload files”，或先发我一条带 token 的指令让我代推。
3. 生成索引（用刚才推送的 commit）：
   ```bat
   node scripts/make-index.mjs --repo https://github.com/wwqww1/dsh-detail-ui --author wwqww1
   git add index.json && git commit -m "index: 1.1.0" && git push
   ```
4. 别人这样加索引源：Plugins → 发现 → 管理索引源 →
   `git+https://github.com/wwqww1/dsh-detail-ui.git`
   （DSH 读默认分支根目录的 `index.json`，不跟随重定向，别加尾斜杠）。

## 路线二：npm 包 + 任意 http(s) 的 index.json

1. 插件目录里去掉 `private`，然后：
   ```bat
   cd plugins\dsh-detail-ui
   npm publish --access public
   ```
2. 把 `index.json` 里的 `source` 改成 `{"type":"npm"}`（npm 版本不需要 commit），
   放到 GitHub Pages / jsDelivr / 自己的静态服务器，得到一个**最终地址**（不能靠重定向）。
3. 别人添加索引源时粘贴这个 JSON 地址。

## 路线三：收录进社区目录（让别人主动发现）

这些目录都维护自己的索引，收录方式是提交条目/PR：

- `awesome-dsh-plugins`（社区 Awesome 列表）：https://github.com/jqueryscript/awesome-dsh-plugins
- `dsh-market` 社区目录：https://github.com/dsh-market/dsh-market
- `dsh.so` 插件市场索引：https://www.dsh.so/zh/market
- 参考做法：https://github.com/dsh-market/dsh-market/blob/main/site/guides/publish-a-plugin.zh.html

## 本仓库需要改的地方

- `index.json` 由 `scripts/make-index.mjs` 生成，`--repo` 换成你的仓库地址即可；
- `README.md` 里的 `wwqww1` 占位符；
- 插件目录 `plugins/dsh-detail-ui/package.json` 的 `repository` / `homepage` 字段（可选，但市场会显示）。

## 校验

DSH 自己用 `@deepseek-ai/dsh-plugin-market-index` 校验 format 1：字段缺失、版本号非法、
`source` 形状不对都会让索引被拒。生成后可以用 DSH 的 plugin_market 工具或直接加索引源试一下；
安装目标必须真实存在（git 版本要 pin 到 commit），否则安装会失败。
