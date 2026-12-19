/**
 * 루틴 공유 코드: Crockford base32 8자(40비트). 서버·클라이언트 공용(순수 함수 + Web Crypto).
 *
 * Crockford 문자 집합은 헷갈리는 글자(I·L·O·U)를 뺐다. 사람이 보고 따라 칠 코드라서다.
 * 입력은 관대하게 받는다: 소문자·공백·하이픈 무시, O→0, I·L→1.
 */

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const SHARE_CODE_LENGTH = 8;

/** 받은 루틴 저장 단위(`routines.condition`) 접두사: 공유마다 따로라 하나씩 지울 수 있다(014). */
export const FOLLOW_PREFIX = "따라 하기:";

/** 새 코드: 40비트 난수. 1조 개가 넘는 공간이라 넘겨짚어 남의 공유를 찾을 수 없다. */
export function newShareCode(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  let bits = 0n;
  for (const byte of bytes) bits = (bits << 8n) | BigInt(byte);
  let code = "";
  for (let i = SHARE_CODE_LENGTH - 1; i >= 0; i--) {
    code += ALPHABET[Number((bits >> BigInt(i * 5)) & 31n)];
  }
  return code;
}

/** 사람이 친 코드 → 정규 코드. 형식이 아니면 null. */
export function normalizeShareCode(input: string): string | null {
  const code = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (code.length !== SHARE_CODE_LENGTH) return null;
  return [...code].every((char) => ALPHABET.includes(char)) ? code : null;
}

/** 보여 줄 때: 4자씩 끊는다("7K3P-9QXM"). */
export function formatShareCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** 받은 루틴의 저장 단위인가(`따라 하기:<코드>`): 그 코드를 돌려준다. */
export function followCode(condition: string): string | null {
  return condition.startsWith(FOLLOW_PREFIX)
    ? normalizeShareCode(condition.slice(FOLLOW_PREFIX.length))
    : null;
}
