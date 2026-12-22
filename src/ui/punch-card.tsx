import { StyleSheet, View } from 'react-native';

import { CYCLE_WEEKS, type DayCounts } from '../domain/weeks';
import { color, font, personColor, space } from './theme';
import { Txt } from './txt';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

/** Fixed per cell, so a stamp never wobbles between renders: pressed by hand once. */
const tilt = (week: number, day: number, person: number) => `${(((week * 7 + day * 3 + person * 5) % 9) - 4) * 2}deg`;

/** The coach's 8 weeks × 2 days, with a stamp per person for every counted workout. */
export function PunchCard({ people, counts, next }: { people: { slug: string; name: string; id: string }[]; counts: Record<string, DayCounts>; next: { week: number; day: 1 | 2 } }) {
  return (
    <View accessible accessibilityLabel={describe(people, counts)}>
      <View style={styles.row}>
        <View style={styles.dayLabel} />
        {ROMAN.map((r) => (
          <Txt key={r} variant="caption" color={color.faint} style={styles.head} maxFontSizeMultiplier={1.3}>
            {r}
          </Txt>
        ))}
      </View>
      {([1, 2] as const).map((day) => (
        <View key={day} style={styles.row}>
          <Txt variant="caption" color={color.faint} style={styles.dayLabel} maxFontSizeMultiplier={1.3}>
            Dz. {day}
          </Txt>
          {Array.from({ length: CYCLE_WEEKS }, (_, i) => i + 1).map((week) => {
            const isNext = week === next.week && day === next.day;
            return (
              <View key={week} style={[styles.cell, isNext && styles.next]}>
                {people.map((p, pi) =>
                  (day === 1 ? counts[p.id].day1 : counts[p.id].day2) >= week ? (
                    <View key={p.id} style={[styles.stamp, { borderColor: personColor(p.slug), transform: [{ rotate: tilt(week, day, pi) }], marginLeft: pi ? -8 : 0 }]}>
                      <Txt style={[styles.stampText, { color: personColor(p.slug) }]} maxFontSizeMultiplier={1}>{p.name[0]}</Txt>
                    </View>
                  ) : null,
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function describe(people: { id: string; name: string }[], counts: Record<string, DayCounts>) {
  return `Karnet: ${people.map((p) => `${p.name} zaliczył ${counts[p.id].day1} razy Dzień 1 i ${counts[p.id].day2} razy Dzień 2`).join('; ')}.`;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  head: { flex: 1, textAlign: 'center', paddingBottom: space.xs },
  dayLabel: { width: 44 },
  cell: {
    flex: 1,
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
    margin: -StyleSheet.hairlineWidth / 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  next: { borderColor: color.chalk, borderWidth: 2, zIndex: 1 },
  stamp: { width: 22, height: 22, borderRadius: 3, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stampText: { fontFamily: font.display, fontSize: 14, lineHeight: 16 },
});
