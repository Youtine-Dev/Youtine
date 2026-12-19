"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DataState } from "@/components/DataState/DataState";
import { Icon } from "@/components/Icon";
import { IngredientChip } from "@/components/IngredientChip/IngredientChip";
import { IngredientDetailModal } from "@/components/IngredientDetail/IngredientDetailModal";
import { useProducts } from "@/lib/data";
import { formatWon, MAX_LINES } from "@/lib/store/cart";
import { realWarnings } from "@/lib/warnings";

import { ItemImage } from "../../components/ItemImage";
import { PriceTag } from "../../components/PriceTag";
import { QtyStepper } from "../../components/QtyStepper";
import { useCart } from "../../hooks/useCart";
import {
  useStoreItem,
  useStoreRecommendations,
} from "../../hooks/useStoreData";
import styles from "./ItemDetail.module.css";

type Notice = "ok" | "full" | "failed" | null;

const NOTICE_TEXT: Record<Exclude<Notice, null>, string> = {
  ok: "장바구니에 담았어요.",
  full: `장바구니는 ${MAX_LINES}가지까지 담을 수 있어요.`,
  failed: "이 기기에 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.",
};

export function ItemDetail({ productId }: { productId: string }) {
  const item = useStoreItem(productId);
  // 내 고민 성분 칩 강조: 상점 첫 화면 칸과 같은 응답(키가 같아 한 번만 받는다). 선반에 있는 상품은 추천에서 빠져 강조도 없다.
  const recommendations = useStoreRecommendations();
  const mine = new Set(
    recommendations.value.items.find((entry) => entry.productId === productId)
      ?.matched ?? [],
  );
  const cart = useCart();
  // 재구매로 들어왔는지 알려 준다 — 선반 항목의 id 가 카탈로그 id 다.
  const shelf = useProducts();
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [notice, setNotice] = useState<Notice>(null);
  const [ingredient, setIngredient] = useState<string | null>(null);

  if (!item.ready) return <DataState loading label="상품 정보" />;
  // 재구매 링크·알림이 판매 중일 때만 보내지만, 그 사이 판매가 끝났을 수 있다 — 오류가 아니라 빈 상태.
  if (item.notFound) {
    return (
      <>
        <p className={styles.notFound}>상점에 없는 상품이에요</p>
        <Link href="/store" className={styles.back}>
          <Icon name="storefront" size="sm" />
          상점 둘러보기
        </Link>
      </>
    );
  }
  if (item.error || !item.value) {
    return (
      <>
        <DataState
          error
          message={item.error}
          onRetry={item.retry}
          label="상품 정보"
        />
        <Link href="/store" className={styles.back}>
          <Icon name="storefront" size="sm" />
          상점 둘러보기
        </Link>
      </>
    );
  }

  const product = item.value;
  const onShelf = shelf.value.some((p) => p.id === product.productId);
  const warnings = realWarnings(product.warnings ?? []);

  return (
    <article className={styles.detail}>
      <div className={styles.media}>
        <ItemImage
          image={product.image}
          category={product.category}
          categoryKey={product.categoryKey}
          badge={product.isNew ? "NEW" : undefined}
        />
      </div>

      <div className={styles.info}>
        {product.brand && (
          <Link
            href={`/store?brand=${encodeURIComponent(product.brand)}`}
            className={styles.brand}
          >
            {product.brand}
            <Icon name="chevron_right" size="sm" />
          </Link>
        )}
        <h2 className={styles.name}>{product.name}</h2>

        <ul className={styles.tags}>
          <li className={styles.tag}>{product.category}</li>
          {product.capacity && (
            <li className={styles.tag}>{product.capacity}</li>
          )}
          {onShelf && (
            <li className={`${styles.tag} ${styles.tagShelf}`}>
              <Icon name="inventory_2" size="sm" />
              선반에 있어요
            </li>
          )}
        </ul>

        <PriceTag
          price={product.price}
          listPrice={product.listPrice}
          size="lg"
        />

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>
            성분
            {product.ingredients.length > 0 && (
              <span className={styles.count}>
                {product.ingredients.length}개
              </span>
            )}
          </h3>
          {product.ingredients.length === 0 ? (
            // 빈 배열은 "아직 성분을 못 찾은 제품"이다 — 지어내지 않는다.
            <p className={styles.muted}>성분 정보가 없어요.</p>
          ) : (
            <ul className={styles.chips}>
              {product.ingredients.map((name) => (
                <li
                  key={name}
                  className={mine.has(name) ? styles.mine : undefined}
                >
                  <IngredientChip
                    name={name}
                    onSelect={() => setIngredient(name)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 주의사항은 지연 생성이라 아직 없을 수 있다. 있을 때만. */}
        {warnings.length > 0 && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>주의사항</h3>
            <ul className={styles.warnings}>
              {warnings.map((warning) => (
                <li key={warning} className={styles.warning}>
                  <Icon name="warning" size="sm" />
                  {warning}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={styles.actions}>
          <div className={styles.qtyRow}>
            <QtyStepper
              value={qty}
              onChange={(next) => {
                setQty(next);
                setNotice(null);
              }}
              label={product.name}
            />
            <p className={styles.lineTotal}>
              <span className={styles.lineTotalLabel}>합계</span>
              {formatWon(product.price * qty)}
            </p>
          </div>

          {/* 처음부터 있는 live 영역이어야 담은 직후 문구를 스크린리더가 읽는다. */}
          <p
            className={notice === "ok" ? styles.notice : styles.noticeError}
            role="status"
          >
            {notice && NOTICE_TEXT[notice]}
            {notice === "ok" && (
              <Link href="/store/cart" className={styles.noticeLink}>
                장바구니 보기
              </Link>
            )}
          </p>

          <div className={styles.buttons}>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => setNotice(cart.add(product.productId, qty))}
            >
              <Icon name="add_shopping_cart" size="sm" />
              장바구니 담기
            </button>
            <button
              type="button"
              className={styles.primary}
              onClick={() =>
                router.push(
                  `/store/checkout?item=${encodeURIComponent(product.productId)}&qty=${qty}`,
                )
              }
            >
              바로 구매
            </button>
          </div>
        </div>
      </div>

      {ingredient && (
        <IngredientDetailModal
          name={ingredient}
          onClose={() => setIngredient(null)}
        />
      )}
    </article>
  );
}
