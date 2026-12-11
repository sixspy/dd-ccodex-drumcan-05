# 鼓罐录包

所属领域：系统与存储  
子方向：畸形字节流对抗编解码 · 车队 CAN FD 录包

把车队总线上的灵活数据率帧收进正式录包册。长度码必须和载荷字节数一致，速率切换位不能中途改口，错误被动与脱离总线的帧进废帧匣，扩展标识要先在电控登记册里。同一序号的重传只加次数，不覆盖原先的载荷和时刻。册页与册脊同一事务落库。负载板按占用时间上色，越过门槛显示越阈。

骨架：一帧要么整笔写入正式册并留下册脊，要么整笔落入废帧匣。后续若要改写入方式，只能在整笔册脊同事务与影子册页升正之间择一，不能混用。

## 一键起

```bash
docker compose up -d --build
```

浏览器打开 http://127.0.0.1:15315 ，工号 `can01`，口令 `can01`。

库文件由环境变量 `DRUMCAN_DB` 指定，默认 `data/drumcan.sqlite`。容器里挂在 `/data/drumcan.sqlite`。

## 本机调试

```bash
pip install -r requirements.txt
set PYTHONPATH=backend
set DRUMCAN_DB=data/drumcan.sqlite
uvicorn drumcan.main:app --host 0.0.0.0 --port 15311
pytest
python scripts/count_loc.py
```

## 页面

登录、CAN 帧投喂、帧解码预览、正式录包册、废帧匣、总线负载板。

## 技术栈

FastAPI、Vue 3、SQLite。单服务容器，端口 15311。

## drumcan-05 · 填充位破坏禁入正式录包（口径甲，已定稿不改口）

台架样本 `DC-STF-05` 的动态波形在连续五个相同电平后缺失反相填充位。
本仓对该问题只保留**口径甲**一种结局：

1. 任何进入链路的原始波形先过 `backend/drumcan/canfd/stuff_gate.py` 硬闸门：
   五连同电平后必须紧跟反相填充位，并与结构化字段拼出的未填充位流逐位核对；
   违规即带精确到电平/位置的 `stuff_break` 诊断，判定为废帧，**当场判废，
   不把错位比特流硬拆成信号**。帧投喂 `/api/feed` 与波形回放 `/api/waveform/replay`
   共用 `judge` 与同一闸门，两条支路不可能一个判废、一个放行。
2. 正式台账 `log_folio` + `folio_stub` 在坏波形冲击下**零增**；写入器
   `commit_folio` 还有最后一道“带拒收原因一律不落册”的硬闸。
3. 拒收原因可追溯：接口 `reasons[].detail`、废帧匣 `scrap_bin`、
   拒收审计表 `reject_audit`（样本号、支路 feed/waveform_replay、原因码、
   精确诊断、原始比特与指纹），查询口 `GET /api/monitor/rejections`。
   本口径**不设人工复核晋升流**，破损波形没有任何放行到正式册的路径。
4. 三面真值同时达标：波形采样面（帧投喂页内“台架波形采样面”与解码预览页
   闸门卡）、正式录包册（页数零增）、健康监控条（`GET /api/monitor/health`
   与页面常驻红条/负载页健康卡，出现 `stuff_break` 即 `alarm/非齐套`）。
5. 并发与内存：写事务进程内串行锁 + SQLite `busy_timeout` + 锁重试；
   高频坏波走查（3000 洪水 + 双支路并发）服务零崩溃，VmHWM 远低于
   256MiB 标定红线。

台架样本在 `fixtures/bench_samples.json`（`DC-STF-05` 缺失填充位、
`DC-STF-05-RUN6` 同电平覆盖变体、`DC-OK-01` 合规对照），页面可一键载入。

现场验收（先起服务，另开终端）：

```bash
python scripts/verify_drumcan_05.py --base http://127.0.0.1:15311
# 自定义洪水规模与内存红线：
DRUMCAN_FLOOD=3000 DRUMCAN_MEM_RED_MB=256 DRUMCAN_SERVER_PID=<uvicorn pid> \
  python scripts/verify_drumcan_05.py
pytest tests/test_drumcan_05_stuff_gate.py -q
```

收工页面（登录 can01/can01）：帧投喂（含波形采样面）、解码预览、
正式录包册、废帧匣、总线负载（含健康监控卡），顶部另有常驻健康监控条。
