"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { type ReactNode, useEffect, useRef, useState } from "react";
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
const START_ZOOM = 10.5; // 처음엔 마일맵 위치의 시(市) 하나가 화면에 들어오게
const CLUSTER_MAX_ZOOM = 12; // 이보다 더 확대해도 겹치면 계속 묶여 있어요 (같은 구에서 온 편지)
const SEOUL: [number, number] = [126.978, 37.5665];

type Item = { key: string; x: number; y: number; lngLat: [number, number]; pin: MapPin; more: number; clusterId?: number };

/**
 * 크리스마스 밤 지도 (MapLibre GL). 주인 C03 · 친구 C01 이 같이 써요.
 * 엔진을 바꿀 때는 이 파일만 바꿔요 (docs/ARCHITECTURE.md §5-6).
 * - 처음 화면: 마일맵 위치를 가운데에 두고 시 단위 줌(START_ZOOM)으로 고정
 * - homeMarker: 마일맵 위치에 띄울 것 (편지 0통일 때 시작하기 편지 등)
 * - 핀: 출발 시군구 가운데. 중심끼리 56px 보다 가까우면 묶고(클러스터), 묶음을 누르면 확대해요
 * - 마커는 HTML(React)로 그려서 CSS 토큰을 그대로 써요. 지도는 MapLibre, 마커 위치만 지도에서 받아요
 * - maplibre-gl 은 이 화면에서만 불러와요 (dynamic import)
 * - onPinClick: 주어지면 핀을 누를 수 있어요 (개봉 뒤 주인 지도에서 편지 다시 보기).
 *   같은 구에서 온 편지는 같은 자리라 확대해도 안 갈라져서, 그 자리 편지를 다 넘겨요
 */
export function MapCanvas({ pins, homeCode, homeMarker, onPinClick }: {
  pins: MapPin[]; homeCode: string; homeMarker?: ReactNode; onPinClick?: (pins: MapPin[]) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pinsRef = useRef(pins);
  const [items, setItems] = useState<Item[]>([]);
  const [home, setHome] = useState<{ x: number; y: number } | null>(null);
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
      map.setPadding({ top: 200, bottom: 120, left: 0, right: 0 }); // 위 헤더 · 아래 버튼을 뺀 자리의 가운데에 마일맵 위치
      mapRef.current = map;

      map.on("load", () => {
        if (!map) return;
        map.addSource(SOURCE, {
          type: "geojson", data: pinFeatures(pinsRef.current, [homeLng, homeLat]), cluster: true, clusterRadius: 56, clusterMaxZoom: CLUSTER_MAX_ZOOM,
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
    };
  }, [homeLng, homeLat, attempt]);

  const zoomInto = async (item: Item) => {
    const map = mapRef.current;
    const source = map?.getSource<GeoJSONSource>(SOURCE);
    if (!map || !source || item.clusterId === undefined) return;
    const zoom = await source.getClusterExpansionZoom(item.clusterId);
    if (onPinClick && zoom > CLUSTER_MAX_ZOOM) { // 확대해도 안 갈라지는 묶음 = 같은 자리 편지들
      const leaves = await source.getClusterLeaves(item.clusterId, Infinity, 0);
      onPinClick(leaves.map((f) => pinsRef.current[(f.properties as { idx: number }).idx]).filter((p): p is MapPin => !!p));
      return;
    }
    map.easeTo({ center: item.lngLat, zoom: Math.min(zoom + 1, MAX_ZOOM) }); // 갈라진 마커(72)가 겹치지 않게 한 단계 더
  };
  // 낱개 핀: 같은 자리(같은 출발 구)에 겹친 편지까지 같이 넘겨요
  const openPin = (pin: MapPin) => onPinClick?.(pinsRef.current.filter((p) => p.departureSigunguCode === pin.departureSigunguCode));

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
      <div className={styles.overlay} hidden={!!failed}>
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
            style={{ transform: `translate3d(${it.x}px, ${it.y}px, 0)` }}
            onClick={it.clusterId !== undefined ? () => zoomInto(it) : onPinClick ? () => openPin(it.pin) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
