"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/Skeleton";
import type { TrailMapProps } from "./TrailMap";

const LazyTrailMap = dynamic(
  () => import("./TrailMap").then((mod) => mod.TrailMap),
  {
    ssr: false,
    loading: () => <Skeleton height={340} />,
  }
);

export function TrailMapLoader(props: TrailMapProps) {
  return <LazyTrailMap {...props} />;
}
