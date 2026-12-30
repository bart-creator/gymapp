import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button } from '../button';
import { color, space } from '../theme';
import { Txt } from '../txt';
import { type LockedSignal, getLockedSignal, setLockedSignal, tryLockedSignal } from '../workout/signals';

/** How the locked phone signals the end of a rest, with a trial: vibration depends on this phone's iOS settings. */
export function SignalSection() {
  const [value, setValue] = useState<LockedSignal>('vibrate');
  const [message, setMessage] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      getLockedSignal().then(setValue);
    }, []),
  );
  const choose = (v: LockedSignal) => {
    setValue(v);
    setMessage(null);
    setLockedSignal(v);
  };
  return (
    <View style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Button flex label="Sama wibracja" selected={value === 'vibrate'} onPress={() => choose('vibrate')} />
        <Button flex label="Z dźwiękiem" selected={value === 'sound'} onPress={() => choose('sound')} />
      </View>
      <Button
        label="Wypróbuj"
        onPress={async () =>
          setMessage(
            (await tryLockedSignal())
              ? 'Zablokuj telefon. Sygnał przyjdzie za 5 sekund.'
              : 'Powiadomienia są wyłączone. Włącz je w Ustawieniach iPhone\'a, w sekcji Siłownia.',
          )
        }
      />
      {message ? <Txt accessibilityLiveRegion="polite">{message}</Txt> : null}
      <Txt variant="caption" color={color.muted}>
        Nie wibruje? W Ustawieniach iPhone&apos;a otwórz „Dźwięki i haptyka” i ustaw haptykę na „Zawsze odtwarzaj”.
      </Txt>
    </View>
  );
}
