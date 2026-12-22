import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color, space } from './theme';
import { Txt } from './txt';

/** Tab not built yet: says plainly what will be here. */
export function Placeholder({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <Txt variant="display" accessibilityRole="header">
        {title}
      </Txt>
      <Txt color={color.muted}>{text}</Txt>
      {children ? <View style={{ gap: space.m, marginTop: space.xl }}>{children}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.ground, padding: space.l, paddingTop: space.xl, gap: space.m },
});
