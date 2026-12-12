"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { findSigungu } from "@/entities/sigungu/lib/regions";
import { publicEnv } from "@/shared/config/public-env";
import { mapStyle, readMapColors } from "../lib/map-style";
import { lngLatOf, pinFeatures } from "../lib/pins";
import type { MapPin } from "../model";
import { PinMarker } from "./PinMarker";
import styles from "./MapCanvas.module.css";

const SOURCE = "pins";
const MAX_ZOOM = 13; // 길 · 건물을 안 그려서 더 들어가도 볼 게 없어요
const MIN_ZOOM = 5.5; // 가장 멀리 봐도 우리나라까지
/** 지도를 끌어도 우리나라 밖으로 안 나가요 (제주 · 울릉도 · 독도 포함) [서남, 동북] */
const KOREA: [[number, number], [number, number]] = [[123.5, 32.5], [132.5, 39.2]];
const START_ZOOM = 10.5; // 처음엔 마일섬 위치의 시(市) 하나가 화면에 들어오게
const CLUSTER_MAX_ZOOM = 12; // 이보다 더 확대하면 묶음이 다 풀려요 (같은 구 편지도 흩어 둬서 MAX_ZOOM 에서 안 겹쳐요)
const PADDING = { top: 200, bottom: 120 }; // 위 헤더 · 아래 버튼을 뺀 자리의 가운데에 마일섬 위치
const SEOUL: [number, number] = [126.978, 37.5665];

type Item = { key: string; x: number; y: number; lngLat: [number, number]; pin: MapPin; more: number; clusterId?: number };

/**
 * 크리스마스 밤 지도 (MapLibre GL). 주인 C03 · 친구 C01 이 같이 써요.
 * 엔진을 바꿀 때는 이 파일만 바꿔요 (docs/ARCHITECTURE.md §5-6).
 * - 처음 화면: 마일섬 위치를 가운데에 두고 시 단위 줌(START_ZOOM)으로 고정
 * - homeMarker: 마일섬 위치에 띄울 것 (편지 0통일 때 시작하기 편지 등)
 * - 핀: 출발 시군구 가운데. 같은 구에서 온 편지는 가운데 둘레에 흩어 둬요(lib/pins).
 *   중심끼리 110px 보다 가까우면 묶고(클러스터, 마커가 이름표까지 약 105px 라서 그보다 넓게), 묶음을 누르면 확대해요
 * - 마커는 HTML(React)로 그려서 CSS 토큰을 그대로 써요. 지도는 MapLibre, 마커 위치만 지도에서 받아요
 *   마커 층은 MapLibre 캔버스 칸(getCanvasContainer) 안에 넣어서, 핀 위에서 휠 · 드래그 · 두 손가락 확대를 해도 지도가 받아요
 *   (MapLibre 기본 마커와 같은 방식). 끌다가 놓은 건 누른 걸로 치지 않아요
 * - maplibre-gl 은 이 화면에서만 불러와요 (dynamic import)
 * - focusLetterId: 그 편지의 핀을 가운데(focusTop 이 있으면 그 높이)에 두고 묶음이 풀리는 줌까지 확대해요
 * - onPinClick: 주어지면 낱개 핀을 누를 수 있어요 (개봉 뒤 주인 지도에서 편지 다시 보기). 누른 편지 하나를 넘겨요
 * - focusIndex · mineIndex: 친구 화면은 letterId 가 없어서 pins 순서로 가리켜요 (B7 전송 완료: 내 편지로 확대 · 골드 「나」 이름표)
 */
export function MapCanvas({ pins, homeCode, homeMarker, onPinClick, focusLetterId, focusIndex, mineIndex, focusTop }: {
  pins: MapPin[]; homeCode: string; homeMarker?: ReactNode; onPinClick?: (pins: MapPin[]) => void;
  focusLetterId?: number | null; // 이 편지의 핀으로 지도를 옮겨 확대해요 (편지를 돌려 볼 때)
  focusIndex?: number | null; // focusLetterId 대신 pins 순서로
  mineIndex?: number | null; // 내 편지 (이름표를 골드로)
  focusTop?: number; // 핀을 화면 위에서 몇 px 자리에 둘지 (팝업에 안 가리게). 없으면 지도 가운데
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pinsRef = useRef(pins);
  const [items, setItems] = useState<Item[]>([]);
  const [home, setHome] = useState<{ x: number; y: number } | null>(null);
  const [layer, setLayer] = useState<HTMLElement | null>(null); // 마커 층을 넣을 MapLibre 캔버스 칸
  const down = useRef<{ x: number; y: number } | null>(null);
  // 지도를 못 그릴 때: webgl = 이 브라우저는 못 그림, load = 코드(청크) · 타일을 못 받음. attempt 를 올리면 다시 시도해요
  const [failed, setFailed] = useState<"webgl" | "load" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const homeLngLat = lngLatOf(homeCode) ?? SEOUL;
  const [homeLng, homeLat] = homeLngLat;

  useEffect(() => {
    pinsRef.current = pins;
    const source = mapRef.current?.getSource<GeoJSONSource>(SOURCE);
    source?.setData(pinFeatures(pins, [homeLng, homeLat]));
  }, [pins, homeLng, homeLat]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let map: MapLibreMap | null = null;
    let gone = false;
    setFailed(null);

    // 보이는 핀 · 묶음을 지도에서 읽어 화면 좌표로 바꿔요. 지도가 움직일 때마다 불러요
    const sync = () => {
      if (!map?.getSource(SOURCE)) return;
      const seen = new Map<string, Item>();
      for (const f of map.querySourceFeatures(SOURCE)) {
        const p = f.properties as { idx?: number; cluster?: boolean; cluster_id?: number; point_count?: number; first?: number };
        const key = p.cluster ? `c${p.cluster_id}` : `p${p.idx}`;
        const pin = pinsRef.current[(p.cluster ? p.first : p.idx) ?? -1];
        if (seen.has(key) || !pin || f.geometry.type !== "Point") continue;
        const lngLat = f.geometry.coordinates as [number, number];
        const { x, y } = map.project(lngLat);
        seen.set(key, { key, x, y, lngLat, pin, more: p.cluster ? (p.point_count ?? 1) - 1 : 0, clusterId: p.cluster ? p.cluster_id : undefined });
      }
      setItems([...seen.values()].sort((a, b) => a.y - b.y)); // 아래쪽 마커가 위에 오게
      setHome(map.project([homeLng, homeLat]));
    };

    import("maplibre-gl").then(({ Map: MapLibre }) => {
      if (gone) return;
      try {
        map = new MapLibre({
          container: el,
          style: mapStyle(publicEnv.mapTilesUrl, readMapColors(el)),
          center: [homeLng, homeLat],
          zoom: START_ZOOM,
          maxZoom: MAX_ZOOM,
          minZoom: MIN_ZOOM,
          maxBounds: KOREA,
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
        });
      } catch {
        setFailed("webgl"); // WebGL 을 못 쓰는 브라우저
        return;
      }
      map.touchZoomRotate.disableRotation();
      map.setPadding({ ...PADDING, left: 0, right: 0 }); // 위 헤더 · 아래 버튼을 뺀 자리의 가운데에 마일섬 위치
      mapRef.current = map;
      setLayer(map.getCanvasContainer());

      map.on("load", () => {
        if (!map) return;
        map.addSource(SOURCE, {
          type: "geojson", data: pinFeatures(pinsRef.current, [homeLng, homeLat]), cluster: true, clusterRadius: 110, clusterMaxZoom: CLUSTER_MAX_ZOOM,
          clusterProperties: { first: ["min", ["get", "idx"]] }, // 묶음 대표 = 가장 앞 편지
        });
        // 소스 타일을 만들게 하려고 둔 투명 레이어. 실제 모양은 PinMarker
        map.addLayer({ id: SOURCE, type: "circle", source: SOURCE, paint: { "circle-opacity": 0, "circle-radius": 1 } });
        el.querySelector(".maplibregl-compact-show")?.classList.remove("maplibregl-compact-show"); // 출처는 (i) 로 접어 둬요
      });
      map.on("render", sync);
      // 타일 서버 장애: 타일이 하나도 안 왔는데 에러가 나면 안내해요
      let tiles = false;
      map.on("data", (e) => {
        if (e.dataType !== "source" || !("tile" in e)) return;
        tiles = true;
        if (!gone) setFailed(null); // 에러 뒤에 타일이 정상으로 오면 안내를 걷어요
      });
      map.on("error", () => { if (!tiles && !gone) setFailed("load"); });
    }).catch(() => { // 코드(청크)를 못 받음: 오프라인 · 배포 전환
      if (!gone) setFailed("load");
    });

    return () => {
      gone = true;
      map?.remove();
      mapRef.current = null;
      setLayer(null);
    };
  }, [homeLng, homeLat, attempt]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || (focusLetterId == null && focusIndex == null) || failed) return;
    const idx = focusIndex ?? pins.findIndex((p) => p.letterId === focusLetterId);
    const at = pinFeatures(pins, [homeLng, homeLat]).features[idx]?.geometry.coordinates;
    if (!at) return;
    const height = map.getContainer().clientHeight;
    const padded = PADDING.top + (height - PADDING.top - PADDING.bottom) / 2; // 가운데로 둔 핀이 실제로 서는 높이
    map.easeTo({ center: at, zoom: MAX_ZOOM, offset: [0, focusTop === undefined ? 0 : focusTop - padded], duration: 900 });
    // pins 는 일부러 뺐어요: 스티커 주소가 바뀌어 다시 받을 때마다 지도가 되돌아가면 안 돼요
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusLetterId, focusIndex, focusTop, failed, layer, homeLng, homeLat]);

  const zoomInto = async (item: Item) => {
    const map = mapRef.current;
    const source = map?.getSource<GeoJSONSource>(SOURCE);
    if (!map || !source || item.clusterId === undefined) return;
    const zoom = await source.getClusterExpansionZoom(item.clusterId);
    map.easeTo({ center: item.lngLat, zoom: Math.min(zoom + 1, MAX_ZOOM) }); // 갈라진 마커(72)가 겹치지 않게 한 단계 더
  };
  const openPin = (pin: MapPin) => onPinClick?.([pin]);
  // 핀 위에서 눌러 끌면 지도가 움직이고 핀도 따라와서, 놓을 때 click 이 생겨요. 5px 넘게 움직였으면 무시해요
  const skipDragClick = (e: MouseEvent) => {
    const d = down.current;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) e.stopPropagation();
  };

  const overlay = (
    <div
      className={styles.overlay}
      hidden={!!failed}
      onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }}
      onClickCapture={skipDragClick}
    >
      {home && (
        <span className={styles.region} style={{ transform: `translate3d(${home.x}px, ${home.y}px, 0)` }}>
          {findSigungu(homeCode)?.name}
        </span>
      )}
      {home && homeMarker && (
        <div className={styles.homeMarker} style={{ transform: `translate3d(${home.x}px, ${home.y}px, 0)` }}>{homeMarker}</div>
      )}
      {items.map((it) => (
        <PinMarker
          key={it.key}
          pin={it.pin}
          more={it.more}
          mine={mineIndex != null && it.pin === pins[mineIndex]}
          style={{ transform: `translate3d(${it.x}px, ${it.y}px, 0)` }}
          onClick={it.clusterId !== undefined ? () => zoomInto(it) : onPinClick ? () => openPin(it.pin) : undefined}
        />
      ))}
    </div>
  );

  return (
    <div className={styles.canvas}>
      <div ref={box} className={styles.map} />
      {failed && (
        <div className={styles.fallback} role="alert">
          {homeMarker && <div className={styles.fallbackHome}>{homeMarker}</div>}
          <p className={styles.fallbackCount}>받은 편지 {pins.length}통</p>
          <p className={styles.fallbackText}>
            {failed === "webgl" ? "이 브라우저에서는 지도를 그리지 못해요" : "지도를 불러오지 못했어요"}
          </p>
          <button type="button" className={styles.retry} onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>
        </div>
      )}
      {layer && createPortal(overlay, layer)}
    </div>
  );
}
