"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/features/marketing/track-event";
import { getTryOnGarment } from "@/lib/try-on-garments";
import type { Variant } from "@/features/cart/variant-picker";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

const acceptedTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

type Phase =
  | "idle"
  | "submitting"
  | "queued"
  | "running"
  | "loading"
  | "completed"
  | "failed";

type JobResponse = {
  job_id?: string;
  status?: string;
  error?: string;
};

type TryOnResult = {
  url: string;
  label: string;
};

type VirtualTryOnProps = {
  productId: number;
  productSlug: string;
  variant: Variant | null;
};

const statusMessages: Record<Phase, string> = {
  idle: "",
  submitting: "Đang chuẩn bị ảnh của bạn...",
  queued: "Đang chờ xử lý...",
  running: "Đang tạo diện mạo mới cho bạn...",
  loading: "Đang hoàn thiện kết quả...",
  completed: "Diện mạo mới của bạn đã sẵn sàng!",
  failed: "Không thể hoàn thành trải nghiệm.",
};

async function requireSuccess(response: Response) {
  if (response.ok) return;

  let message = "Không thể kết nối dịch vụ thử đồ.";

  try {
    const data = await response.json();

    if (typeof data?.error === "string") {
      message = data.error;
    }
  } catch {
    // Keep the default error message.
  }

  throw new Error(message);
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function VirtualTryOn({
  productId,
  productSlug,
  variant,
}: VirtualTryOnProps) {
  const [person, setPerson] = useState<File | null>(null);
  const [portraitUrl, setPortraitUrl] = useState("");
  const [result, setResult] = useState<TryOnResult | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [notice, setNotice] = useState("");
  const [activeLabel, setActiveLabel] = useState("");

  const portraitRef = useRef("");
  const resultRef = useRef("");
  const requestRef = useRef<AbortController | null>(null);

  const busy =
    phase === "submitting" ||
    phase === "queued" ||
    phase === "running" ||
    phase === "loading";

  const garment = variant
    ? getTryOnGarment(productSlug, variant.color)
    : null;

  useEffect(() => {
    return () => {
      requestRef.current?.abort();

      if (portraitRef.current) {
        URL.revokeObjectURL(portraitRef.current);
      }

      if (resultRef.current) {
        URL.revokeObjectURL(resultRef.current);
      }
    };
  }, []);

  function clearResult() {
    if (resultRef.current) {
      URL.revokeObjectURL(resultRef.current);
      resultRef.current = "";
    }

    setResult(null);
  }

  function selectImage(file: File | undefined) {
    if (!file || requestRef.current) return;

    setNotice("");
    setPhase("idle");
    clearResult();

    if (portraitRef.current) {
      URL.revokeObjectURL(portraitRef.current);
      portraitRef.current = "";
    }

    setPerson(null);
    setPortraitUrl("");

    if (
      !acceptedTypes.has(file.type) ||
      file.size === 0 ||
      file.size > MAX_IMAGE_SIZE
    ) {
      setNotice(
        "Vui lòng chọn ảnh JPG, PNG hoặc WEBP có dung lượng tối đa 8 MB.",
      );
      return;
    }

    const url = URL.createObjectURL(file);

    portraitRef.current = url;
    setPortraitUrl(url);
    setPerson(file);
  }

  async function generateTryOn() {
    if (!person || !variant || !garment || requestRef.current) {
      return;
    }

    const selectedVariant = variant;

    const label = `${selectedVariant.color} · Size ${selectedVariant.size}`;

    const controller = new AbortController();

    requestRef.current = controller;

    const signal = controller.signal;

    clearResult();
    setNotice("");
    setActiveLabel(label);
    setPhase("submitting");

    try {
      const form = new FormData();

      form.append("person", person);
      form.append("variantId", String(selectedVariant.id));

      const createResponse = await fetch("/api/try-on", {
        method: "POST",
        body: form,
        credentials: "same-origin",
        signal,
      });

      await requireSuccess(createResponse);

      const job: JobResponse = await createResponse.json();

      if (signal.aborted) return;

      if (typeof job.job_id !== "string") {
        throw new Error("Không nhận được mã yêu cầu thử đồ.");
      }

      const endpoint = `/api/try-on?jobId=${encodeURIComponent(job.job_id)}`;

      const deadline = Date.now() + 5 * 60 * 1000;

      setPhase("queued");

      while (true) {
        if (signal.aborted) return;

        if (Date.now() > deadline) {
          throw new Error(
            "Quá trình xử lý lâu hơn dự kiến. Vui lòng thử lại sau.",
          );
        }

        const statusResponse = await fetch(endpoint, {
          credentials: "same-origin",
          cache: "no-store",
          signal,
        });

        await requireSuccess(statusResponse);

        const status: JobResponse = await statusResponse.json();

        if (signal.aborted) return;

        if (status.status === "failed") {
          throw new Error(
            status.error || "Không thể tạo ảnh thử đồ.",
          );
        }

        if (status.status === "completed") {
          break;
        }

        if (
          status.status !== "queued" &&
          status.status !== "running"
        ) {
          throw new Error("Trạng thái xử lý không hợp lệ.");
        }

        setPhase(status.status);

        await wait(3000);
      }

      setPhase("loading");

      const imageResponse = await fetch(
        `${endpoint}&image=1`,
        {
          credentials: "same-origin",
          cache: "no-store",
          signal,
        },
      );

      await requireSuccess(imageResponse);

      const imageBlob = await imageResponse.blob();

      if (signal.aborted) return;

      if (imageBlob.size === 0) {
        throw new Error("Ảnh kết quả không hợp lệ.");
      }

      const imageUrl = URL.createObjectURL(imageBlob);

      try {
        const decodedImage = new window.Image();

        decodedImage.src = imageUrl;

        await decodedImage.decode();

        if (signal.aborted) {
          URL.revokeObjectURL(imageUrl);
          return;
        }
      } catch {
        URL.revokeObjectURL(imageUrl);
        throw new Error("Không thể hiển thị ảnh kết quả.");
      }

      resultRef.current = imageUrl;

      setResult({
        url: imageUrl,
        label,
      });

      setPhase("completed");

      void trackEvent("try_on_completed", {
        product_id: productId,
        variant_id: selectedVariant.id,
        product_slug: productSlug,
      });
    } catch (err) {
      if (signal.aborted) return;

      setPhase("failed");

      setNotice(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi thử đồ. Vui lòng thử lại.",
      );
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
      }
    }
  }

  return (
    <details className="mt-5 rounded-md border border-[#d8d1c0] bg-[#fdfaf3] p-4">
      <summary className="cursor-pointer font-semibold">
        Hình dung bạn trong thiết kế này
      </summary>

      <div className="mt-4 grid gap-4">
        <p className="text-sm text-[#646358]">
          Khám phá diện mạo của bạn trong thiết kế yêu thích
          chỉ với một bức ảnh.
        </p>

        <div className="grid gap-2 rounded border border-[#d8d1c0] bg-[#efeadf] p-3">
          <p className="text-sm font-semibold text-[#414a34]">
            Bí quyết để có kết quả đẹp hơn
          </p>

          <ul className="list-disc space-y-1.5 pl-5 text-sm text-[#646358]">
            <li>
              Ưu tiên ảnh chính diện, rõ khuôn mặt và thân trên.
            </li>

            <li>
              Chọn ảnh đủ sáng, sắc nét, phông nền đơn giản.
            </li>

            <li>
              Giữ tư thế tự nhiên, không che khuất vùng trang phục.
            </li>

            <li>
              Hạn chế ảnh chụp nghiêng hoặc mặc nhiều lớp áo.
            </li>
          </ul>
        </div>

        <div className="rounded border border-[#d8d1c0] bg-[#efeadf] p-3">
          <p className="text-sm font-semibold">
            Phiên bản đang chọn
          </p>

          {variant ? (
            <p className="text-sm">
              {variant.color} · Size {variant.size}
            </p>
          ) : (
            <p className="text-sm">
              Vui lòng chọn màu và size sản phẩm ở phía trên.
            </p>
          )}

          {variant && !garment && (
            <p className="mt-2 text-sm text-[#99602b]">
              Phiên bản màu này chưa có ảnh để trải nghiệm thử đồ.
              Vui lòng chọn màu khác.
            </p>
          )}
        </div>

        <label className="grid gap-2 text-sm font-semibold">
          Ảnh của bạn

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            className="block w-full cursor-pointer rounded border border-[#d8d1c0] p-2 text-sm"
            onChange={(event) =>
              selectImage(event.target.files?.[0])
            }
          />

          <span className="text-xs font-normal text-[#646358]">
            JPG, PNG, WEBP · Tối đa 8 MB
          </span>
        </label>

        {portraitUrl && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <p className="text-sm font-semibold">
                Ảnh gốc
              </p>

              <div className="relative aspect-[3/4] overflow-hidden rounded bg-[#efeadf]">
                <Image
                  src={portraitUrl}
                  alt="Ảnh gốc của người dùng"
                  fill
                  unoptimized
                  sizes="(max-width: 680px) 90vw, 260px"
                  className="object-contain"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <p className="text-sm font-semibold">
                Diện mạo mới
              </p>

              <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded bg-[#efeadf]">
                {result ? (
                  <Image
                    src={result.url}
                    alt="Diện mạo mới sau khi thử đồ"
                    fill
                    unoptimized
                    sizes="(max-width: 680px) 90vw, 260px"
                    className="object-contain"
                  />
                ) : (
                  <div className="grid justify-items-center gap-3 p-3 text-center">
                    {busy && (
                      <div
                        aria-hidden="true"
                        className="h-8 w-8 animate-spin rounded-full border-2 border-[#d8d1c0] border-t-[#414a34]"
                      />
                    )}

                    <p className="text-sm text-[#646358]">
                      {busy
                        ? "Đang tạo diện mạo mới..."
                        : "Diện mạo mới của bạn sẽ xuất hiện tại đây."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {phase !== "idle" && (
          <div
            role="status"
            className="rounded border border-[#d8d1c0] p-3"
          >
            <p className="text-sm font-semibold">
              {statusMessages[phase]}
            </p>

            {busy && (
              <>
                <p className="mt-1 text-sm">
                  Đang thử: {activeLabel}
                </p>

                <p className="mt-1 text-xs text-[#646358]">
                  Thời gian dự kiến khoảng 1–2 phút.
                  Vui lòng giữ trang mở.
                </p>
              </>
            )}
          </div>
        )}

        {notice && (
          <p
            role="alert"
            className="rounded bg-red-50 p-3 text-sm text-red-700"
          >
            {notice}
          </p>
        )}

        <button
          type="button"
          className="ff-button w-full"
          disabled={!person || !variant || !garment || busy}
          onClick={() => void generateTryOn()}
        >
          {busy
            ? "Đang tạo diện mạo mới..."
            : result
              ? "Trải nghiệm lại"
              : "Trải nghiệm ngay"}
        </button>

        {result && (
          <div className="grid gap-2">
            <p className="text-sm text-[#646358]">
              Thiết kế đã thử: {result.label}
            </p>

            <a
              href={result.url}
              download="fashionfit-try-on.png"
              className="ff-text-link text-center"
            >
              Lưu diện mạo của bạn
            </a>
          </div>
        )}

        <p className="text-xs text-[#646358]">
          Ảnh được xử lý trên máy chạy website. Hình ảnh được
          tạo bằng AI, mang tính minh họa và không xác định
          chính xác độ vừa vặn của trang phục.
        </p>
      </div>
    </details>
  );
}