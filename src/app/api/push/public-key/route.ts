/**
 * VAPID 공개키 — 브라우저 `pushManager.subscribe` 의 applicationServerKey.
 *
 * `NEXT_PUBLIC_` 로 번들에 굽지 않고 API 로 내려준다 — 키를 바꿔도 다시 빌드할 필요가 없고,
 * 키가 없는 환경(null)이면 화면이 푸시 대신 알림함만 안내한다.
 */

import { serverEnv } from "@/lib/env";

export const runtime = "nodejs";
// 환경변수를 요청 시점에 읽는다 — 빌드 때 값(빌드 머신엔 키가 없다)으로 굳지 않게.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ publicKey: serverEnv.vapid?.publicKey ?? null });
}
