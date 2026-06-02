const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_INPUT_SIZE = 8 * 1024 * 1024;
const MAX_DIMENSION = 512;

export function validateAvatarFile(file: File) {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Use PNG, JPG or WEBP");
  }

  if (file.size > MAX_INPUT_SIZE) {
    throw new Error("Image is too large");
  }
}

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    image.src = url;
  });
}

export async function prepareAvatarFile(file: File) {
  validateAvatarFile(file);
  const image = await loadImage(file);

  const scale = Math.min(MAX_DIMENSION / image.width, MAX_DIMENSION / image.height, 1);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas is not available");
  }

  context.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", 0.9);
  });

  if (!blob) {
    throw new Error("Could not process image");
  }

  return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "avatar"}.webp`, { type: "image/webp" });
}
