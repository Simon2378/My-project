// A "dropdown" built from a button + a panel of options anchored right
// below it — not RN's <Modal>, which has been unreliable here (tapping the
// field did nothing on some platforms, since Modal renders through a
// separate native/portal layer that this app's web export doesn't always
// mount correctly). This version is just plain Views positioned with
// `position: 'fixed'`/`'absolute'`, so it's guaranteed to actually show up
// wherever this component is used — department/level/course pickers, etc.
// `<T extends string>` just means it can be reused for any string union.

import { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Radius, Shadows, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";

export type SelectOption<T extends string> = {
  label: string;
  value: T;
};

export type SelectFieldProps<T extends string> = {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  placeholder?: string;
  onChange: (value: T) => void;
};

export function SelectField<T extends string>({
  label,
  value,
  options,
  placeholder = "Select…",
  onChange,
}: SelectFieldProps<T>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false); // is the option panel showing?
  const selected = options.find((option) => option.value === value);

  return (
    <View style={[styles.container, open && styles.containerOpen]}>
      <ThemedText type="smallBold">{label}</ThemedText>
      {/* Tapping this button opens the panel right below it */}
      <Pressable
        onPress={() => setOpen((current) => !current)}
        style={[
          styles.trigger,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
      >
        <ThemedText themeColor={selected ? "text" : "textSecondary"}>
          {selected?.label ?? placeholder}
        </ThemedText>
      </Pressable>

      {open && (
        <>
          {/* Covers the whole screen so tapping anywhere outside closes the panel. */}
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
          <ThemedView
            type="background"
            style={[styles.panel, { borderColor: theme.border }]}
          >
            <ScrollView
              style={styles.panelScroll}
              keyboardShouldPersistTaps="handled"
            >
              {options.length === 0 ? (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.emptyText}
                >
                  No options available.
                </ThemedText>
              ) : (
                options.map((item) => (
                  <Pressable
                    key={item.value}
                    onPress={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                    style={[
                      styles.option,
                      item.value === value && {
                        backgroundColor: theme.backgroundSelected,
                      },
                    ]}
                  >
                    <ThemedText
                      type={item.value === value ? "smallBold" : "default"}
                    >
                      {item.label}
                    </ThemedText>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </ThemedView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
    position: "relative",
    zIndex: 1,
  },
  containerOpen: {
    zIndex: 50,
  },
  trigger: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.half,
  },
  backdrop: {
    position: Platform.OS === "web" ? "fixed" : "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
  panel: {
    position: "absolute",
    top: "100%",
    left: 0,
    right: 0,
    marginTop: Spacing.one,
    borderRadius: Radius.md,
    borderWidth: 1,
    zIndex: 50,
    // A floating overlay needs more lift than an in-page card to read as
    // "above" the content behind it, so this stays a bit stronger than
    // Shadows.card.
    ...Shadows.raised,
    maxHeight: 260,
  },
  panelScroll: {
    maxHeight: 260,
  },
  option: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.sm,
  },
  emptyText: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
  },
});
