

一、下载后怎么运行

# 1. 安装 Node.js（如果还没装）
#    去 https://nodejs.org 下载 LTS 版，一路下一步即可

# 2. 下载代码
git clone https://github.com/Zhang-Shenghong/personal-accounting.git
cd personal-accounting

# 3. 启动
node server.js
然后浏览器打开 http://localhost:3456 就能用了。

别人只需要装一个 Node.js，其他什么都不用。

二、技术栈
层	技术	难度
后端	Node.js 内置 http 模块	⭐⭐
文件存储	Node.js fs 模块读写 JSON	⭐
前端 UI	原生 HTML + CSS	⭐⭐
前端逻辑	原生 JavaScript (ES6+)	⭐⭐⭐
解析引擎	正则表达式 (RegExp)	⭐⭐⭐⭐
分类引擎	关键词打分算法	⭐⭐
数据交互	REST API (fetch)	⭐⭐
版本控制	Git + GitHub	⭐
三、开发难点（按难度排序）
难点 1：自然语言解析 —— 正则表达式 ⭐⭐⭐⭐
这是整个项目最核心、最难的模块。用户输入 下午3点买咖啡30元，程序要拆出时间、金额、描述。

核心策略：有序匹配 + 贪婪移除。先匹配特征最明显的（金额），再从剩余部分匹配次明显的（时间），最后剩下的就是描述。


// parser.js 的核心思路
// Step 1: 先找金额（有明确标志：元、块、$等）
"下午3点买咖啡30元"  →  金额=30,  剩余="下午3点买咖啡"

// Step 2: 再找时间（中文日期、西式时间等）
"下午3点买咖啡"      →  时间=15:00, 剩余="买咖啡"

// Step 3: 剩下就是描述
"买咖啡"            →  描述="买咖啡"
关键技术点：

优先级排序：金额有多套正则，按 specificity 从高到低排列。30元（显式单位）优先于 30（尾部裸数字），避免把 "买了3个苹果15元" 里的 3 误识别为金额
全角半角归一化：０-９ → 0-9，￥ → ¥
贪婪移除：每匹配到一个部分，立即从字符串中删掉，避免被下一轮重复匹配
时间补全：只写 下午 没写具体几点 → 默认 15:00；只写 3点 没写日期 → 默认今天
难点 2：关键词分类打分 ⭐⭐

描述 "买咖啡"
  → 扫描 餐饮: 买✓(+1) 咖啡✓(+1) = 2分
  → 扫描 购物: 买✓(+1) = 1分
  → 餐饮 2 > 购物 1 → 分类: 餐饮
负向关键词是关键设计：购物 含关键词 买，但 买菜 应该归 餐饮。所以给 购物 设置 negative: ['买菜', '买药']，匹配到负向词时直接跳过这个分类。

难点 3：前后端分离架构 ⭐⭐⭐

浏览器 (前端)                    Node.js (后端)
  │                                  │
  │── fetch('/api/records') ──────→  │ 读取 JSON 文件
  │←── JSON 数据 ──────────────────  │
  │                                  │
  │── fetch POST '/api/records' ──→  │ 写入 JSON 文件
  │←── 201 Created ────────────────  │
前端负责 UI、解析、分类
后端只负责文件读写，暴露 RESTful API
两者通过 HTTP 通信，完全解耦
四、你可以学习的知识点
JavaScript 基础
async/await：所有数据操作都是异步的
fetch API：前端调后端接口
DOM 操作：document.getElementById、事件监听、动态渲染 HTML
debounce（防抖）：输入框 300ms 延迟解析，避免频繁调用
crypto.randomUUID()：生成唯一 ID
Node.js
http.createServer：创建一个 Web 服务器（不用 Express，纯原生）
fs.readFileSync / writeFileSync：读写 JSON 文件
path.join：跨平台路径拼接
URL 解析：路由分发（区分 API 请求和静态文件请求）
数据结构
JSON 作为数据存储格式
数组的 map、filter、sort、reduce 用于统计计算
设计模式
单一职责：parser.js 只管解析，classifier.js 只管分类，storage.js 只管存数据
数据层抽象：storage.js 统一封装了数据操作，如果以后换数据库（比如 SQLite），只改这一个文件
五、如果你要自己重写一遍，建议顺序
先写 parser.js，写一堆测试用例，确保各种输入都能正确解析
再写 classifier.js，配好关键词
写一个最简单的 HTML 页面，能输入、解析、显示结果
加数据存储（JSON 文件）
加表格、统计图、筛选搜索
最后做深色模式、设置面板等锦上添花的东西
每做完一步验证一步，不要一口气全写完再调试。
