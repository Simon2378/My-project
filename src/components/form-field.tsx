// A labeled text input used across the sign-in/sign-up/profile forms:
// label on top, styled input in the middle, optional red error text below.
// `...rest` forwards everything else (value, onChangeText, secureTextEntry,
// etc.) straight through to the underlying TextInput, so it's used just
// like a normal TextInput but with the label/error handling built in.

import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, TextInputProps, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type FormFieldProps = TextInputProps & {
  label: string;
  error?: string;
};

export function FormField({ label, error, style, secureTextEntry, ...rest }: FormFieldProps) {
  const theme = useTheme();
  // Only password-style fields (secureTextEntry passed by the caller) get
  // the show/hide toggle — starts hidden, same as before this existed.
  const [revealed, setRevealed] = useState(false);

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View style={styles.inputWrapper}>
        <TextInput
          placeholderTextColor={theme.textSecondary}
          secureTextEntry={secureTextEntry && !revealed}
          style={[
            styles.input,
            { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border },
            secureTextEntry && styles.inputWithToggle,
            style,
          ]}
          {...rest}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setRevealed((current) => !current)}
            hitSlop={8}
            style={styles.toggle}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}>
            <SymbolView
              name={{ ios: revealed ? 'eye.slash' : 'eye', android: revealed ? 'visibility_off' : 'visibility', web: revealed ? 'visibility_off' : 'visibility' }}
              tintColor={theme.textSecondary}
              size={20}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
  },
  inputWrapper: {
    justifyContent: 'center',
  },
  input: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.half,
    fontSize: 16,
  },
  inputWithToggle: {
    paddingRight: Spacing.six,
  },
  toggle: {
    position: 'absolute',
    right: Spacing.three,
  },
});
