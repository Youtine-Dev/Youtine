import Image from "next/image";

import logo from "./brand/icon-192.png";

/**
 * 유틴(youtine) 브랜드 아이콘 — 홈 캐릭터 고양이 '유틴'(사용자 요청 2026-11-18, 옛 선인장 아트를 대체).
 * 파비콘(`src/app/icon.png`)·홈 화면 아이콘(`manifest.ts`)과 같은 그림이다.
 * 원본은 홈 캐릭터의 깨끗한 상태 그림(`(home)/components/youtine-cat/clean.webp`)을
 * 민트 둥근 사각에 얹은 것 — 다시 만들 땐 docs/plans/2026-11-18-store-meds-notify 의 P0 기록 참조.
 */
export function YoutineIcon({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src={logo}
      alt=""
      width={size}
      height={size}
      // 192px 원본이 이미 작다 — 최적화 서버를 거칠 이유가 없다(전역 unoptimized 와 같음).
      unoptimized
      className={className}
    />
  );
}
