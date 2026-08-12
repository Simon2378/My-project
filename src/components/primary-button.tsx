// The standard button used everywhere in the app (sign in, save address,
// start/end session, etc.) so buttons look consistent without repeating
// the styling every time.
//   variant="primary"   -> filled with the accent color (default)
//   variant="secondary" -> subtle/grey, for less important actions
//   variant="danger"    -> red, for destructive actions like Logout/End Session
//   loading             -> shows a spinner instead of the label and disables taps

import { ActivityIndicator, Pressable, PressableProps, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Shadows, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type PrimaryButtonProps = PressableProps & {
  label: string;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
};

// Same blue as the Monday accent in constants/theme.ts's WeekdayAccentColors.
const PRESSED_COLOR = '#4F6EF7';

export function PrimaryButton({
  label,
  loading,
  variant = 'primary',
  disabled,
  style,
  ...rest
}: PrimaryButtonProps) {
  const theme = useTheme();
  const backgroundColor =
    variant === 'primary' ? theme.tint : variant === 'danger' ? theme.danger : theme.backgroundElement;
  const textColor = variant === 'secondary' ? theme.text : theme.onTint;

  return (
    <Pressable
      disabled={disabled || loading}
      style={(state) => [
        styles.button,
        // A filled (primary/danger) button gets a soft lift off the page;
        // secondary buttons stay flat so they read as the lower-emphasis choice.
        variant !== 'secondary' && styles.buttonRaised,
        // Pressed feedback is a solid color change to the brand blue,
        // rather than just dimming — disabled still just dims.
        { backgroundColor: state.pressed ? PRESSED_COLOR : backgroundColor, opacity: disabled ? 0.7 : 1 },
        // `style` can be passed in either as a plain object or a function
        // (Pressable supports both) — this handles whichever form the caller used.
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <ThemedText type="smallBold" style={[styles.label, { color: textColor }]}>
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: Radius.md,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonRaised: {
    ...Shadows.raised,
  },
  label: {
    fontSize: 16,
    letterSpacing: 0.1,
  },
});
