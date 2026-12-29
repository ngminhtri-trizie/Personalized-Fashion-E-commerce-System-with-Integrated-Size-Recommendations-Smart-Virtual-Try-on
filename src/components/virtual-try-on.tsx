"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

type Position = { x: number; y: number; width: number };

export function VirtualTryOn() {
  const [portrait, setPortrait] = useState("");
  const [shirt, setShirt] = useState("");
  const [notice, setNotice] = useState("");
  const [position, setPosition] = useState<Position>({ x: 50, y: 48, width: 52 });

  useEffect(() => () => { if (portrait) URL.revokeObjectURL(portrait); }, [portrait]);
  useEffect(() => () => { if (shirt) URL.revokeObjectURL(shirt); }, [shirt]);

  function selectImage(file: File | undefined, kind: "portrait" | "shirt") {
    if (!file) return;
    const allowed = kind === "shirt" ? file.type === "image/png" : acceptedTypes.has(file.type);

    if (!allowed || file.size > 8 * 1024 * 1024) {
      setNotice("Chọn ảnh đúng định dạng và dung lượng tối đa 8 MB.");
      return;
    }

    const url = URL.createObjectURL(file);

    if (kind === "portrait") setPortrait(url);
    else setShirt(url);

    setNotice("");
  }

  return (
    <details className="mt-5 rounded border p-3">
      <summary className="cursor-pointer font-semibold">Thử đồ ảo</summary>
      <div className="mt-3 grid gap-3">
        <label>
          Ảnh của bạn
          <input className="block w-full" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={(event) => selectImage(event.target.files?.[0], "portrait")} />
        </label>
        <label>
          Ảnh áo PNG nền trong suốt
          <input className="block w-full" type="file" accept="image/png"
            onChange={(event) => selectImage(event.target.files?.[0], "shirt")} />
        </label>
        <p role="status">{notice}</p>
        {portrait && (
          <div className="relative aspect-[4/5] w-full max-w-sm overflow-hidden bg-[#efeadf]">
            <Image src={portrait} alt="Ảnh người dùng" fill unoptimized className="object-contain" />
            {shirt && (
              <div style={{
                position: "absolute", left: `${position.x}%`, top: `${position.y}%`,
                width: `${position.width}%`, transform: "translate(-50%, -50%)",
              }}>
                <Image src={shirt} alt="Áo đang thử" width={500} height={500} unoptimized
                  style={{ width: "100%", height: "auto" }} />
              </div>
            )}
          </div>
        )}
        {portrait && shirt && (
          <>
            <label>Ngang <input type="range" min={0} max={100} value={position.x}
              onChange={(e) => setPosition({ ...position, x: Number(e.target.value) })} /></label>
            <label>Dọc <input type="range" min={0} max={100} value={position.y}
              onChange={(e) => setPosition({ ...position, y: Number(e.target.value) })} /></label>
            <label>Kích thước <input type="range" min={15} max={120} value={position.width}
              onChange={(e) => setPosition({ ...position, width: Number(e.target.value) })} /></label>
          </>
        )}
      </div>
    </details>
  );
}
