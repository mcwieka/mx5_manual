"use client";

import dynamic from "next/dynamic";
import type { SceneProps } from "./SceneImpl";

// WebGL only exists in the browser.
const Impl = dynamic(() => import("./SceneImpl"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-panel-2" />,
});

export function Scene(props: SceneProps) {
  return <Impl {...props} />;
}
export type { SceneProps, ViewMode, CameraPreset, HoverInfo } from "./SceneImpl";
