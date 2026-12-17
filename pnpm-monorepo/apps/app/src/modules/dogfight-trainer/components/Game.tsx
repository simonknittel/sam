"use client";

import Script from "next/script";
import { useRef } from "react";

// @refresh reset

const createConfig = (buildUrl: string) => ({
  dataUrl: `${buildUrl}/Build/Build.data.br`,
  frameworkUrl: `${buildUrl}/Build/Build.framework.js.br`,
  codeUrl: `${buildUrl}/Build/Build.wasm.br`,
  streamingAssetsUrl: "StreamingAssets",
  companyName: "Simon Knittel",
  productName: "Dogfight Trainer",
  productVersion: "3",
  showBanner: () => {},
});

interface Props {
  readonly buildUrl: string;
}

const Game = ({ buildUrl }: Props) => {
  const canvasId = "unity-canvas";
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleLoad = () => {
    const config = createConfig(buildUrl);
    // @ts-expect-error createUnityInstance is injected globally by the Unity loader script
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
    window.createUnityInstance(canvasRef.current, config).catch((message) => {
      alert(message);
    });
  };

  return (
    <>
      <p className="hidden text-center xl:block">Loading ...</p>
      <p className="block text-center xl:hidden">Not available on mobile.</p>

      <canvas
        id={canvasId}
        ref={canvasRef}
        width={960}
        height={600}
        tabIndex={-1}
        className="absolute inset-0 hidden size-full xl:block"
      />

      <Script src={`${buildUrl}/Build/Build.loader.js`} onLoad={handleLoad} />
    </>
  );
};

export default Game;
