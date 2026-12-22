import { Linking } from 'react-native';

import { Button } from '@/ui/button';
import { Placeholder } from '@/ui/placeholder';
import { color } from '@/ui/theme';
import { Txt } from '@/ui/txt';

export default function Settings() {
  return (
    <Placeholder title="Ustawienia" text="Parowanie telefonów, masa ciała, eksport dla trenera i kopia zapasowa pojawią się tutaj.">
      <Txt variant="title">Źródło animacji</Txt>
      <Txt color={color.muted}>Open Exercises Dataset, Laurent Wu, CC BY 4.0</Txt>
      <Button label="Repozytorium" onPress={() => Linking.openURL('https://github.com/laurentwu/open-exercises-dataset')} />
      <Button label="Licencja CC BY 4.0" onPress={() => Linking.openURL('https://creativecommons.org/licenses/by/4.0/deed.pl')} />
    </Placeholder>
  );
}
