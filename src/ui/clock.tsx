import { View } from 'react-native';

import { color as palette, font } from './theme';
import { Txt } from './txt';

/** mm:ss with every digit in a fixed-width cell, so the timer never jumps. */
export function Clock({ ms, size, color = palette.chalk }: { ms: number; size: number; color?: string }) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const text = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  return (
    <View style={{ flexDirection: 'row' }} accessible accessibilityLabel={`${Math.floor(total / 60)} min ${total % 60} s`}>
      {[...text].map((ch, i) => (
        <Txt
          key={i}
          maxFontSizeMultiplier={1.2}
          color={color}
          style={{ fontFamily: font.display, fontSize: size, lineHeight: size * 1.02, width: ch === ':' ? size * 0.28 : size * 0.5, textAlign: 'center' }}>
          {ch}
        </Txt>
      ))}
    </View>
  );
}
