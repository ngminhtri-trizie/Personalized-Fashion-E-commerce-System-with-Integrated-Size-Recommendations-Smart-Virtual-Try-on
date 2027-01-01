"use client";

import { useState } from "react";

const sizes = ["XS", "S", "M", "L", "XL", "XXL"];

const columns = [
  { key: "shoulder", label: "Vai (cm)" },
  { key: "chest", label: "Ngực áo (cm)" },
  { key: "length", label: "Dài áo (cm)" },
  { key: "heightMin", label: "Cao từ (cm)" },
  { key: "heightMax", label: "Cao đến (cm)" },
  { key: "weightMin", label: "Nặng từ (kg)" },
  { key: "weightMax", label: "Nặng đến (kg)" },
] as const;

type Field = (typeof columns)[number]["key"];

type SizeRow = {
  size: string;
} & Record<Field, string>;

type StockRow = {
  color: string;
  quantities: string[];
};

function createSizeChart(gender: string): SizeRow[] {
  const data =
    gender === "Nam"
      ? [
          [40, 46, 65, 154, 159, 42, 47],
          [42, 48, 67, 160, 164, 48, 53],
          [44, 50, 69, 165, 169, 53, 60],
          [46, 52, 71, 170, 175, 61, 68],
          [48, 54, 73, 175, "", 69, 75],
          [50, 56, 75, "", "", 75, ""],
        ]
      : [
          [34, 40, 58, 142, 147, 32, 36],
          [36, 42, 60, 148, 153, 37, 42],
          [38, 44, 62, 154, 159, 43, 48],
          [40, 46, 64, 160, 165, 49, 54],
          [42, 48, 66, 165, "", 55, 60],
          [44, 50, 68, "", "", 60, ""],
        ];

  return data.map((row, index) => ({
    size: sizes[index],
    shoulder: String(row[0]),
    chest: String(row[1]),
    length: String(row[2]),
    heightMin: String(row[3]),
    heightMax: String(row[4]),
    weightMin: String(row[5]),
    weightMax: String(row[6]),
  }));
}

const cellInput =
  "w-full min-w-20 rounded border border-gray-300 bg-white p-2 text-center";

export function SizeVariantEditor() {
  const [gender, setGender] = useState("Nam");

  const [chart, setChart] = useState<SizeRow[]>(
    () => createSizeChart("Nam"),
  );

  const [stocks, setStocks] = useState<StockRow[]>([
    {
      color: "",
      quantities: ["", "", "", "", "", ""],
    },
  ]);

  const usedSizes = new Set(
    sizes.filter((_, index) =>
      stocks.some((stock) => stock.quantities[index] !== ""),
    ),
  );

  // Tự tính khoảng vòng ngực cơ thể tham khảo.
  // Giả định độ dư vòng ngực áo từ 6 đến 10 cm.
  const variants = stocks.flatMap((stock) =>
    chart.flatMap((row, index) => {
      const qty = stock.quantities[index];

      if (qty === "") return [];

      const chest = Number(row.chest);

      const validChest =
        row.chest !== "" &&
        Number.isFinite(chest) &&
        chest > 5;

      const bodyMin = validChest
        ? (chest * 2 - 10).toFixed(1)
        : "";

      const bodyMax = validChest
        ? (chest * 2 - 6).toFixed(1)
        : "";

      return [
        [
          stock.color.trim(),
          row.size,
          qty,
          bodyMin,
          bodyMax,
        ].join("|"),
      ];
    }),
  );

  const totalStock = stocks.reduce(
    (total, stock) =>
      total +
      stock.quantities.reduce(
        (sum, qty) => sum + Number(qty || 0),
        0,
      ),
    0,
  );

  function updateChart(
    index: number,
    field: Field,
    value: string,
  ) {
    setChart((old) =>
      old.map((row, i) =>
        i === index
          ? { ...row, [field]: value }
          : row,
      ),
    );
  }

  function addColor() {
    setStocks((old) => [
      ...old,
      {
        color: "",
        quantities: sizes.map(() => ""),
      },
    ]);
  }

  function updateColor(index: number, value: string) {
    setStocks((old) =>
      old.map((row, i) =>
        i === index
          ? { ...row, color: value }
          : row,
      ),
    );
  }

  function updateStock(
    rowIndex: number,
    sizeIndex: number,
    value: string,
  ) {
    setStocks((old) =>
      old.map((row, i) =>
        i === rowIndex
          ? {
              ...row,
              quantities: row.quantities.map((qty, j) =>
                j === sizeIndex ? value : qty,
              ),
            }
          : row,
      ),
    );
  }

  function removeColor(index: number) {
    setStocks((old) =>
      old.filter((_, i) => i !== index),
    );
  }

  return (
    <section className="space-y-5 rounded-xl border p-4">

      <h2 className="text-xl font-semibold">
        Bảng thông số size
      </h2>

      <label className="block font-medium">
        Giới tính sản phẩm

        <select
          className="mt-2 w-full rounded-lg border p-3"
          value={gender}
          onChange={(event) => {
            const value = event.target.value;
            setGender(value);
            setChart(createSizeChart(value));
          }}
        >
          <option value="Nam">Nam</option>
          <option value="Nữ">Nữ</option>
        </select>
      </label>

      <p className="text-sm text-gray-600">
        Điều chỉnh thông số theo kích thước thực tế
        của từng sản phẩm.
      </p>

      {/* Bảng thông số size */}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">

          <thead className="bg-[#414a34] text-white">
            <tr>
              <th className="border p-3">Size</th>

              {columns.map((column) => (
                <th
                  key={column.key}
                  className="min-w-24 border p-3"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {chart.map((row, index) => (
              <tr key={row.size}>

                <td className="border bg-gray-100 p-3 text-center font-bold">
                  {row.size}
                </td>

                {columns.map((column) => (
                  <td
                    key={column.key}
                    className="border p-1"
                  >
                    <input
                      type="number"
                      aria-label={`${column.label} size ${row.size}`}
                      step="0.1"
                      min={column.key === "chest" ? 6 : 1}
                      max="300"
                      className={cellInput}
                      value={row[column.key]}
                      required={
                        usedSizes.has(row.size) &&
                        ["shoulder", "chest", "length"]
                          .includes(column.key)
                      }
                      onChange={(event) =>
                        updateChart(
                          index,
                          column.key,
                          event.target.value,
                        )
                      }
                    />
                  </td>
                ))}

              </tr>
            ))}
          </tbody>

        </table>
      </div>

      {/* Bảng tồn kho */}

      <h2 className="pt-3 text-xl font-semibold">
        Tồn kho theo màu và size
      </h2>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">

          <thead className="bg-[#414a34] text-white">
            <tr>
              <th className="border p-3">Màu sắc</th>

              {sizes.map((size) => (
                <th key={size} className="border p-3">
                  {size}
                </th>
              ))}

              <th className="border p-3">
                Thao tác
              </th>
            </tr>
          </thead>

          <tbody>
            {stocks.map((stock, rowIndex) => (
              <tr key={rowIndex}>

                <td className="border p-1">
                  <input
                    className="min-w-28 rounded border p-2"
                    placeholder="Tên màu"
                    value={stock.color}
                    required
                    maxLength={40}
                    onChange={(event) =>
                      updateColor(
                        rowIndex,
                        event.target.value,
                      )
                    }
                  />
                </td>

                {stock.quantities.map((qty, sizeIndex) => (
                  <td key={sizeIndex} className="border p-1">
                    <input
                      className="w-full min-w-16 rounded border p-2 text-center"
                      aria-label={`${stock.color} size ${sizes[sizeIndex]}`}
                      type="number"
                      min="0"
                      max="999999"
                      step="1"
                      value={qty}
                      onChange={(event) =>
                        updateStock(
                          rowIndex,
                          sizeIndex,
                          event.target.value,
                        )
                      }
                    />
                  </td>
                ))}

                <td className="border p-2 text-center">
                  <button
                    type="button"
                    disabled={stocks.length === 1}
                    className="rounded px-3 py-2 text-red-600 hover:bg-red-50 disabled:opacity-30"
                    onClick={() => removeColor(rowIndex)}
                  >
                    Xóa
                  </button>
                </td>

              </tr>
            ))}
          </tbody>

        </table>
      </div>

      <button
        type="button"
        onClick={addColor}
        className="rounded-lg bg-[#414a34] px-4 py-2 text-white hover:bg-[#303826]"
      >
        + Thêm màu sắc
      </button>

      <p className="text-sm text-gray-600">
        Ô trống: không bán biến thể này.
        Nhập 0: biến thể đã hết hàng.
      </p>

      <div className="rounded-lg bg-gray-100 p-4">
        <p className="text-lg font-semibold">
          Tổng tồn kho: {totalStock} sản phẩm
        </p>
      </div>

      {/* Dữ liệu gửi đến backend */}

      <input
        type="hidden"
        name="variants"
        value={variants.join("\n")}
      />

      <input
        type="hidden"
        name="fitGender"
        value={gender}
      />

      <input
        type="hidden"
        name="sizeDetails"
        value={JSON.stringify(
          chart.filter((row) =>
            usedSizes.has(row.size),
          ),
        )}
      />

    </section>
  );
}