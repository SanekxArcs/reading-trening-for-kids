import { useEffect, useState } from "react";

/** Always dark on white: cameras read a light-on-dark code badly. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void import("qrcode")
      .then((qr) => qr.toString(value, { type: "svg", margin: 1 }))
      .then((markup) => current && setSvg(markup))
      // Offline on a first visit: the code is written out below it anyway.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [value]);

  if (!svg) return null;
  return (
    <div
      role="img"
      aria-label={label}
      className="size-52 rounded-2xl bg-white p-2 [&>svg]:size-full"
      // Drawn by the QR library from our own link; nothing typed goes in.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
