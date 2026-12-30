"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { validPeriod } from "@/lib/analytics/period";
import { dailyCsv } from "@/lib/analytics/csv";
import type { DashboardReport as SalesReport } from "@/lib/analytics/insights";
import { Members } from "./Members";

const Charts = dynamic(() => import("./Charts"), { ssr: false });
const colors = ["#515e3e", "#99aa7e", "#efaa64", "#a79bcc"];
const num = (n: number) => n.toLocaleString("vi-VN");
const pct = (n: number, d: number) =>
  (n / d).toLocaleString("vi-VN", {
    style: "percent",
    maximumFractionDigits: 1,
  });
const stages = {
  new: "Chờ xử lý",
  processing: "Đang đóng gói",
  shipped: "Đang giao",
  delivered: "Đã giao",
};
const icons = [
  "M2 5h20v14H2z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  "M4 7h16l1 14H3z M8 10V6a4 4 0 0 1 8 0v4",
  "M2 6h13v12H8M2 6v12h2M15 10h4l3 4v4h-2M4 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  "M12 8v5m0 3v1m0-15L1 21h22z",
];

function Stats({ r }: { r?: SalesReport }) {
  const cards = [
    ["Doanh thu", r?.paid ? num(r.revenue) + " ₫" : null],
    ["Đơn đã thanh toán", r?.attempts ? num(r.paid) : null],
    ["Sản phẩm đã giao", r?.paid ? num(r.delivered) : null],
    [
      "Tỷ lệ thanh toán lỗi",
      r?.attempts ? pct(r.attempts - r.paid, r.attempts) : null,
    ],
  ];
  return (
    <div className="kpis">
      {cards.map(([label, value], i) => (
        <article key={label}>
          <span>{label}</span>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d={icons[i]} />
          </svg>
          <strong aria-label={value ?? "Chưa có dữ liệu"}>
            {value ?? "—"}
          </strong>
        </article>
      ))}
    </div>
  );
}

function Segments({ r }: { r: SalesReport }) {
  const [group, setGroup] = useState("");
  return (
    <>
      <div className="rfm-ring">
        <Charts kind="rfm" report={r} onSegment={setGroup} />
        <div>
          <strong>{num(r.members.length)}</strong>khách
        </div>
      </div>
      {r.segments.map((g, i) => (
        <button
          key={g.name}
          className="row segment"
          disabled={!g.value}
          onClick={() => setGroup(g.name)}
        >
          <span>
            <i style={{ background: colors[i] }} />
            {g.name}
          </span>
          <b>
            {num(g.value)} · {pct(g.value, r.members.length)}
          </b>
        </button>
      ))}
      {group && <Members report={r} group={group} close={() => setGroup("")} />}
      <details>
        <summary>Cách phân nhóm RFM</summary>Trong kỳ đã chọn, khách mua gần
        nhất cách cuối kỳ hơn 45 ngày được xếp vào nhóm có nguy cơ rời đi. Trong
        số còn lại, VIP có ít nhất 3 đơn và chi từ 1,5 triệu đồng. Khách trung
        thành có ít nhất 2 đơn, khách mới có 1 đơn.
      </details>
    </>
  );
}

function Empty() {
  return (
    <div className="empty" aria-label="Chưa có dữ liệu">
      —
    </div>
  );
}

function Heatmap({ cells }: { cells: SalesReport["cells"] }) {
  const [selected, select] = useState<SalesReport["cells"][number]>();
  const sizes = [...new Set(cells.map((c) => c.size))];
  const products = new Map(cells.map((c) => [c.id, c.name]));
  const index = new Map(cells.map((c) => [c.id + "-" + c.size, c]));
  return (
    <>
      <small>
        Số lượng đổi trả đã duyệt trên số lượng đã giao. Chọn một ô để xem chi
        tiết.
      </small>
      <div className="matrix">
        <table>
          <thead>
            <tr>
              <th>Sản phẩm</th>
              {sizes.map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from(products, ([id, name]) => (
              <tr key={id}>
                <th>{name}</th>
                {sizes.map((size) => {
                  const c = index.get(id + "-" + size);
                  if (!c) return <td key={size}>—</td>;
                  const label =
                    name +
                    " · " +
                    size +
                    " · " +
                    c.returned +
                    "/" +
                    c.delivered +
                    " (" +
                    pct(c.returned, c.delivered) +
                    ")";
                  return (
                    <td key={size}>
                      <button
                        style={{
                          backgroundColor:
                            "rgba(235,130,55," +
                            (0.06 + (0.65 * c.returned) / c.delivered) +
                            ")",
                        }}
                        title={label}
                        aria-label={label}
                        aria-pressed={selected === c}
                        onClick={() => select(c)}
                      >
                        {pct(c.returned, c.delivered)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && (
        <div className="matrix">
          <strong>
            {selected.name} · Size {selected.size} · {selected.returned}/
            {selected.delivered}
          </strong>
          <ul>
            {selected.details.map((d, i) => (
              <li key={i}>
                Đơn #{d.order_id} · Biến thể #{d.variant_id} · {d.quantity} sản
                phẩm · {d.reason} · Hoàn {num(d.refund_vnd)} ₫
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
function Panels({
  r,
  campaign,
  choose,
}: {
  r?: SalesReport;
  campaign: string;
  choose: (key: string) => void;
}) {
  const [orders, setOrders] = useState(false);
  return (
    <div className="panels">
      <section className="panel">
        <div className="row">
          <h2>Xu hướng bán hàng</h2>
          <select
            aria-label="Chỉ số bán hàng"
            value={Number(orders)}
            disabled={!r?.paid}
            onChange={(e) => setOrders(e.target.value === "1")}
          >
            <option value="0">Doanh thu</option>
            <option value="1">Số đơn</option>
          </select>
        </div>
        {r?.paid ? (
          <Charts kind="sales" report={r} orders={orders} />
        ) : (
          <Empty />
        )}
      </section>
      <section className="panel">
        <h2>Tiến độ giao hàng</h2>
        {r?.paid ? (
          <>
            {(Object.keys(stages) as (keyof typeof stages)[]).map((key) => (
              <div className="step" key={key}>
                <div className="row">
                  <span>{stages[key]}</span>
                  <b>
                    {num(r.stages[key])} · {pct(r.stages[key], r.paid)}
                  </b>
                </div>
                <div className="track">
                  <div
                    style={{ width: (100 * r.stages[key]) / r.paid + "%" }}
                  />
                </div>
              </div>
            ))}
            <Link href="/admin/orders" className="underline">
              Xem đơn hàng →
            </Link>
          </>
        ) : (
          <Empty />
        )}
      </section>
      <section className="panel">
        <h2>Thanh toán thất bại</h2>
        {r?.attempts ? <Charts kind="security" report={r} /> : <Empty />}
      </section>
      <section className="panel">
        <h2>Phân khúc khách hàng</h2>
        {r?.members.length ? <Segments r={r} /> : <Empty />}
      </section>

      <section className="panel">
        <h2>Phễu chuyển đổi</h2>
        {r?.funnel ? (
          <>
            <small>Tỷ lệ tính trên số phiên xem sản phẩm trong kỳ.</small>
            {r.funnel.counts.map((n, i) => {
              const total = r.funnel!.counts[0];
              const rate = total ? pct(n, total) : "—";
              return (
                <div
                  key={i}
                  className="step"
                  title={num(n) + " phiên · " + rate}
                >
                  <div className="row">
                    <span>
                      {
                        [
                          "Xem sản phẩm",
                          "Thử đồ",
                          "Thêm giỏ sau thử đồ",
                          "Thanh toán sau thử đồ",
                        ][i]
                      }
                    </span>
                    <b>
                      {num(n)} · {rate}
                    </b>
                  </div>
                  <div className="track">
                    <div
                      style={{ width: (total ? (100 * n) / total : 0) + "%" }}
                    />
                  </div>
                </div>
              );
            })}
            <b>Mua trực tiếp không thử đồ · {num(r.funnel.direct)} phiên</b>
          </>
        ) : (
          <Empty />
        )}
      </section>
      <section className="panel">
        <h2>Đổi trả theo kích cỡ</h2>
        {r?.cells.length ? <Heatmap cells={r.cells} /> : <Empty />}
      </section>
      <section className="panel">
        <h2>Hiệu quả chiến dịch</h2>
        {r?.channels.length ? (
          <>
            <small>
              So sánh tất cả chiến dịch theo ngày bắt đầu phiên và ngày thanh
              toán. Chọn một dòng để lọc báo cáo.
            </small>
            <div className="matrix">
              <table>
                <thead>
                  <tr>
                    <th>Nguồn · Chiến dịch</th>
                    <th>Phiên</th>
                    <th>Đơn đã trả tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {r.channels.map((c) => (
                    <tr key={c.key}>
                      <th>
                        <button
                          aria-pressed={campaign === c.key}
                          onClick={() =>
                            choose(campaign === c.key ? "" : c.key)
                          }
                        >
                          {c.label}
                        </button>
                      </th>
                      <td>{r.visitsAvailable ? num(c.visits) : "—"}</td>
                      <td>{num(c.paid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <Empty />
        )}
      </section>
      <section className="panel">
        <h2>Đăng nhập thất bại</h2>
        <small>Toàn hệ thống, chỉ lọc theo ngày.</small>
        {r?.logins ? <Charts kind="logins" report={r} /> : <Empty />}
      </section>
    </div>
  );
}

type Result = { query: string; data?: SalesReport; error?: string };
export default function Dashboard({
  today,
  collections,
  preview = false,
  unavailable = false,
}: {
  today: string;
  collections: string[];
  preview?: boolean;
  unavailable?: boolean;
}) {
  const initial = {
    from: new Date(Date.parse(today) - (preview ? 122 : 29) * 86400000)
      .toISOString()
      .slice(0, 10),
    to: today,
  };
  const [range, setRange] = useState(initial);
  const [collection, setCollection] = useState("");
  const [campaign, setCampaign] = useState("");
  const [result, setResult] = useState<Result>();
  const limits = { from: "2000-01-01", to: today };
  const query = validPeriod(range, limits)
    ? new URLSearchParams({ ...range, collection, campaign }).toString()
    : "";
  useEffect(() => {
    if (unavailable || !query) return;
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/admin/analytics?" + query, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) setResult({ query, data });
      } catch {
        if (!controller.signal.aborted)
          setResult({
            query,
            error:
              "Không thể tải báo cáo. Vui lòng kiểm tra kết nối hoặc phiên đăng nhập.",
          });
      }
    }
    load();
    return () => controller.abort();
  }, [query, unavailable]);
  const current = result?.query === query ? result : undefined;
  const r = current?.data;
  const notice = unavailable
    ? "Chưa kết nối cơ sở dữ liệu cửa hàng."
    : !query
      ? "Chọn khoảng ngày hợp lệ, tối đa 366 ngày."
      : (current?.error ??
        (!current
          ? "Đang tải báo cáo…"
          : !r?.attempts
            ? "Chưa có giao dịch trong khoảng thời gian này."
            : ""));
  return (
    <main className="ff" lang="vi">
      <header>
        <div className="wrap row">
          <div className="brand">
            Fashion Fit <span>QUẢN TRỊ</span>
          </div>
          {!unavailable && (
            <nav>
              <Link href="/admin/products">Sản phẩm</Link>
              <Link href="/admin/orders">Đơn hàng</Link>
              <Link href="/">Cửa hàng</Link>
            </nav>
          )}
          <span
            className={
              unavailable || current?.error ? "badge" : "badge neutral"
            }
          >
            {unavailable
              ? "Chưa kết nối"
              : current?.error
                ? "Lỗi tải dữ liệu"
                : preview
                  ? "Thử nghiệm · Có dữ liệu mô phỏng"
                  : "Dữ liệu cửa hàng"}
          </span>
        </div>
      </header>
      <div className="wrap content">
        <div className="row heading">
          <h1>Tổng quan kinh doanh</h1>
          {r?.attempts ? (
            <a
              className="export"
              download={
                (preview ? "fashion-fit-thu-nghiem-" : "fashion-fit-") +
                range.from +
                "_" +
                range.to +
                ".csv"
              }
              href={
                "data:text/csv;charset=utf-8," +
                encodeURIComponent(
                  dailyCsv(
                    r,
                    collection,
                    r.channels.find((c) => c.key === campaign)?.label,
                  ),
                )
              }
            >
              ↓ Xuất CSV theo ngày
            </a>
          ) : null}
        </div>
        <div className="toolbar">
          {(["from", "to"] as const).map((key) => (
            <label key={key}>
              {key === "from" ? "Từ ngày" : "Đến ngày"}
              <input
                type="date"
                value={range[key]}
                disabled={unavailable}
                min={limits.from}
                max={today}
                onChange={(e) => {
                  setCampaign("");
                  setRange({ ...range, [key]: e.target.value });
                }}
              />
            </label>
          ))}
          <label>
            Bộ sưu tập
            <select
              value={collection}
              disabled={unavailable}
              onChange={(e) => {
                setCampaign("");
                setCollection(e.target.value);
              }}
            >
              <option value="">Mọi bộ sưu tập</option>
              {collections.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Chiến dịch
            <select
              value={campaign}
              disabled={!r?.channels.length && !campaign}
              onChange={(e) => setCampaign(e.target.value)}
            >
              <option value="">Tất cả chiến dịch</option>
              {(r ?? result?.data)?.channels.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={unavailable}
            onClick={() => {
              setCampaign("");
              setRange(initial);
              setCollection("");
            }}
          >
            ↺ Đặt lại
          </button>
        </div>
        {notice && (
          <div className="notice row" role="status">
            {notice}
            {(unavailable || current?.error) && (
              <button onClick={() => location.reload()}>Thử lại</button>
            )}
          </div>
        )}
        <Stats r={r} />
        {r && (
          <p className="notice">
            Doanh thu và chi tiêu RFM{" "}
            {r.refunds
              ? "đã trừ tiền hoàn được duyệt theo kỳ thanh toán."
              : "chưa trừ hoàn tiền vì chưa có nguồn đổi trả."}
          </p>
        )}
        <Panels key={query} r={r} campaign={campaign} choose={setCampaign} />
      </div>
    </main>
  );
}
