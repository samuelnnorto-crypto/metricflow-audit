# MetricFlow · Checkout audit

[Open the live audit](https://samuelnnorto-crypto.github.io/metricflow-audit/) · [CSV sample](samples/store.csv) · [NDJSON sample](samples/store.ndjson) · [中文说明](#中文说明)

Trace the difference between raw purchase events and completed checkout sessions. Import a flat event export, inspect individual failures and download an aggregate report without sending event data to a server.

![Synthetic checkout audit with event counts and a session funnel](docs/preview.png)

## Follow the 36 excluded purchase signals

1. The fictional store has 609 events. There are 82 purchase records, yet only 46 sessions complete all four steps. Click **Inspect** to see the other 36 records and their reasons.
2. Click **Repeated order**, then search for `s-155`. Two event IDs name the same order. Both purchase rows are held for review. Open a record to read the full timeline.
3. Switch the device to **Mobile**. The starting count is 132 and 16 sessions complete the funnel. Export the HTML report and open it offline. The separate issues CSV uses source record numbers and rule descriptions.

| Device | Product view | Cart | Checkout | Purchase | Completion |
| --- | ---: | ---: | ---: | ---: | ---: |
| All | 240 | 168 | 107 | 46 | 19.2% |
| Mobile | 132 | 89 | 52 | 16 | 12.1% |
| Desktop | 84 | 64 | 45 | 25 | 29.8% |
| Tablet | 24 | 15 | 10 | 5 | 20.8% |

## Input

Use UTF-8 CSV with headers, a JSON array, or one JSON object per line. The file limit is 6 MiB and 25,000 records. Fields are flat. The tool does not connect to GA4 or read nested warehouse exports directly.

```json
{
  "event_id": "evt-4",
  "session_id": "visit-1",
  "timestamp": "2026-05-18T09:35:00Z",
  "event_name": "purchase",
  "device": "desktop",
  "value": 49,
  "currency": "USD",
  "transaction_id": "order-42"
}
```

The first five fields are required strings. Use ISO timestamps with seconds and an explicit UTC offset. Choose `mobile`, `desktop` or `tablet`. Purchases additionally require a string transaction ID, a nonnegative amount with up to three decimal places and one of USD, EUR, GBP, CNY, JPY, CAD, AUD, INR, SGD or HKD. See [the reader and rules](audit.js) for bounds and normalization.

## How the audit works

- Compare event IDs using the eight normalized fields. Keep the first identical record. Exclude all copies on a conflict. A repeated transaction ID across otherwise valid purchase events excludes every copy.
- Group by session. Quarantine sessions with multiple recognized devices. Apply the device filter only after these checks. A row can trigger several flags. The flagged-row count counts it once.
- Sort by time, then source order. Advance through `view_item → add_to_cart → begin_checkout → purchase` at strictly increasing times. A skipped, tied or repeated step cannot advance. A later valid step can still count.
- Each session contributes at most once per stage. Completion divides completed sessions by sessions with a valid view. Without a denominator the rate is undefined. IDs must already represent unique sessions. No session timeout, cross-device identity stitching or item matching is inferred.
- The HTML report and issue CSV respect the selected device and ignore table searches. They omit identifiers, file names and payloads. Source rows are numbered from one, excluding headers and blank lines.

The numbers characterize tracking quality. A gap can reflect retries, missing instrumentation or visits that started outside the measured funnel. Reconcile order records separately before drawing business conclusions.

## Run locally

Use Node 22.12+ for `npm test` and `node samples/generate.mjs`. Start `npm run serve` with Python 3 and open [localhost:8080](http://127.0.0.1:8080). There are no runtime package dependencies. The local fonts are [Plus Jakarta Sans](fonts/plus-jakarta-sans-OFL.txt) and [IBM Plex Mono](fonts/ibm-plex-mono-OFL.txt) from Fontsource, licensed under SIL OFL.

## 中文说明

[打开在线演示](https://samuelnnorto-crypto.github.io/metricflow-audit/) · [下载 CSV](samples/store.csv) · [下载 NDJSON](samples/store.ndjson)

MetricFlow 用于排查结账埋点中的重复上报、缺失字段、时间错误和步骤顺序问题。模拟商店有 609 条事件，其中 82 条记录为购买，46 个会话依次完成浏览、加购、结账和购买。点 Inspect 可追溯另外 36 条记录的排除原因。

**复现案例**　点击 Repeated order，搜索 s-155。两个不同事件 ID 对应同一个订单，系统保留这两条记录供复查，暂不计入转化。切到 Mobile 可看到 132 个起始会话，16 个完成购买，转化率为 12.1%。

**统计口径**　先在全部记录中识别冲突 ID 和重复订单，再按设备筛选。每个会话按时间排序，只有严格晚于上一步的有效事件才能推进漏斗。每一步每个会话最多计一次。分母为具有有效商品浏览事件的会话数。不同商品可以出现在同一会话中，工具不会自行推定超时时间或跨设备身份。埋点记录需与真实订单另行核对。

**输入与交付**　支持 UTF-8 CSV、JSON 数组和逐行 JSON，最多 6 MiB 或 25,000 条记录。字段见上方示例。仅在浏览器处理，导出离线 HTML 汇总和带源记录号的 CSV 问题表。导出遵循设备筛选，不包含源文件名、会话号、订单号或原始数据。

用 Node 22.12 及以上版本运行 `npm test`，用 `node samples/generate.mjs` 重新生成虚构数据。安装 Python 3 后可使用 `npm run serve` 启动本地网页。
