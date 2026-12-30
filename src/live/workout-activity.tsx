import { Button, HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  background,
  buttonStyle,
  clipped,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  progressViewStyle,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { type LiveActivityEnvironment, createLiveActivity } from 'expo-widgets';

import type { LiveCard } from '../domain/live';

/**
 * One card for the whole workout, on the lock screen and in the Dynamic Island: who, what, and one number.
 * Runs as its own bundle: no hooks, no values from outside this function.
 *
 * The app sleeps while the phone is locked, so everything here moves by itself: the system runs the timer and
 * the bars, and `isStale` (set to the end of the rest) swaps the countdown for "Czas na serię".
 */
function WorkoutActivity(p: LiveCard, env: LiveActivityEnvironment) {
  'widget';
  const chalk = '#F3EEE7';
  const muted = '#B9AFA2';
  const ground = '#1B1815';
  const resting = p.mode === 'rest' && !env.isStale;
  const inSet = p.mode === 'set';
  const status = inSet ? 'Ćwiczy' : resting ? 'Przerwa' : 'Czas na serię';

  const label = (text: string, size: number, color: string, weight: 'medium' | 'semibold' | 'heavy' = 'medium') => (
    <Text modifiers={[font({ size, weight }), foregroundStyle(color), lineLimit(1), minimumScaleFactor(0.7)]}>{text}</Text>
  );
  // Without a fixed width a timer text takes all the room it can get and stretches the island.
  const timer = (size: number, width: number) => (
    <Text
      timerInterval={{ lower: new Date(p.startedAt), upper: new Date(p.endsAt) }}
      countsDown
      modifiers={[
        font({ size, weight: 'bold' }),
        monospacedDigit(),
        foregroundStyle(chalk),
        lineLimit(1),
        minimumScaleFactor(0.6),
        multilineTextAlignment('trailing'),
        frame({ width, alignment: 'trailing' }),
      ]}
    />
  );
  const bar = (from: number, to: number) => (
    <ProgressView
      timerInterval={{ lower: new Date(from), upper: new Date(to) }}
      countsDown={false}
      modifiers={[progressViewStyle('linear'), labelsHidden(), tint(p.color), frame({ height: 5, alignment: 'top' }), clipped()]}
    />
  );
  // Two stretches: the first one full means "you may start", both full mean "time for the set".
  const bars = p.minEndsAt ? (
    <HStack spacing={4}>
      {bar(p.startedAt, p.minEndsAt)}
      {bar(p.minEndsAt, p.endsAt)}
    </HStack>
  ) : (
    bar(p.startedAt, p.endsAt)
  );
  const goal = (size: number) => (
    <VStack alignment="trailing" spacing={0}>
      {label(p.goal, size, chalk, 'heavy')}
      {label(p.goalUnit, 13, muted)}
    </VStack>
  );
  const button = (
    <Button target={p.action} modifiers={[buttonStyle('plain')]}>
      <Text
        modifiers={[
          font({ size: 17, weight: 'heavy' }),
          foregroundStyle(ground),
          frame({ maxWidth: 10000, minHeight: 38 }),
          background(p.color, shapes.roundedRectangle({ cornerRadius: 8 })),
        ]}>
        {inSet ? 'Zrobione' : 'Zaczynam'}
      </Text>
    </Button>
  );
  const symbol = (size: number) => <Image systemName="dumbbell.fill" size={size} color={p.color} />;

  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ horizontal: 16, vertical: 12 }), activityBackgroundTint(ground)]}>
        <HStack spacing={12}>
          <VStack alignment="leading" spacing={1}>
            <HStack spacing={6}>
              {label(p.name, 20, p.color, 'heavy')}
              {label(status, 15, resting || inSet ? muted : chalk, 'semibold')}
            </HStack>
            {label(p.exercise, 16, chalk, 'semibold')}
            {label(p.detail, 14, muted)}
            {inSet && p.note ? label(p.note, 13, muted) : null}
          </VStack>
          <Spacer />
          {resting ? (
            <VStack alignment="trailing" spacing={0}>
              {timer(40, 104)}
              {label(p.note ?? 'do serii', 13, muted)}
            </VStack>
          ) : (
            goal(34)
          )}
        </HStack>
        {resting ? bars : null}
        {button}
      </VStack>
    ),
    // Apple Watch and CarPlay.
    bannerSmall: (
      <HStack spacing={8} modifiers={[padding({ all: 8 }), activityBackgroundTint(ground)]}>
        <VStack alignment="leading" spacing={0}>
          {label(p.name, 16, p.color, 'heavy')}
          {label(status, 13, muted)}
        </VStack>
        <Spacer />
        {resting ? timer(24, 64) : label(p.goal, 22, chalk, 'heavy')}
      </HStack>
    ),
    compactLeading: label(p.name, 14, p.color, 'heavy'),
    compactTrailing: resting ? timer(14, 40) : label(inSet ? p.short : 'Seria!', 14, inSet ? chalk : p.color, 'heavy'),
    minimal: resting ? timer(11, 28) : symbol(13),
    expandedLeading: (
      <VStack alignment="leading" spacing={0} modifiers={[padding({ leading: 6 })]}>
        {label(p.name, 20, p.color, 'heavy')}
        {label(status, 14, resting || inSet ? muted : chalk, 'semibold')}
      </VStack>
    ),
    expandedTrailing: resting ? timer(34, 92) : goal(26),
    expandedBottom: (
      <VStack alignment="leading" spacing={7} modifiers={[padding({ horizontal: 6 })]}>
        <HStack spacing={8}>
          {label(p.exercise, 15, chalk, 'semibold')}
          <Spacer />
          {label(p.detail, 14, muted)}
        </HStack>
        {resting ? bars : null}
        {button}
      </VStack>
    ),
  };
}

export default createLiveActivity('WorkoutActivity', WorkoutActivity);
