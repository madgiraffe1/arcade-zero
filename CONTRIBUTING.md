# 开发与验证

请用一个可复现的场景说明问题。画面改动附上相同窗口和操作下的前后截图，交互改动注明按键、预期和实际结果。共用组件尽量用两种不同玩法验证。

## 本地检查

从仓库根目录运行。建议使用 Node.js 24。工具包的类型检查和场景测试不需要安装游戏项目。

```sh
node --test kit/scene/Support.test.mjs
npx --yes --package=typescript@5.9.3 tsc --project tsconfig.json
node --check kit/pack/pack.mjs
node --check kit/qa/preflight.mjs
```

修改片头时运行 [试听示例](references/start.md)，检查完整播放、跳过和重播。修改角色或关卡时对照 [实机验收](references/visual-review.md)，区分运行检查和美术判断。不要提交临时截图、密钥或个人路径。新增第三方资源请注明来源和许可。

## 打包

在干净的工作区从仓库根目录运行下面的命令。解压后应直接得到包含 `SKILL.md` 的 `arcade-zero/` 目录。

```sh
git archive --format=zip --prefix=arcade-zero/ --output=arcade-zero.zip HEAD SKILL.md agents assets kit references scripts examples
```
