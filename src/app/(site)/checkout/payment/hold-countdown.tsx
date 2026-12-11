"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function HoldCountdown({ until }: { until: string }) {
  const router = useRouter();
  const end = new Date(until).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= end) router.refresh();
    };
    const id = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, [end, router]);

  if (now === null) return <strong>a few more minutes</strong>;
  const left = Math.max(0, Math.round((end - now) / 1000));
  return (
    <strong className="tabular-nums">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </strong>
  );
}
