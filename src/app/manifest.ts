import type { MetadataRoute } from "next";

import icon192 from "@/components/brand/icon-192.png";
import icon512 from "@/components/brand/icon-512.png";

/**
 * PWA manifest(`/manifest.webmanifest`) — 하루 두 번 세면대 앞에서 여는 앱인데 진입점이
 * 브라우저 주소창뿐이었다(3라운드 I2). 홈 화면에 추가하면 주소창 없이 앱처럼 뜬다.
 * `<link rel="manifest">` 는 Next 가 이 파일을 보고 자동으로 넣는다.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "유틴",
    short_name: "유틴",
    description: "나만의 스킨케어 루틴, 유틴(youtine)",
    start_url: "/",
    display: "standalone",
    // 스플래시 = 라이트 페이지 바탕 `--background`(globals.css). `--surface` 로 두면 실행 직후
    // 바탕색이 한 번 바뀐다(4라운드 m7).
    background_color: "#f2f2f7",
    // 상태바 = 라이트 `--surface` — layout.tsx 의 SURFACE.light 와 같은 값.
    theme_color: "#f2f2f7",
    // 고양이 '유틴' 아이콘(2026-11-18) — 배경 없이 그림만(사용자 요청). public/ 이 없는 구조라 정적 import 경로(/_next/static/media/…)를 쓴다.
    // 배경판이 없으니 maskable 판은 두지 않는다(안드로이드가 깎을 여백이 없다).
    icons: [
      { src: icon192.src, sizes: "192x192", type: "image/png" },
      { src: icon512.src, sizes: "512x512", type: "image/png" },
    ],
  };
}
