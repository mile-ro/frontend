"use client";

import { useMemo, useState } from "react";
import { Chip, List, ListRow, SearchField } from "@/shared/ui";
import { locate } from "../lib/locate";
import { useRecentSigungu } from "../lib/recent";
import { nearestSigungu, regionLabel, searchSigungu, sidoLabel } from "../lib/regions";
import styles from "./RegionPicker.module.css";

export const REGION_SEARCH_ID = "region-search";

/**
 * A07 지역 고르기 (주인 · 방문자 공용). 화면 제목 · CTA 는 쓰는 쪽이 정해요.
 * - 지역 검색이 기본, 「현재 위치」는 보조 (인앱 브라우저에서 자주 막혀요)
 * - 좌표는 기기 안에서 가장 가까운 시군구로만 바꾸고, 밖으로는 시군구 코드만 내보내요
 * - 위치를 못 가져오면 onLocateFail 을 부르고 검색 입력에 포커스를 줘요
 * - onQueryChange · onLocatingChange: 검색어 · 위치 찾는 중을 화면 연출(편지 쓰기 3D 핀)에 알려요
 * - docked: 키보드가 올라와 있을 때 검색창 · 「현재 위치」를 키보드 바로 위에 두는 배치(편지 쓰기 B4)
 */
export function RegionPicker({ value, onChange, onLocateFail, onQueryChange, onLocatingChange, docked }: {
  value: string | null;
  onChange: (code: string) => void;
  onLocateFail: () => void;
  onQueryChange?: (query: string) => void;
  onLocatingChange?: (locating: boolean) => void;
  /** 키보드 바로 위에 붙일 때: 검색창이 맨 아래, 그 위에 「현재 위치」, 목록은 맨 위(쓰는 쪽이 높이를 정해 주면 목록만 스크롤) */
  docked?: boolean;
}) {
  const [query, setQueryState] = useState("");
  const recent = useRecentSigungu();
  const [locating, setLocatingState] = useState(false);
  const setQuery = (q: string) => { setQueryState(q); onQueryChange?.(q); };
  const setLocating = (b: boolean) => { setLocatingState(b); onLocatingChange?.(b); };

  const codes = useMemo(() => {
    if (query.trim()) return searchSigungu(query).map((s) => s.code);
    return value && !recent.includes(value) ? [value, ...recent] : recent; // 고른 지역 · 최근 고른 지역
  }, [query, recent, value]);

  const onLocate = async () => {
    if (locating) return;
    setLocating(true);
    try {
      const { latitude, longitude } = await locate();
      setQuery("");
      onChange(nearestSigungu(latitude, longitude).code);
    } catch {
      onLocateFail();
      document.getElementById(REGION_SEARCH_ID)?.focus();
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className={styles.picker} data-docked={docked || undefined}>
      <SearchField id={REGION_SEARCH_ID} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
      <Chip icon="locate" onClick={onLocate} aria-busy={locating || undefined} className={styles.chip}>현재 위치</Chip>
      {codes.length > 0 && (
        <List className={styles.list}>
          {codes.map((code) => (
            <ListRow key={code} title={regionLabel(code)} sub={sidoLabel(code)} selected={code === value} onClick={() => onChange(code)} />
          ))}
        </List>
      )}
      {query.trim() && codes.length === 0 && <p className={styles.empty}>찾는 지역이 없어요. 구 이름으로 찾아 보세요</p>}
    </div>
  );
}
