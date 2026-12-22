import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { color, space } from './theme';
import { Txt } from './txt';

export type Series = { id: string; name: string; color: string; points: { x: number; y: number }[] };

const H = 180;
const PAD = { left: 52, right: 12, top: 12, bottom: 28 };

/**
 * One axis, thin 2 pt lines, 8 pt points ringed in the surface colour, a quiet grid.
 * Two series get a legend with names in text colour, so identity never rests on colour alone.
 * Tapping picks the nearest date and spells out the values above the plot.
 */
export function LineChart({
  series,
  formatY,
  formatX,
  zeroLine,
  summary,
}: {
  series: Series[];
  formatY: (v: number) => string;
  formatX: (x: number) => string;
  /** Draws the 0 baseline (progress in %). */
  zeroLine?: boolean;
  /** Spoken by VoiceOver in place of the drawing. */
  summary: string;
}) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const all = series.flatMap((s) => s.points);
  const xs = [...new Set(all.map((p) => p.x))].sort((a, b) => a - b);

  if (xs.length < 2) {
    return (
      <Txt color={color.muted} style={styles.empty}>
        Wykres pojawi się po drugim treningu z wynikami.
      </Txt>
    );
  }

  let yMin = Math.min(...all.map((p) => p.y), ...(zeroLine ? [0] : []));
  let yMax = Math.max(...all.map((p) => p.y), ...(zeroLine ? [0] : []));
  if (yMax === yMin) [yMin, yMax] = [yMin - 1, yMax + 1];
  const pad = (yMax - yMin) * 0.1;
  yMin -= pad;
  yMax += pad;

  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const px = (x: number) => PAD.left + ((x - xs[0]) / (xs[xs.length - 1] - xs[0])) * plotW;
  const py = (y: number) => PAD.top + (1 - (y - yMin) / (yMax - yMin)) * plotH;
  const ticks = [yMax - pad, (yMax + yMin) / 2, yMin + pad];

  const pick = (e: { nativeEvent: { locationX: number } }) => {
    const x = e.nativeEvent.locationX;
    let best = xs[0];
    for (const v of xs) if (Math.abs(px(v) - x) < Math.abs(px(best) - x)) best = v;
    setPicked(best);
  };

  return (
    <View style={{ gap: space.s }}>
      <Txt variant="caption" color={picked === null ? color.faint : color.chalk} accessibilityLiveRegion="polite">
        {picked === null
          ? 'Dotknij wykresu, żeby zobaczyć wartości.'
          : `${formatX(picked)}: ${series
              .map((s) => {
                const p = s.points.find((q) => q.x === picked);
                return p ? `${series.length > 1 ? `${s.name} ` : ''}${formatY(p.y)}` : null;
              })
              .filter(Boolean)
              .join(', ')}`}
      </Txt>
      <Pressable onPress={pick} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} accessible accessibilityLabel={summary}>
        {width > 0 ? (
          <Svg width={width} height={H}>
            {ticks.map((t) => (
              <Line key={t} x1={PAD.left} x2={width - PAD.right} y1={py(t)} y2={py(t)} stroke={color.line} strokeWidth={1} />
            ))}
            {zeroLine ? <Line x1={PAD.left} x2={width - PAD.right} y1={py(0)} y2={py(0)} stroke={color.faint} strokeWidth={1} /> : null}
            {picked !== null ? <Line x1={px(picked)} x2={px(picked)} y1={PAD.top} y2={PAD.top + plotH} stroke={color.muted} strokeWidth={1} /> : null}
            {series.map((s) => (
              <Polyline
                key={s.id}
                points={s.points.map((p) => `${px(p.x)},${py(p.y)}`).join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {series.flatMap((s) =>
              s.points.map((p) => (
                <Circle key={`${s.id}-${p.x}`} cx={px(p.x)} cy={py(p.y)} r={p.x === picked ? 6 : 4} fill={s.color} stroke={color.ground} strokeWidth={2} />
              )),
            )}
          </Svg>
        ) : (
          <View style={{ height: H }} />
        )}
        {ticks.map((t) => (
          <Txt key={t} variant="caption" color={color.faint} maxFontSizeMultiplier={1.2} style={[styles.yLabel, { top: py(t) - 10 }]}>
            {formatY(t)}
          </Txt>
        ))}
        <View style={styles.xLabels}>
          <Txt variant="caption" color={color.faint} maxFontSizeMultiplier={1.2}>
            {formatX(xs[0])}
          </Txt>
          <Txt variant="caption" color={color.faint} maxFontSizeMultiplier={1.2}>
            {formatX(xs[xs.length - 1])}
          </Txt>
        </View>
      </Pressable>
      {series.length > 1 ? (
        <View style={styles.legend}>
          {series.map((s) => (
            <View key={s.id} style={styles.legendItem}>
              <View style={[styles.swatch, { backgroundColor: s.color }]} />
              <Txt variant="label">{s.name}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: space.l },
  yLabel: { position: 'absolute', left: 0, width: PAD.left - 6, textAlign: 'right' },
  xLabels: { position: 'absolute', left: PAD.left, right: PAD.right, bottom: 2, flexDirection: 'row', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', gap: space.xl },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  swatch: { width: 16, height: 3, borderRadius: 2 },
});
