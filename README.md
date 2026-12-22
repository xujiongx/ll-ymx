# 自然位台账

亚马逊美国站关键词自然排名检索 MVP。按 ASIN 在搜索前 3 页中查找自然位（排除 Sponsored），页面上可开启任务、查看结果并导出 Excel。

## 启动

```bash
bun install
bunx playwright install chrome
bun run dev
```

浏览器打开 [http://localhost:3780](http://localhost:3780)。

默认会弹出本机 Chrome 窗口执行检索，便于对齐前台结果。若要无界面运行：

```bash
HEADLESS=1 bun run dev
```

## 使用

1. 填写产品 ASIN、关键词（每行一个），邮编默认 `10010`。
2. 点击「开始检索」。
3. 右侧表格会逐条出现 `第X页第Y位` 或 `无`。
4. 点击「导出 Excel」，表头为：产品ASIN、关键词、自然位表现。

同一时间只跑一个任务。遇到亚马逊验证页时，任务会停止并提示稍后重试。
