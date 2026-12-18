"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
 * - chipOutside: 「현재 위치」를 카드 밖 왼쪽 위에 붙여요(편지 쓰기 B4, 위치를 잡아 주는 칸 = 가장 가까운 position 조상이 카드)
 * - 높이가 정해져 목록이 넘치면: 오른쪽에 스크롤 막대와 아래 흐림을 보여 「더 있어요」를 알려요. 고른 지역 줄은 늘 다 보이게 목록을 맞춰요
 */
export function RegionPicker({ value, onChange, onLocateFail, onQueryChange, onLocatingChange, chipOutside }: {
  value: string | null;
  onChange: (code: string) => void;
  onLocateFail: () => void;
  onQueryChange?: (query: string) => void;
  onLocatingChange?: (locating: boolean) => void;
  chipOutside?: boolean;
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

  const list = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ top: number; size: number; more: boolean } | null>(null);
  // 스크롤 막대: 넘칠 때만. 위치 · 길이는 보이는 비율대로
  const measure = () => {
    const el = list.current;
    if (!el || el.scrollHeight <= el.clientHeight + 2) { setBar(null); return; }
    const size = Math.max(24, (el.clientHeight / el.scrollHeight) * el.clientHeight);
    const top = (el.scrollTop / (el.scrollHeight - el.clientHeight)) * (el.clientHeight - size);
    const more = el.scrollTop < el.scrollHeight - el.clientHeight - 2;
    setBar((b) => (b && Math.abs(b.top - top) < 0.5 && Math.abs(b.size - size) < 0.5 && b.more === more ? b : { top, size, more }));
  };
  // 고른 줄이 목록 밖으로 잘려 있으면 다 보이게 목록만 굴려요(페이지는 건드리지 않아요)
  const reveal = () => {
    const el = list.current, row = el?.querySelector('[aria-pressed="true"]')?.parentElement;
    if (!el || !row) return;
    const box = el.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < box.top) el.scrollTop -= box.top - r.top;
    else if (r.bottom > box.bottom) el.scrollTop += r.bottom - box.bottom;
  };
  useLayoutEffect(() => { reveal(); measure(); }, [value, codes]);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    // 키보드가 열리고 닫히며 목록 높이가 바뀌어도 고른 줄이 보이게
    const ro = new ResizeObserver(() => { reveal(); measure(); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [codes.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // iOS 는 목록 줄을 눌러도 검색 입력의 포커스가 빠지지 않아 키보드가 그대로 남아요. 고르면 키보드를 내려요
  // useKeyboard 는 포커스가 빠진 뒤 보이는 높이가 돌아와야 닫힌 걸로 봐서, 포커스만 빼면 키보드에 붙은 카드도 제자리로 가요
  const pick = (code: string) => {
    document.getElementById(REGION_SEARCH_ID)?.blur();
    onChange(code);
  };

  const onLocate = async () => {
    if (locating) return;
    setLocating(true);
    try {
      const { latitude, longitude } = await locate();
      setQuery("");
      pick(nearestSigungu(latitude, longitude).code);
    } catch {
      onLocateFail();
      document.getElementById(REGION_SEARCH_ID)?.focus();
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className={styles.picker} data-chip-out={chipOutside || undefined}>
      <SearchField id={REGION_SEARCH_ID} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
      <Chip icon="locate" onClick={onLocate} aria-busy={locating || undefined} className={styles.chip}>현재 위치</Chip>
      {codes.length > 0 && (
        <div className={styles.listBox} data-more={bar?.more || undefined}>
          <List className={styles.list} ref={list} onScroll={measure}>
            {codes.map((code) => (
              <ListRow key={code} title={regionLabel(code)} sub={sidoLabel(code)} selected={code === value} onClick={() => pick(code)} />
            ))}
          </List>
          {bar && <span className={styles.bar} style={{ height: bar.size, transform: `translateY(${bar.top}px)` }} aria-hidden />}
        </div>
      )}
      {query.trim() && codes.length === 0 && <p className={styles.empty}>찾는 지역이 없어요. 구 이름으로 찾아 보세요</p>}
    </div>
  );
}
