import { Text, type TextProps } from 'react-native';

import { color as palette, type } from './theme';

type Props = TextProps & { variant?: keyof typeof type; color?: string };

export function Txt({ variant = 'body', color = palette.chalk, style, ...rest }: Props) {
  return <Text style={[type[variant], { color }, style]} {...rest} />;
}
