/**
 * 바르는 약(외용제) 1차 거르기 — 식약처 목록 응답엔 성상(CHART)이 없어(상세 전용) 품목명의 제형 단어로 본다.
 * ponytail: 이름 휴리스틱 — 빠지거나 섞이는 품목이 보이면 상세(getDrugPrdtPrmsnDtlInq08)의 CHART 로 2차 확인.
 */

const TOPICAL =
  /연고|크림|겔|젤|로션|외용|액|스프레이|패치|플라스타|첩부|에어로솔|폼|파스|카타플라스마|틴크/;
/*
 * '액'·'겔'·'스프레이'는 먹는 약·수액·목에 뿌리는 약에도 붙는다(P4 검토 확정: 까스활명수큐액·겔포스엠현탁액·
 * 타이레놀현탁액·하트만액·베타딘인후스프레이가 통과했다) — 그런 제형·용도 단어를 먼저 뺀다.
 */
const NOT_TOPICAL =
  /내복|시럽|현탁|드링크|활명수|주사|수액|주입|하트만|링거|포도당|식염|점안|점이|점비|비강|인후|가글|구강|흡입|좌제|질정|정$|캡슐|과립|산$|트로키|츄어블/;

export function isTopical(itemName: string, productType: string): boolean {
  if (NOT_TOPICAL.test(itemName)) return false;
  // 분류명(PRDUCT_TYPE)에 '외피'가 있으면 이름에 제형이 없어도 받는다 — 값 모양은 미확인.
  return TOPICAL.test(itemName) || productType.includes("외피");
}
