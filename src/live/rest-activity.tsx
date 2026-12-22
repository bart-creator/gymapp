import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, monospacedDigit, padding } from '@expo/ui/swift-ui/modifiers';
import { type LiveActivityEnvironment, createLiveActivity } from 'expo-widgets';

/** Everything the activity shows; plain values only (it runs outside the app). Times are epoch ms. */
export type RestActivityProps = {
  name: string;
  /** The person's colour, a hex string. */
  color: string;
  startedAt: number;
  /** The "Czas na serię" threshold; the system counts down to it by itself. */
  endsAt: number;
  /** "Możesz zaczynać od 14:32", or null with a single threshold. */
  canStartLine: string | null;
};

/**
 * Lock screen and Dynamic Island while someone rests (GYM_APP.md chapter 18). Runs as its own bundle:
 * no hooks, no imports at runtime beyond Expo UI, no values from outside this function.
 */
function RestActivity(p: RestActivityProps, env: LiveActivityEnvironment) {
  'widget';
  const ink = env.colorScheme === 'dark' ? '#F3EEE7' : '#1B1815';
  const muted = env.colorScheme === 'dark' ? '#B9AFA2' : '#5B5249';
  const interval = { lower: new Date(p.startedAt), upper: new Date(p.endsAt) };
  const timer = (size: number) => (
    <Text timerInterval={interval} countsDown modifiers={[font({ size, weight: 'bold' }), monospacedDigit(), foregroundStyle(ink)]} />
  );
  return {
    banner: (
      <HStack modifiers={[padding({ all: 16 })]}>
        <VStack alignment="leading">
          <Text modifiers={[font({ size: 24, weight: 'heavy' }), foregroundStyle(p.color)]}>{p.name}</Text>
          <Text modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle(muted)]}>{p.canStartLine ?? 'Przerwa do serii'}</Text>
        </VStack>
        <Spacer />
        {timer(44)}
      </HStack>
    ),
    compactLeading: <Text modifiers={[font({ size: 15, weight: 'heavy' }), foregroundStyle(p.color)]}>{p.name}</Text>,
    compactTrailing: timer(15),
    minimal: timer(12),
    expandedLeading: <Text modifiers={[font({ size: 20, weight: 'heavy' }), foregroundStyle(p.color)]}>{p.name}</Text>,
    expandedTrailing: timer(30),
    expandedBottom: <Text modifiers={[font({ size: 15, weight: 'medium' }), foregroundStyle(muted)]}>{p.canStartLine ?? 'Przerwa do serii'}</Text>,
  };
}

export default createLiveActivity('RestActivity', RestActivity);
