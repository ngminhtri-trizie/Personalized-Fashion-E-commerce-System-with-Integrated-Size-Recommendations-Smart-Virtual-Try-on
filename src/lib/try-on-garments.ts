export type TryOnGarment = {
  imagePath: string;
  category: "tops" | "bottoms" | "one-pieces";
  garmentPhotoType: "flat-lay" | "model";
};

export function getTryOnGarment(
  slug: string,
  color: string,
): TryOnGarment | null {
  const normalizedColor = color
    .normalize("NFC")
    .trim()
    .toLocaleLowerCase("vi-VN");

  if (slug === "ao-so-mi-linen" && normalizedColor === "kem") {
    return {
      imagePath: "/fashion-fit/ao-so-mi-linen.webp",
      category: "tops",
      garmentPhotoType: "flat-lay",
    };
  }

  if (slug === "ao-thun-cotton" && normalizedColor === "đen") {
    return {
      imagePath: "/fashion-fit/ao-thun-cotton.webp",
      category: "tops",
      garmentPhotoType: "flat-lay",
    };
  }

  return null;
}