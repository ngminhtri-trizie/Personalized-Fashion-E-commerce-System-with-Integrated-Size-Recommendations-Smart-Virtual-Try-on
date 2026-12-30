"use client";
import { useEffect, useState } from "react";
import { bounds, validPeriod } from "@/lib/analytics/period";
import { dailyCsv } from "@/lib/analytics/csv";
import { Members } from "./Members";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { SalesReport } from "@/lib/analytics/postgres";
import type { Report } from "@/lib/analytics/report";
import { campaigns, collections, months, sizes } from "@/lib/analytics/mock";
const Charts = dynamic(() => import("./Charts"), { ssr: false });
const num = (n: number) => n.toLocaleString("vi-VN");
const pct = (n: number, total: number) =>
  total
    ? ((100 * n) / total).toLocaleString("vi-VN", {
        maximumFractionDigits: 1,
      }) + "%"
    : "—";
const date = (m: string) => m.split("-").reverse().join("/");
const labels = ["Xem sản phẩm", "Thử đồ ảo", "Thêm giỏ", "Thanh toán"];
const colors = ["#515e3e", "#99aa7e", "#efaa64", "#a79bcc"];

function Heatmap({ items }: { items: Report["items"] }) {
  const [selected, select] = useState<{
    name: string;
    cell: Report["items"][number]["cells"][number];
  }>();
  const [search, setSearch] = useState("");
  const [size, setSize] = useState("");
  const [onlyReturns, setOnlyReturns] = useState(false);
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("đ", "d");
  const matched = items.filter((item) =>
    normalize(item.name).includes(normalize(search.trim())),
  );
  const totals = sizes.map((label, index) => ({
    label,
    returned: matched.reduce(
      (sum, item) => sum + item.cells[index].returns.length,
      0,
    ),
    delivered: matched.reduce(
      (sum, item) => sum + item.cells[index].delivered,
      0,
    ),
  }));
  const visible = matched
    .map((item) => ({
      ...item,
      cells: item.cells.filter((c) => !size || c.size === size),
    }))
    .filter((item) =>
      item.cells.some((c) => (onlyReturns ? c.returns.length : c.delivered)),
    );
  return (
    <section className="panel">
      <h2>Đổi trả theo kích cỡ</h2>
      <p>Chọn kích cỡ để lọc sản phẩm. Chọn ô tỷ lệ để xem đơn và lý do.</p>
      {items.length > 0 && (
        <>
          <div className="heat-controls">
            <input
              type="search"
              aria-label="Tìm sản phẩm đổi trả"
              placeholder="Tìm sản phẩm"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                select(undefined);
              }}
            />
            <label>
              <input
                type="checkbox"
                checked={onlyReturns}
                onChange={(e) => {
                  setOnlyReturns(e.target.checked);
                  select(undefined);
                }}
              />{" "}
              Chỉ hiện mẫu có đổi trả
            </label>
          </div>
          <div className="size-summary">
            {totals.map((t) => (
              <button
                key={t.label}
                aria-pressed={size === t.label}
                disabled={!t.delivered && size !== t.label}
                onClick={() => {
                  setSize(size === t.label ? "" : t.label);
                  select(undefined);
                }}
              >
                <span>{t.label}</span>
                <b>{pct(t.returned, t.delivered)}</b>
                <small>
                  {t.returned} / {t.delivered} đã giao
                </small>
              </button>
            ))}
          </div>
          {size && (
            <button
              className="clear-size"
              onClick={() => {
                setSize("");
                select(undefined);
              }}
            >
              Bỏ lọc size {size} ×
            </button>
          )}
        </>
      )}
      {selected && (
        <div className="detail">
          <button onClick={() => select(undefined)}>Đóng ×</button>
          <b>
            {selected.name} · {selected.cell.size}
          </b>{" "}
          — {selected.cell.returns.length}/{selected.cell.delivered} sản phẩm đã
          giao được đổi trả
          {selected.cell.delivered < 5 && (
            <p>
              Ô này có dưới 5 sản phẩm đã giao. Cần thêm dữ liệu trước khi kết
              luận về kích cỡ.
            </p>
          )}
          {selected.cell.returns.map((r) => (
            <div key={r.order}>
              {r.order} · {r.reason}
            </div>
          ))}
        </div>
      )}
      {visible.length ? (
        <div className="matrix">
          <table>
            <thead>
              <tr>
                <th>Sản phẩm</th>
                {sizes
                  .filter((s) => !size || size === s)
                  .map((s) => (
                    <th key={s}>{s}</th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(({ name, cells }) => (
                <tr key={name}>
                  <td>{name}</td>
                  {cells.map((cell) => {
                    const n = cell.returns.length,
                      d = cell.delivered;
                    return (
                      <td key={cell.size}>
                        <button
                          aria-label={
                            name +
                            " · " +
                            cell.size +
                            " · " +
                            n +
                            " trên " +
                            d +
                            " đã giao"
                          }
                          disabled={!d}
                          title={
                            name +
                            " · " +
                            cell.size +
                            " · " +
                            n +
                            " đổi trả / " +
                            d +
                            " đã giao"
                          }
                          style={{
                            background: !d
                              ? "#f5f6f6"
                              : !n
                                ? "#def2e9"
                                : n / d < 0.2
                                  ? "#ffe4ba"
                                  : "#ffb596",
                          }}
                          onClick={() => select({ name, cell })}
                        >
                          {pct(n, d)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>
          {items.length
            ? "Không có sản phẩm khớp bộ lọc."
            : "Chưa có sản phẩm đã giao."}
        </p>
      )}
      <p className="matrix-key">
        <span>— Chưa giao</span>
        <span>
          <i style={{ background: "#def2e9" }} />
          0%
        </span>
        <span>
          <i style={{ background: "#ffe4ba" }} />
          Dưới 20%
        </span>
        <span>
          <i style={{ background: "#ffb596" }} />
          Từ 20%
        </span>
      </p>
    </section>
  );
}

function Panels({
  r,
  campaign,
  choose,
}: {
  r: Report | SalesReport;
  campaign: string;
  choose: (v: string) => void;
}) {
  const [orders, setOrders] = useState(false);
  const [group, setGroup] = useState("");
  const customers = r.segments.reduce((s, g) => s + g.value, 0);
  const cards =
    "source" in r
      ? [
          ["Doanh thu", num(r.revenue) + " ₫", "Theo ngày thanh toán"],
          [
            "Đơn đã thanh toán",
            num(r.paid),
            num(r.attempts) + " giao dịch có kết quả",
          ],
          [
            "Sản phẩm đã giao",
            num(r.delivered),
            num(r.stages.delivered) + " đơn đã giao",
          ],
          [
            "Thanh toán lỗi",
            pct(r.attempts - r.paid, r.attempts),
            num(r.attempts - r.paid) + " giao dịch thất bại",
          ],
        ]
      : [
          ["Doanh thu thuần", num(r.revenue) + " ₫", "Đã trừ tiền hoàn"],
          [
            "Đơn đã thanh toán",
            num(r.paid),
            num(r.attempts) + " lần thanh toán",
          ],
          [
            "Tỷ lệ chuyển đổi",
            pct(r.paid, r.visits),
            num(r.visits) + " phiên truy cập",
          ],
          [
            "Tỷ lệ đổi trả",
            pct(r.returned, r.delivered),
            r.returned + " / " + r.delivered + " sản phẩm đã giao",
          ],
        ];
  return (
    <>
      <div className="kpis">
        {cards.map(([label, value, note], i) => (
          <article key={label}>
            <span>{label}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={
                  [
                    "M2 5h20v14H2z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
                    "M4 7h16l1 14H3z M8 10V6a4 4 0 0 1 8 0v4",
                    "M2 18l7-7 4 4 9-10m-7 0h7v7",
                    "M8 4L2 10l6 6M2 10h13a6 6 0 0 1 0 12h-4",
                  ][i]
                }
              />
            </svg>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <div className="panels">
        <section className="panel">
          <div className="row">
            <h2>Xu hướng bán hàng</h2>
            <select
              aria-label="Chỉ số bán hàng"
              value={Number(orders)}
              onChange={(e) => setOrders(e.target.value === "1")}
            >
              <option value="0">Doanh thu</option>
              <option value="1">Số đơn</option>
            </select>
          </div>
          <p>
            {orders
              ? "Đơn đã thanh toán theo ngày"
              : "source" in r
                ? "Doanh thu theo ngày · VND"
                : "Doanh thu thuần theo ngày · VND"}
          </p>
          <Charts kind="sales" report={r} orders={orders} />
        </section>
        {"source" in r ? (
          <section className="panel">
            <h2>Tiến độ giao hàng</h2>
            <p>Trạng thái hiện tại của đơn đã thanh toán trong kỳ</p>
            {Object.entries(r.stages).map(([stage, n], i) => (
              <div key={stage} className="step">
                <div className="row">
                  <span>
                    {["Chờ xử lý", "Đang đóng gói", "Đang giao", "Đã giao"][i]}
                  </span>
                  <b>
                    {n} · {pct(n, r.paid)}
                  </b>
                </div>
                <div className="track">
                  <div
                    style={{ width: (100 * n) / Math.max(1, r.paid) + "%" }}
                  />
                </div>
              </div>
            ))}
            <Link className="underline" href="/admin/orders">
              Xem đơn hàng →
            </Link>
          </section>
        ) : (
          <>
            <section className="panel">
              <h2>Phễu chuyển đổi</h2>
              <p>Tỷ lệ tính trên số phiên đã xem sản phẩm</p>
              {r.funnel.map((n, i) => (
                <div key={i} className="step">
                  <div className="row">
                    <span>{labels[i]}</span>
                    <span>
                      <b>{num(n)}</b>　{pct(n, r.funnel[0])}
                    </span>
                  </div>
                  <div className="track">
                    <div
                      style={{
                        width: !r.funnel[0]
                          ? "0"
                          : (100 * n) / r.funnel[0] + "%",
                        background: [
                          "#515e3e",
                          "#76875e",
                          "#a4b58b",
                          "#eea35d",
                        ][i],
                      }}
                    />
                  </div>
                </div>
              ))}
              <div className="row foot">
                <span>Mua không thử đồ</span>
                <b>{r.direct} phiên</b>
              </div>
              <p>
                Trong {num(r.funnel[1])} phiên thử đồ, {num(r.funnel[3])} phiên
                hoàn tất mua hàng ({pct(r.funnel[3], r.funnel[1])}).
              </p>
            </section>
            <Heatmap items={r.items} />
          </>
        )}
        <section className="panel">
          <h2>Phân khúc khách hàng</h2>
          <p>
            {"source" in r
              ? "Tài khoản có đơn đã thanh toán · Mã khách chỉ dùng trong báo cáo này"
              : "Chọn một nhóm để xem RFM từng khách"}
          </p>
          <div className="rfm-ring">
            <Charts kind="rfm" report={r} onSegment={setGroup} />
            <div>
              <strong>{customers}</strong>khách
            </div>
          </div>
          {r.segments.map((g, i) => (
            <button
              className="row segment"
              key={g.name}
              disabled={!g.value}
              onClick={() => setGroup(g.name)}
            >
              <span>
                <i style={{ background: colors[i] }} />
                {g.name}
              </span>
              <b>
                {g.value}　{pct(g.value, customers)}
              </b>
            </button>
          ))}
          {group && (
            <Members report={r} group={group} close={() => setGroup("")} />
          )}{" "}
          <details>
            <summary>Cách phân nhóm RFM</summary>Ưu tiên nhóm có lần mua cuối
            cách hơn 45 ngày. Trong số còn lại, VIP mua ít nhất 3 đơn và chi
            ròng từ 1,5 triệu đồng. Khách trung thành mua từ 2 đơn, khách mới
            mua 1 đơn.
          </details>
        </section>
        {!("source" in r) && (
          <section className="panel" id="channels">
            <h2>Hiệu quả chiến dịch</h2>
            <p>
              So sánh mọi nguồn trong kỳ · Chọn nguồn để lọc các biểu đồ khác
            </p>
            {r.channels.map((ch) => (
              <button
                key={ch.name}
                className="channel"
                aria-pressed={campaign === ch.name}
                onClick={() => choose(campaign === ch.name ? "" : ch.name)}
              >
                <span className="row">
                  <b>{ch.name}</b>
                  <span>
                    {ch.paid} đơn / {ch.visits} phiên ·{" "}
                    {pct(ch.paid, ch.visits)}
                  </span>
                </span>
                <span className="track">
                  <span
                    style={{
                      width:
                        (100 * ch.paid) /
                          Math.max(1, ...r.channels.map((c) => c.paid)) +
                        "%",
                    }}
                  />
                </span>
              </button>
            ))}
          </section>
        )}
        <section className="panel">
          <h2>Giám sát vận hành</h2>
          <p>
            Thanh toán lỗi {pct(r.attempts - r.paid, r.attempts)}
            {"source" in r
              ? " · Không tính giao dịch đang chờ"
              : " · Đăng nhập lỗi toàn hệ thống theo kỳ"}
          </p>
          <Charts kind="security" report={r} />
        </section>
      </div>
    </>
  );
}

export default function Dashboard({
  live,
  databaseDemo = false,
}: {
  databaseDemo?: boolean;
  live?: { today: string; collections: string[] };
}) {
  const limits = live ? { from: "2000-01-01", to: live.today } : bounds;
  const initial = live
    ? {
        from: new Date(Date.parse(live.today) - 29 * 86400000)
          .toISOString()
          .slice(0, 10),
        to: live.today,
      }
    : bounds;
  const [month, setMonth] = useState("");
  const [collection, setCollection] = useState("");
  const [campaign, setCampaign] = useState("");
  const [result, setResult] = useState<{
    query: string;
    data?: Report | SalesReport;
  }>();
  const [range, setRange] = useState(initial);
  const custom = !!live || month === "custom";
  const query =
    custom && !validPeriod(range, limits)
      ? ""
      : new URLSearchParams({
          ...(custom ? range : { month }),
          collection,
          campaign,
        }).toString();
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    fetch("/api/admin/analytics?" + query, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw Error();
        return res.json();
      })
      .then((data) => setResult({ query, data }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ query });
      });
    return () => controller.abort();
  }, [query]);
  return (
    <main className="ff" lang="vi">
      <header>
        <div className="wrap row">
          <div className="brand">
            Fashion Fit <span>QUẢN TRỊ</span>
          </div>
          {live && (
            <nav>
              <Link href="/admin/products">Sản phẩm</Link>
              <Link href="/admin/orders">Đơn hàng</Link>
              <Link href="/">Cửa hàng</Link>
            </nav>
          )}
          <span className="badge">
            {live
              ? "Dữ liệu cửa hàng"
              : databaseDemo
                ? "Mô phỏng · PostgreSQL"
                : "Dữ liệu mô phỏng"}
          </span>
        </div>
      </header>
      <div className="wrap content">
        <div className="row heading">
          <h1>Tổng quan kinh doanh</h1>
          <div className="filters">
            {!live && (
              <select
                aria-label="Thời gian"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              >
                <option value="">09 – 12/2025</option>
                <option value="custom">Khoảng ngày…</option>
                {months.map((m) => (
                  <option value={m} key={m}>
                    Tháng {date(m)}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Bộ sưu tập"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
            >
              <option value="">Mọi bộ sưu tập</option>
              {(live?.collections ?? collections).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            {!live && (
              <select
                aria-label="Chiến dịch"
                value={campaign}
                onChange={(e) => setCampaign(e.target.value)}
              >
                <option value="">Mọi chiến dịch</option>
                {campaigns.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
            <button
              onClick={() => {
                setRange(initial);
                setMonth("");
                setCollection("");
                setCampaign("");
              }}
            >
              ↺ Đặt lại
            </button>
          </div>
        </div>
        <div className="row tools">
          {custom ? (
            <div className="dates">
              {(["from", "to"] as const).map((key) => (
                <label key={key}>
                  {key === "from" ? "Từ ngày" : "Đến ngày"}{" "}
                  <input
                    type="date"
                    min={limits.from}
                    max={limits.to}
                    value={range[key]}
                    onChange={(e) =>
                      setRange({ ...range, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
          ) : (
            <span>
              {month ? "Tháng " + date(month) : "01/09/2025 – 31/12/2025"}
            </span>
          )}
          {result?.query === query && result.data && (
            <a
              download={
                "fashion-fit-" +
                result.data.timeline[0].day +
                "_" +
                result.data.timeline[result.data.timeline.length - 1].day +
                ".csv"
              }
              href={
                "data:text/csv;charset=utf-8," +
                encodeURIComponent(dailyCsv(result.data, collection, campaign))
              }
            >
              ↓ Xuất CSV theo ngày
            </a>
          )}
        </div>
        {live && (
          <p>
            Giờ Việt Nam · Chưa có dữ liệu hoàn tiền, đổi trả, hành vi truy cập
            và nhật ký đăng nhập.
          </p>
        )}
        {!query ? (
          <p role="alert">
            {live
              ? "Chọn tối đa 366 ngày, đến hôm nay."
              : "Chọn khoảng ngày hợp lệ từ 01/09 đến 31/12/2025."}{" "}
            Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.
          </p>
        ) : result?.query !== query ? (
          <div role="status">Đang tải báo cáo…</div>
        ) : result.data ? (
          <Panels
            key={query}
            r={result.data}
            campaign={campaign}
            choose={setCampaign}
          />
        ) : (
          <div role="alert">
            Không tải được báo cáo.{" "}
            <button onClick={() => location.reload()}>Thử lại</button>
          </div>
        )}
      </div>
    </main>
  );
}
