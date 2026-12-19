"use client";

import { useSyncExternalStore } from "react";

const format = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
  weekday: "long",
});

const subscribe = (onChange: () => void) => {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
};
const getDay = () => format.format(new Date());
const getServerDay = () => null;

/** 홈 큰 제목 위 오늘 날짜(기기 시각). 서버는 시간대를 몰라 비워 두고 하이드레이션 뒤 채운다. */
export function TodayLabel() {
  const day = useSyncExternalStore(subscribe, getDay, getServerDay);
  return <>{day ?? " "}</>;
}
