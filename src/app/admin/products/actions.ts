"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import sharp from "sharp";

export async function addProduct(
  _previous: string,
  form: FormData,
): Promise<string> {

  // 1. Kiểm tra quyền quản trị

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session?.user.role !== "admin") {
    return "Bạn chưa có quyền quản trị.";
  }

  // 2. Lấy thông tin sản phẩm

  const text = (key: string) =>
    String(form.get(key) ?? "").trim();

  const name = text("name");
  const slug = text("slug");
  const description = text("description");
  const collection = text("collection");
  const price = Number(text("price"));
  const variantText = text("variants");
  const fitGender = text("fitGender");

  // 3. Kiểm tra thông tin sản phẩm

  if (!name || name.length > 120) {
    return "Tên sản phẩm không hợp lệ.";
  }

  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 70
  ) {
    return "Slug sản phẩm không hợp lệ.";
  }

  if (!collection || collection.length > 100) {
    return "Bộ sưu tập không hợp lệ.";
  }

  if (description.length > 1000) {
    return "Mô tả sản phẩm quá dài.";
  }

  if (
    !Number.isInteger(price) ||
    price < 1 ||
    price > 2147483647
  ) {
    return "Giá sản phẩm không hợp lệ.";
  }

  if (!["Nam", "Nữ"].includes(fitGender)) {
    return "Giới tính sản phẩm không hợp lệ.";
  }

  if (!variantText || variantText.length > 4000) {
    return "Vui lòng nhập ít nhất một biến thể.";
  }

  // 4. Xử lý màu sắc, size và tồn kho

  const allowedSizes = new Set([
    "XS", "S", "M", "L", "XL", "XXL",
  ]);

  const rows = variantText
    .split(/\r?\n/)
    .filter((row) => row.trim());

  if (rows.length > 30) {
    return "Tối đa 30 biến thể cho mỗi sản phẩm.";
  }

  const variants: {
    color: string;
    size: string;
    stock: number;
  }[] = [];

  const ranges = new Map<string, [number, number]>();

  const keys = new Set<string>();

  for (const line of rows) {
    const parts = line
      .split("|")
      .map((part) => part.trim());

    const [color, rawSize, stock, min, max] = parts;

    const size = rawSize?.toUpperCase();

    if (
      parts.length !== 5 ||
      !color ||
      color.length > 40 ||
      !size ||
      !allowedSizes.has(size) ||
      !/^\d{1,6}$/.test(stock) ||
      !/^\d{1,3}(?:\.\d)?$/.test(min) ||
      !/^\d{1,3}(?:\.\d)?$/.test(max) ||
      Number(min) <= 0 ||
      Number(max) <= Number(min) ||
      Number(max) > 300
    ) {
      return "Kiểm tra màu sắc, size, tồn kho và khoảng vòng ngực cơ thể.";
    }

    const key = JSON.stringify([
      color.toLowerCase(),
      size,
    ]);

    if (keys.has(key)) {
      return "Có biến thể màu và size bị trùng.";
    }

    keys.add(key);

    const existingRange = ranges.get(size);

    if (
      existingRange &&
      (
        existingRange[0] !== Number(min) ||
        existingRange[1] !== Number(max)
      )
    ) {
      return "Cùng một size phải có cùng khoảng số đo.";
    }

    ranges.set(size, [
      Number(min),
      Number(max),
    ]);

    variants.push({
      color,
      size,
      stock: Number(stock),
    });
  }

  // 5. Kiểm tra bảng thông số mở rộng

  const rawSizeDetails = form.get("sizeDetails");

  if (
    typeof rawSizeDetails !== "string" ||
    rawSizeDetails.length > 10000
  ) {
    return "Bảng thông số size không hợp lệ.";
  }

  const fields = [
    "shoulder",
    "chest",
    "length",
    "heightMin",
    "heightMax",
    "weightMin",
    "weightMax",
  ] as const;

  const sizeDetails = new Map<
    string,
    (number | null)[]
  >();

  try {
    const sizeRows: unknown = JSON.parse(rawSizeDetails);

    if (
      !Array.isArray(sizeRows) ||
      sizeRows.length > 6
    ) {
      return "Bảng thông số size không hợp lệ.";
    }

    for (const value of sizeRows) {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value)
      ) {
        return "Dữ liệu thông số không hợp lệ.";
      }

      const row = value as Record<string, unknown>;
      const size = row.size;

      if (
        typeof size !== "string" ||
        !ranges.has(size) ||
        sizeDetails.has(size)
      ) {
        return "Size không hợp lệ hoặc bị trùng.";
      }

      const values = fields.map((field) => {
        const raw = row[field];

        if (raw === "") {
          return null;
        }

        if (
        typeof raw !== "string" ||
          !/^\d{1,3}(?:\.\d)?$/.test(raw)
        ) {
          throw new Error("Invalid measurement");
        }

        const numberValue = Number(raw);

        if (
          !Number.isFinite(numberValue) ||
          numberValue <= 0 ||
          numberValue > 300
        ) {
          throw new Error("Invalid measurement");
        }

        return numberValue;
      });

      const [
        shoulder,
        chest,
        length,
        heightMin,
        heightMax,
        weightMin,
        weightMax,
      ] = values;

      if (
        shoulder === null ||
        chest === null ||
        length === null
      ) {
        return "Cần nhập đủ vai, ngực áo và dài áo.";
      }

      if (
        heightMax !== null &&
        (
          heightMin === null ||
          heightMax < heightMin
        )
      ) {
        return "Khoảng chiều cao không hợp lệ.";
      }

      if (
        weightMax !== null &&
        (
          weightMin === null ||
          weightMax < weightMin
        )
      ) {
        return "Khoảng cân nặng không hợp lệ.";
      }

      sizeDetails.set(size, values);
    }

    if (sizeDetails.size !== ranges.size) {
      return "Thiếu thông số của một hoặc nhiều size.";
    }

  } catch {
    return "Kiểm tra lại bảng thông số size.";
  }

  // 6. Xử lý hình ảnh sản phẩm

  const uploadedImage = form.get("image");

  let productImage: Buffer | null = null;

  if (
    uploadedImage instanceof File &&
    uploadedImage.size > 0
  ) {
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(uploadedImage.type)) {
      return "Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.";
    }

    if (uploadedImage.size > 2 * 1024 * 1024) {
      return "Hình ảnh không được vượt quá 2 MB.";
    }

    try {
      const buffer = Buffer.from(
        await uploadedImage.arrayBuffer(),
      );

      const isJpeg =
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff;

      const isPng = buffer.subarray(0, 8).equals(
        Buffer.from([
          137, 80, 78, 71, 13, 10, 26, 10,
        ]),
      );

      const isWebp =
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP";

      if (!isJpeg && !isPng && !isWebp) {
        return "Nội dung tệp hình ảnh không hợp lệ.";
      }

      productImage = await sharp(buffer, {
        limitInputPixels: 20000000,
      })
        .rotate()
        .resize({
          width: 1200,
          height: 1600,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({
          quality: 85,
        })
        .toBuffer();

    } catch {
      return "Không thể xử lý hình ảnh. Hãy chọn ảnh khác.";
    }
  }

  // 7. Kết nối PostgreSQL

  const connection = await db.connect().catch((error) => {
    console.error("Lỗi kết nối PostgreSQL", error);
    return null;
  });

  if (!connection) {
    return "Không kết nối được cơ sở dữ liệu.";
  }

  try {

    await connection.query("BEGIN");

    // 8. Tạo sản phẩm

    const { rows: [product] } =
      await connection.query<{ id: number }>(
        `INSERT INTO public.products
          (
            name,
            slug,
            description,
            collection,
            price_vnd
          )
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          name,
          slug,
          description,
          collection,
          price,
        ],
      );

    // 9. Tạo biến thể màu, size và tồn kho

    for (const [index, item] of variants.entries()) {
      await connection.query(
        `INSERT INTO public.product_variants
          (
            product_id,
            sku,
            color,
            size,
            stock_on_hand
          )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          product.id,
          `ADMIN-${product.id}-${index + 1}`,
          item.color,
          item.size,
          item.stock,
        ],
      );
    }

    // 10. Tạo bảng size cơ bản

    for (const [size, [min, max]] of ranges) {
      await connection.query(
        `INSERT INTO public.size_charts
          (
            product_id,
            size,
            chest_min_cm,
            chest_max_cm
          )
         VALUES ($1, $2, $3, $4)`,
        [
          product.id,
          size,
          min,
          max,
        ],
      );
    }

    // 11. Lưu thông số size mở rộng

    for (const [size, values] of sizeDetails) {
      await connection.query(
        `UPDATE public.size_charts
         SET
           fit_gender = $3,
           shoulder_cm = $4,
           chest_width_cm = $5,
           body_length_cm = $6,
           height_min_cm = $7,
           height_max_cm = $8,
           weight_min_kg = $9,
           weight_max_kg = $10
         WHERE product_id = $1
           AND size = $2`,
        [
          product.id,
          size,
          fitGender,
          ...values,
        ],
      );
    }

    // 12. Lưu hình ảnh

    if (productImage) {
      await connection.query(
        `INSERT INTO public.product_images
          (
            product_id,
            image_data
          )
         VALUES ($1, $2)`,
        [
          product.id,
          productImage,
        ],
      );
    }

    // 13. Hoàn tất giao dịch

    await connection.query("COMMIT");

  } catch (error) {

    await connection.query("ROLLBACK").catch(() => {});

    if ((error as { code?: string }).code === "23505") {
      return "Slug hoặc biến thể sản phẩm đã tồn tại.";
    }

    console.error("Không tạo được sản phẩm", error);

    return "Không lưu được sản phẩm. Kiểm tra Terminal và quyền PostgreSQL.";

  } finally {

    connection.release();

  }

  // 14. Cập nhật lại giao diện

  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath(`/products/${slug}`);
  revalidatePath("/admin/products");

  return `Đã thêm sản phẩm: ${name}.`;
}