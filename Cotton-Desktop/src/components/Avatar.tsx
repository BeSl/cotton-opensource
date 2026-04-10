import { useEffect, useState } from "react";

const brokenAvatarUrls = new Set<string>();

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Avatar({
  from,
  to,
  size = "h-12 w-12",
  imageUrl,
}: {
  from: string;
  to: string;
  size?: string;
  imageUrl?: string | null;
}) {
  const [hasError, setHasError] = useState(() => (imageUrl ? brokenAvatarUrls.has(imageUrl) : false));
  useEffect(() => {
    setHasError(imageUrl ? brokenAvatarUrls.has(imageUrl) : false);
  }, [imageUrl]);
  const resolvedImage = hasError ? null : imageUrl;

  return (
    <div
      className={cn("relative shrink-0 overflow-hidden rounded-full ring-1 ring-white/70 dark:ring-white/10", size)}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      {resolvedImage ? (
        <img
          src={resolvedImage}
          alt=""
          className="h-full w-full object-cover"
          onError={() => {
            if (resolvedImage) brokenAvatarUrls.add(resolvedImage);
            setHasError(true);
          }}
        />
      ) : (
        <>
          <div className="absolute inset-x-[20%] top-[18%] h-[34%] rounded-full bg-white/82" />
          <div className="absolute inset-x-[12%] bottom-[10%] h-[42%] rounded-[999px_999px_22px_22px] bg-white/82" />
        </>
      )}
    </div>
  );
}
